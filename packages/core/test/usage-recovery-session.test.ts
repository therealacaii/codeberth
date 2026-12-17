import { expect } from "bun:test"
import { Usage } from "@opencode/ai/effect"
import { Agent } from "@opencode/core/agent"
import { Bus } from "@opencode/core/bus"
import { Credential } from "@opencode/core/credential"
import { Database } from "@opencode/core/database/database"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Watcher } from "@opencode/core/filesystem/watcher"
import { Flag } from "@opencode/core/flag"
import { Integration } from "@opencode/core/integration"
import { LocationServiceMap } from "@opencode/core/location-service-map"
import { Model } from "@opencode/core/model"
import { PluginSupervisor } from "@opencode/core/plugin/supervisor"
import { Provider } from "@opencode/core/provider"
import { AbsolutePath } from "@opencode/core/schema"
import { Session } from "@opencode/core/session"
import { SessionEvent } from "@opencode/core/session/event"
import { SessionRestart } from "@opencode/core/session/execution/restart"
import { SessionStore } from "@opencode/core/session/store"
import { Tool } from "@opencode/core/tool"
import { UsageRecovery } from "@opencode/core/usage/recovery"
import { UsageMonitor } from "@opencode/core/usage/service"
import { UsageTransport } from "@opencode/core/usage/transport"
import { LayerNodePlatform } from "@opencode/util/effect/app-node-platform"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { Global } from "@opencode/util/global"
import { Clock, Context, Deferred, Effect, Exit, Layer, Schedule, Schema, Scope, Stream } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { tempGlobalLayer } from "./fixture/global"
import { offlineModels } from "./fixture/models"
import { tmpdirScoped } from "./fixture/tmpdir"
import { it } from "./lib/effect"

const ready = (check: () => boolean) =>
  Effect.sync(check).pipe(
    Effect.repeat({ until: Boolean, schedule: Schedule.spaced("1 millis") }),
    Effect.timeout("5 seconds"),
    TestClock.withLive,
  )

const open = Effect.fnUntraced(function* (restart?: { directory: string; session?: Session.Info }) {
  const sessions = yield* Session.Service
  const locations = yield* LocationServiceMap.Service
  const credentials = yield* Credential.Service
  const store = yield* SessionStore.Service
  const bus = yield* Bus.Service
  const providerID = Provider.ID.openai
  const id = Model.ID.make("gpt-5.2")
  const agent = Agent.ID.make("build")
  const session =
    restart?.session ??
    (yield* sessions.create({
      location: { directory: AbsolutePath.make(restart?.directory ?? (yield* tmpdirScoped()).path) },
      agent,
      title: "Quota recovery",
      model: Model.Ref.make({ id, providerID }),
    }))
  // Restart tests close the whole server with an active drain; the project outlives both servers.
  const context = yield* locations.contextEffect(session.location)
  if (!restart) yield* Effect.addFinalizer(() => locations.invalidate(session.location))
  const agents = Context.get(context, Agent.Service)
  const providers = Context.get(context, Provider.Service)
  const integrations = Context.get(context, Integration.Service)
  const monitor = Context.get(context, UsageMonitor.Service)
  const recovery = Context.get(context, UsageRecovery.Service)
  const integrationID = Integration.ID.make("openai")
  const methodID = Integration.MethodID.make("chatgpt-browser")
  yield* agents.transform((editor) =>
    editor.update(agent, (item) => {
      item.mode = "primary"
    }),
  )
  yield* integrations.transform((editor) =>
    editor.method.update({
      integrationID,
      method: { type: "oauth", id: methodID, label: "ChatGPT" },
      authorize: () => Effect.die("unexpected login"),
    }),
  )
  const signIn = (access: string) =>
    credentials.create({
      integrationID,
      value: Credential.OAuth.make({ type: "oauth", methodID, access, refresh: "fixture", expires: 0 }),
    })
  yield* signIn("selected")
  yield* providers.transform((editor) => {
    editor.update(providerID, (item) => {
      item.package = "@opencode/ai/providers/openai/responses"
      item.settings = { baseURL: "https://chatgpt.com/backend-api/codex", transport: "http" }
    })
    editor.models.update(providerID, id, () => {})
  })
  expect(recovery.state()).toEqual({ wait: true, resume: false, pending: [] })
  yield* monitor.privacy({ analytics: false })
  const sessionID = session.id
  const pending = () => recovery.state().pending.find((item) => item.sessionID === sessionID)
  const prompt = sessions.prompt({ sessionID, text: "original" })
  const wait = sessions.wait(sessionID)
  const messages = sessions.messages({ sessionID, limit: 10 })
  const retries: number[] = []
  yield* bus.subscribe(SessionEvent.RetryScheduled).pipe(
    Stream.runForEach((event) => Effect.sync(() => retries.push(event.data.at))),
    Effect.forkScoped({ startImmediately: true }),
  )
  return {
    sessions,
    session,
    locations,
    recovery,
    monitor,
    signIn,
    wait,
    prompt,
    messages,
    pending,
    retries,
    store,
    context,
  }
})

const setup = open()

const recovering = Effect.gen(function* () {
  const app = yield* setup
  expect(yield* app.recovery.change({ wait: false })).toBe(true)
  expect(yield* app.recovery.change({ resume: true })).toBe(true)
  yield* app.prompt
  yield* app.wait
  yield* ready(() => !!app.pending())
  expect(app.retries).toEqual([])
  yield* TestClock.adjust(60_000)
  yield* ready(() => app.pending()?.resumeAt === 180_000)
  return app
})

function fixture(
  mode:
    | "quota"
    | "transport"
    | "exhausted"
    | "tool"
    | "partial"
    | "pair"
    | "missing"
    | "offline"
    | "again"
    | "late" = "quota",
  database?: Context.Context<Database.Service>,
  pause?: { request: number; gate: Deferred.Deferred<void> },
) {
  const sent: string[] = []
  const checks: number[] = []
  const choices: unknown[] = []
  const http = HttpClient.make((request) =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis
      const respond = (response: Response) => HttpClientResponse.fromWeb(request, response)
      if (request.method === "GET" && request.url.endsWith("/wham/usage")) {
        checks.push(now)
        if (mode === "offline" && checks.length === 3) return respond(new Response(null, { status: 503 }))
        if (mode === "late" && checks.length === 3) yield* Effect.sleep("3 seconds")
        const restored = mode === "transport" || now >= 60_000
        const secondary = mode === "pair" || (mode === "missing" && now === 0)
        return respond(
          Response.json({
            rate_limit: {
              allowed: restored,
              primary_window: {
                used_percent: restored ? 20 : 100,
                limit_window_seconds: 18_000,
                reset_after_seconds: restored ? 17_000 : 60,
              },
              secondary_window: secondary
                ? {
                    used_percent: now >= 240_000 ? 50 : 100,
                    limit_window_seconds: 604_800,
                    reset_after_seconds: now >= 240_000 ? 604_000 : 240,
                  }
                : undefined,
            },
          }),
        )
      }
      if (request.method !== "POST" || !request.url.endsWith("/codex/responses"))
        return yield* Effect.die("unexpected route")
      sent.push(request.headers.authorization)
      if (pause?.request === sent.length) yield* Deferred.await(pause.gate)
      if (request.body._tag === "Uint8Array")
        choices.push(JSON.parse(new TextDecoder().decode(request.body.body)).tool_choice)
      if (sent.length === 1 && (mode === "transport" || mode === "exhausted"))
        return respond(
          Response.json(
            { error: { code: "rate_limit_exceeded", message: "Too many requests" } },
            { status: 429, headers: { "retry-after": "10" } },
          ),
        )
      if (mode === "again" || (mode !== "partial" && sent.length === (mode === "tool" ? 2 : 1)))
        return respond(
          Response.json(
            {
              error: { type: "usage_limit_reached", message: "Quota reached", resets_in_seconds: 60 },
            },
            { status: 429 },
          ),
        )
      const tool = mode === "tool" && sent.length === 1
      const events = [
        { type: "response.created", response: { id: "resp_demo" } },
        ...(tool
          ? [
              {
                type: "response.output_item.done",
                item: { id: "fc_demo", type: "function_call", name: "echo", arguments: "{}", call_id: "call_demo" },
              },
            ]
          : []),
        ...(mode === "partial"
          ? [
              {
                type: "response.output_item.added",
                item: { id: "msg_demo", type: "message", role: "assistant", content: [] },
              },
              { type: "response.output_text.delta", item_id: "msg_demo", delta: "partial" },
              {
                type: "response.failed",
                response: { id: "resp_demo", error: { code: "usage_limit_reached", message: "Quota reached" } },
              },
            ]
          : [
              {
                type: "response.completed",
                response: {
                  id: "resp_demo",
                  output: [],
                  usage: { input_tokens: 7, output_tokens: 3, total_tokens: 10 },
                },
              },
            ]),
      ]
      return respond(
        new Response(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""), {
          headers: { "content-type": "text/event-stream" },
        }),
      )
    }),
  )
  const layer = AppNodeBuilder.build(
    LayerNode.group([
      Session.node,
      LocationServiceMap.node,
      Credential.node,
      Bus.node,
      SessionStore.node,
      SessionRestart.node,
    ]),
    [
      Global.node.replace(tempGlobalLayer),
      ...(database ? [Database.node.replace(Layer.succeedContext(database))] : []),
      offlineModels,
      Watcher.node.replace(Watcher.configured({ enabled: false })),
      PluginSupervisor.node.replace(Layer.empty),
      Flag.node.replace(Flag.testLayer([], { overrides: "native_usage" })),
      LayerNodePlatform.httpClient.replace(Layer.succeed(HttpClient.HttpClient, http)),
    ],
  )
  return { layer, sent, checks, choices }
}

for (const incoming of ["none", "wake", "park", "transport", "early", "fresh"] as const) {
  it.effect(`restart during a quota wait retires only the interrupted request (${incoming})`, () =>
    Effect.gen(function* () {
      const database = yield* Layer.build(Database.layer().pipe(Layer.provide(tempGlobalLayer)))
      const directory = (yield* tmpdirScoped()).path
      const gate = yield* Deferred.make<void>()
      const request = incoming === "early" ? 1 : incoming === "fresh" ? 2 : 0
      const run = fixture(incoming === "transport" ? "transport" : "exhausted", database, { request, gate })
      const first = yield* Scope.make()
      yield* Effect.addFinalizer(() => Scope.close(first, Exit.void))
      const server = yield* Layer.buildWithScope(run.layer, first)
      const app = yield* open({ directory }).pipe(Effect.provide(server), Scope.provide(first))
      const sessionID = app.session.id
      yield* app.prompt
      if (incoming === "early") {
        yield* ready(() => run.sent.length === 1)
        yield* app.sessions.prompt({ sessionID, text: "new", delivery: "queue" })
        yield* Deferred.succeed(gate, undefined)
      }
      yield* ready(() => app.retries.length === 1)
      expect(app.retries).toEqual([incoming === "transport" ? 10_000 : 120_000])
      if (incoming === "wake" || incoming === "park")
        yield* app.sessions.prompt({ sessionID, text: "new", resume: incoming === "wake" })
      yield* Scope.close(first, Exit.void)
      const next = yield* Layer.build(run.layer)
      const boot = yield* open({ directory, session: app.session }).pipe(Effect.provide(next))
      expect(yield* boot.store.listSuspended()).toEqual([sessionID])
      if (incoming === "fresh") {
        yield* boot.sessions.prompt({ sessionID, text: "new" })
        yield* ready(() => run.sent.length === 2)
        expect((yield* boot.store.countResume(sessionID))?.held).toBeFalsy()
        yield* Deferred.succeed(gate, undefined)
      }
      yield* Context.get(next, SessionRestart.Service).resumeSuspendedSessions
      yield* boot.store
        .listSuspended()
        .pipe(
          Effect.repeat({ until: (ids) => ids.length === 0, schedule: Schedule.spaced("1 millis") }),
          Effect.timeout("5 seconds"),
          TestClock.withLive,
        )
      yield* boot.wait
      const messages = yield* boot.messages
      const sent = incoming === "wake" || incoming === "early" || incoming === "fresh"
      expect(run.sent).toHaveLength(sent ? 2 : 1)
      expect(messages.filter((message) => message.type === "user")).toHaveLength(sent ? 2 : 1)
      expect(messages.some((item) => item.type === "synthetic" && item.metadata?.notice === "restart")).toBe(false)
      expect(messages[0]).toMatchObject({ type: "idle", outcome: sent ? "succeeded" : "failed" })
      expect(yield* boot.sessions.inbox(sessionID)).toHaveLength(incoming === "park" ? 1 : 0)
      expect(yield* boot.store.listSuspended()).toEqual([])
    }),
  )
}

it.effect("a failed prompt resumes once, two minutes after confirmed recovery, even without analytics", () => {
  const run = fixture()
  return Effect.gen(function* () {
    const app = yield* recovering
    expect(run.sent).toEqual(["Bearer selected"])
    const original = (yield* app.messages).filter((item) => item.type === "user")
    expect(original).toHaveLength(1)
    yield* TestClock.adjust(119_999)
    expect(run.sent).toHaveLength(1)
    expect(run.checks).toEqual([0, 60_000])
    yield* TestClock.adjust(1)
    yield* ready(() => run.sent.length > 1)
    yield* app.wait
    expect(app.pending()).toBeUndefined()
    expect((yield* app.messages).filter((item) => item.type === "user")).toEqual(original)
    expect((yield* app.messages)[0]).toMatchObject({ type: "idle", outcome: "succeeded" })
    yield* TestClock.adjust(300_000)
    expect(run.sent).toEqual(["Bearer selected", "Bearer selected"])
    expect(run.checks).toEqual([0, 60_000, 180_000])
    expect(yield* app.monitor.recent()).toHaveLength(0)
  }).pipe(Effect.scoped, Effect.provide(run.layer))
})

for (const mode of ["pair", "missing"] as const) {
  it.effect(`the last exhausted window must be confirmed before resuming (${mode})`, () => {
    const run = fixture(mode)
    return Effect.gen(function* () {
      const app = yield* setup
      yield* app.recovery.change({ wait: false })
      yield* app.recovery.change({ resume: true })
      yield* app.prompt
      yield* app.wait
      yield* ready(() => !!app.pending())
      yield* TestClock.adjust(239_999)
      expect(app.pending()?.resumeAt).toBeUndefined()
      expect(run.checks).toEqual([0])
      yield* TestClock.adjust(1)
      yield* ready(() => !!app.pending()?.resumeAt || !app.pending())
      expect(run.checks).toEqual([0, 240_000])
      if (mode === "pair") expect(app.pending()?.resumeAt).toBe(360_000)
      else expect(app.pending()).toBeUndefined()
      yield* TestClock.adjust(120_000)
      if (mode === "pair") yield* ready(() => run.sent.length > 1)
      yield* app.wait
      expect(run.sent).toHaveLength(mode === "pair" ? 2 : 1)
      expect(app.pending()).toBeUndefined()
    }).pipe(Effect.scoped, Effect.provide(run.layer))
  })
}

for (const mode of ["offline", "again", "late"] as const) {
  it.effect(`recovery is single-use even if the last check or resumed call fails (${mode})`, () => {
    const run = fixture(mode)
    return Effect.gen(function* () {
      const app = yield* recovering
      yield* TestClock.adjust(120_000)
      yield* ready(() => run.checks.length === 3)
      if (mode === "late") {
        yield* app.sessions.prompt({ sessionID: app.session.id, text: "new", resume: false })
        yield* TestClock.adjust(3_000)
      }
      if (mode === "again") yield* ready(() => run.sent.length === 2)
      yield* ready(() => !app.pending())
      yield* app.wait
      yield* TestClock.adjust(600_000)
      expect(run.sent).toHaveLength(mode === "again" ? 2 : 1)
      expect(run.checks).toEqual([0, 60_000, 180_000])
      expect((yield* app.messages).filter((item) => item.type === "user")).toHaveLength(1)
      expect((yield* app.messages)[0]).toMatchObject({ type: "idle", outcome: "failed" })
      expect(yield* app.store.listSuspended()).toEqual([])
    }).pipe(Effect.scoped, Effect.provide(run.layer))
  })
}

for (const reason of ["cancel", "disable", "privacy", "input", "account", "shutdown", "budget"] as const) {
  it.effect(`a pending continuation stops on ${reason} and leaves no execution claim`, () => {
    const run = fixture()
    return Effect.gen(function* () {
      const app = yield* recovering
      const sessionID = app.session.id
      const cancel = { cancel: app.pending()!.id, sessionID }
      if (reason === "cancel") {
        const other = yield* tmpdirScoped()
        const location = { directory: AbsolutePath.make(other.path) }
        const context = yield* Effect.acquireRelease(app.locations.contextEffect(location), () =>
          app.locations.invalidate(location),
        )
        const second = Context.get(context, UsageRecovery.Service)
        expect(second.state()).toEqual({ wait: true, resume: false, pending: [] })
        expect(yield* second.change(cancel)).toBe(false)
        expect(yield* app.recovery.change({ sessionID, cancel: "stale" })).toBe(false)
        expect(yield* app.recovery.change(cancel)).toBe(true)
        expect(yield* app.recovery.change(cancel)).toBe(false)
      }
      if (reason === "disable") {
        yield* app.recovery.change({ resume: false })
        yield* app.recovery.change({ resume: true })
      }
      if (reason === "privacy") {
        yield* app.monitor.privacy({ remote: false })
        yield* app.monitor.privacy({ remote: true })
      }
      if (reason === "input") yield* app.sessions.prompt({ sessionID, text: "new", resume: false })
      if (reason === "account") yield* app.signIn("other")
      if (reason === "shutdown") {
        yield* app.locations.invalidate(app.session.location)
        const next = yield* app.locations.contextEffect(app.session.location)
        expect(Context.get(next, UsageRecovery.Service).state()).toEqual({ wait: false, resume: true, pending: [] })
      }
      if (reason === "budget") {
        yield* app.monitor.budget({ scope: "total", period: "day", change: { limit: 0.1, hard: true } })
        const usageObserver = app.monitor.bind(
          { integrationID: Integration.ID.make("test") },
          Model.ID.make("demo"),
          [],
        )
        yield* Effect.gen(function* () {
          const observer = yield* UsageTransport.Current
          if (!observer) throw new Error("Missing SDK observer")
          yield* observer.opened()
          return { usage: Usage.make({ cost: { source: "provider", usd: 0.1 } }) }
        }).pipe(UsageMonitor.observe({ usageObserver }))
        expect((yield* app.monitor.snapshot())?.budgets).toMatchObject([{ used: 0.1 }])
      }
      if (reason === "privacy" || reason === "account") yield* ready(() => !app.pending())
      yield* TestClock.adjust(120_000)
      yield* ready(() => !app.pending())
      yield* app.wait
      expect(yield* app.store.listSuspended()).toEqual([])
      expect(run.sent).toEqual(["Bearer selected"])
      expect(run.checks).toEqual([0, 60_000])
      if (reason === "input") expect(yield* app.sessions.inbox(sessionID)).toHaveLength(1)
    }).pipe(Effect.scoped, Effect.provide(run.layer))
  })
}

for (const mode of ["transport", "exhausted", "revoked"] as const) {
  it.effect(`a 429 obeys the correct retry deadline and current consent (${mode})`, () => {
    const run = fixture(mode === "revoked" ? "exhausted" : mode)
    return Effect.gen(function* () {
      const app = yield* setup
      yield* app.prompt
      yield* ready(() => app.retries.length > 0)
      const delay = mode === "transport" ? 10_000 : 120_000
      expect(app.retries).toEqual([delay])
      yield* TestClock.adjust(delay - 1)
      expect(run.sent).toHaveLength(1)
      if (mode === "revoked") yield* app.recovery.change({ wait: false })
      yield* TestClock.adjust(1)
      yield* app.wait
      expect(run.sent).toHaveLength(mode === "revoked" ? 1 : 2)
      expect(app.pending()).toBeUndefined()
      expect(yield* app.store.listSuspended()).toEqual([])
    }).pipe(Effect.scoped, Effect.provide(run.layer))
  })
}

it.effect("withdrawing a scheduled quota retry preserves the next prompt's wake", () => {
  const run = fixture("exhausted")
  return Effect.gen(function* () {
    const app = yield* setup
    const sessionID = app.session.id
    yield* app.prompt
    yield* ready(() => app.retries.length === 1)
    yield* app.sessions.prompt({ sessionID, text: "new" })
    yield* app.recovery.change({ wait: false })
    yield* TestClock.adjust(120_000)
    yield* app.wait
    expect(yield* app.sessions.inbox(sessionID)).toEqual([])
    expect((yield* app.messages).filter((item) => item.type === "user")).toHaveLength(2)
    expect((yield* app.messages)[0]).toMatchObject({ type: "idle", outcome: "succeeded" })
    expect(run.sent).toHaveLength(2)
    expect(yield* app.store.listSuspended()).toEqual([])
  }).pipe(Effect.scoped, Effect.provide(run.layer))
})

it.effect("recovery keeps the final step's tool restriction and never replays the preceding tool", () => {
  const run = fixture("tool")
  return Effect.gen(function* () {
    const app = yield* setup
    const tools = Context.get(app.context, Tool.Service)
    const agents = Context.get(app.context, Agent.Service)
    let calls = 0
    yield* agents.transform((editor) =>
      editor.update(Agent.ID.make("build"), (agent) => {
        agent.steps = 2
        agent.permissions.push({ action: "echo", resource: "*", effect: "allow" })
      }),
    )
    yield* tools.transform((editor) =>
      editor.add({
        name: "echo",
        description: "Echo",
        input: Schema.Struct({}),
        output: Schema.Struct({}),
        options: { codemode: false },
        execute: () =>
          Effect.sync(() => {
            calls++
            return { output: {}, content: "ok" }
          }),
      }),
    )
    yield* app.recovery.change({ wait: false })
    yield* app.recovery.change({ resume: true })
    yield* app.prompt
    yield* app.wait
    expect(calls).toBe(1)
    expect(run.choices).toEqual([undefined, "none"])
    yield* ready(() => !!app.pending())
    yield* TestClock.adjust(60_000)
    yield* ready(() => !!app.pending()?.resumeAt)
    yield* TestClock.adjust(120_000)
    yield* ready(() => run.sent.length > 2)
    yield* app.wait
    expect(run.choices).toEqual([undefined, "none", "none"])
    expect(calls).toBe(1)
  }).pipe(Effect.scoped, Effect.provide(run.layer))
})

it.effect("a quota error after partial output must not arm a continuation", () => {
  const run = fixture("partial")
  return Effect.gen(function* () {
    const app = yield* setup
    yield* app.recovery.change({ resume: true })
    yield* app.prompt
    yield* ready(() => app.retries.length > 0 || run.checks.length > 0).pipe(Effect.raceFirst(app.wait))
    const messages = yield* app.messages
    expect(messages[0]).toMatchObject({ type: "idle", outcome: "failed", error: { type: "provider.quota" } })
    expect(messages[1]).toMatchObject({ type: "assistant", content: [{ type: "text", text: "partial" }] })
    yield* TestClock.adjust(300_000)
    expect(app.pending()).toBeUndefined()
    expect(run.checks).toEqual([])
    expect(run.sent).toHaveLength(1)
  }).pipe(Effect.scoped, Effect.provide(run.layer))
})
