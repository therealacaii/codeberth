import { expect, test } from "bun:test"
import { AI, ai, StreamEvent, Usage } from "@opencode/ai/effect"
import { AISDK } from "@opencode/core/aisdk"
import { ConvertClaudeStream } from "@opencode/core/plugin/provider/claude-agent/language-model/convert-claude-stream"
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk"
import type { LanguageModelV3StreamPart } from "@ai-sdk/provider"
import { Bus } from "@opencode/core/bus"
import { Database } from "@opencode/core/database/database"
import { KV } from "@opencode/core/kv"
import { Strategies } from "@opencode/core/quota/strategies"
import { ProjectTable } from "@opencode/core/project/sql"
import { SessionTable } from "@opencode/core/session/sql"
import { SessionModelTransport } from "@opencode/core/session/model-transport"
import { Flag } from "@opencode/core/flag"
import { Generate } from "@opencode/core/generate"
import { AIHttpClient } from "@opencode/core/effect/app-node-platform"
import { UsageLedger } from "@opencode/core/usage/ledger"
import { Model } from "@opencode/core/model"
import { ModelResolver } from "@opencode/core/model-resolver"
import { UsageMonitor } from "@opencode/core/usage/service"
import { UsageHistory } from "@opencode/core/usage/history"
import { UsageRouting } from "@opencode/core/usage/routing"
import { UsageBudget } from "@opencode/core/usage/budget"
import { httpClient } from "@opencode/util/effect/app-node-platform"
import { UsageTransport } from "@opencode/core/usage/transport"
import { Agent } from "@opencode/schema/agent"
import { SessionID } from "@opencode/schema/session-id"
import { SessionMessage } from "@opencode/schema/session-message"
import { UsageMeasure } from "@opencode/core/usage/measure"
import { UsageLimits } from "@opencode/schema/usage-limits"
import { Credential } from "@opencode/core/credential"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Integration } from "@opencode/core/integration"
import { Location } from "@opencode/core/location"
import { Provider } from "@opencode/core/provider"
import { AbsolutePath } from "@opencode/core/schema"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { Clock, Deferred, Effect, Fiber, Layer, Queue, Stream } from "effect"
import { TestClock } from "effect/testing"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { testEffect } from "./lib/effect"
import { makeWebSocketServer } from "./lib/websocket-server"
import { Recorder } from "./plugin/provider/claude-agent/lib/recorder"
import { withEnv } from "./fixture/env"
import { tmpdirScoped } from "./fixture/tmpdir"
import { FakeClaude } from "./plugin/provider/claude-agent/lib/fake-claude"
import { TestSessions } from "./plugin/provider/claude-agent/lib/sessions"
import { TestTools } from "./plugin/provider/claude-agent/lib/tools"

const it = testEffect(
  AppNodeBuilder.build(LayerNode.group([UsageRegistry.node, Integration.node, Provider.node, Credential.node]), [
    Location.node.replace(Location.boundNode({ directory: AbsolutePath.make("/project") })),
  ]),
)

const transportLayer = (http?: HttpClient.HttpClient) =>
  testEffect(
    AppNodeBuilder.build(
      LayerNode.group([
        ModelResolver.node,
        SessionModelTransport.node,
        Database.node,
        KV.node,
        Location.node,
        Model.node,
        UsageMonitor.node,
        UsageBudget.node,
        UsageHistory.node,
        UsageRegistry.identity,
        UsageRegistry.node,
        Provider.node,
        Bus.node,
        AISDK.node,
        Integration.node,
        Credential.node,
      ]),
      [
        Location.node.replace(Location.boundNode({ directory: AbsolutePath.make("/project") })),
        Flag.node.replace(Flag.testLayer([], { overrides: "native_usage" })),
        ...(http ? [httpClient.replace(Layer.succeed(HttpClient.HttpClient, http))] : []),
      ],
    ),
  )
const transport = transportLayer()

transport.effect("concurrent paid requests cannot spend the same remaining allowance", () =>
  Effect.gen(function* () {
    const budgets = yield* UsageBudget.Service
    const policy = { period: "day", limit: 1, id: "demo", ask: false } as const
    const results = yield* Effect.all([budgets.reserve(100, policy, 0.7), budgets.reserve(100, policy, 0.7)], {
      concurrency: 2,
    })
    expect(results.filter(Boolean)).toHaveLength(1)
    yield* budgets.settle(100, 0.7, 0.3)
    expect(yield* budgets.reserve(200, policy, 0.7)).toBe(true)
    expect(yield* budgets.reserve(201, policy, 0.01)).toBe(false)
    expect(yield* budgets.reserve(86400000, policy, 1)).toBe(true)
    yield* budgets.settle(200, 0.7, 0.1)
    expect((yield* budgets.spending(86400000))[0]).toMatchObject({ held: 1, used: 0 })
  }),
)

const createSession = Effect.fnUntraced(function* (id: SessionID, parentID?: SessionID) {
  const db = (yield* Database.Service).db
  const location = yield* Location.Service
  yield* db
    .insert(ProjectTable)
    .values({
      id: location.project.id,
      worktree: location.directory,
      sandboxes: [],
    })
    .onConflictDoNothing()
    .run()
  yield* db
    .insert(SessionTable)
    .values({
      id,
      parent_id: parentID,
      project_id: location.project.id,
      directory: location.directory,
      slug: "demo",
      version: "test",
    })
    .run()
})

const charge = Effect.fn(function* (connectionID: string) {
  const registry = yield* UsageRegistry.Service
  const identify = yield* UsageRegistry.Identity
  const entry = (yield* registry.entries()).find((item) => item.connection.id === connectionID)
  if (!entry) throw new Error("Missing connection")
  const owner = identify(entry.route, "budget")
  const history = yield* UsageHistory.Service
  const now = yield* Clock.currentTimeMillis
  const location = yield* Location.Service
  const row: UsageLedger.Attempt = {
    id: "charge",
    stepID: "charge",
    operation: "text",
    modelID: Model.ID.make("demo"),
    projectID: location.project.id,
    connectionID,
    budgetOwner: owner.accountID ?? owner.id,
    providerID: entry.connection.providerID,
    number: 1,
    started: now,
    ended: now,
    outcome: "completed",
    spend: { pricing: "provider", usd: 0.1 },
  }
  yield* history.start(row)
  yield* history.finish(row)
})

transport.effect("a confirmed charge blocks the next call before HTTP, not an earlier estimate or a soft limit", () =>
  Effect.gen(function* () {
    const providers = yield* Provider.Service
    const resolver = yield* ModelResolver.Service
    const monitor = yield* UsageMonitor.Service
    const id = Model.ID.make("demo")
    const providerID = Provider.ID.make("paid")
    yield* providers.transform((editor) => {
      editor.update(providerID, (provider) => {
        provider.activation = "enabled"
        provider.package = "@opencode/ai/providers/openai-compatible"
        provider.settings = { apiKey: "fixture", baseURL: "https://example.invalid/v1" }
      })
      editor.models.update(providerID, id, () => {})
    })
    const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
    if (!resolved) throw new Error("Missing model")
    const connectionID = (yield* monitor.snapshot())!.activity[0].connection.id
    const input = { scope: "account", period: "day", connectionID } as const
    const change = { hard: true, limit: 0.1 }
    expect(yield* monitor.budget({ ...input, change })).toBe(true)
    yield* monitor.price({ providerID, modelID: id, change: { input: 100000, output: 100000 } })
    let sent = 0
    const http = HttpClient.make((request) =>
      Effect.sync(() => {
        sent++
        const body =
          'data: {"choices":[{"index":0,"delta":{"content":"ok"},"finish_reason":"stop"}],"usage":{"prompt_tokens":12,"completion_tokens":2,"total_tokens":14}}\n\ndata: [DONE]\n\n'
        return HttpClientResponse.fromWeb(
          request,
          new Response(body, { headers: { "content-type": "text/event-stream" } }),
        )
      }),
    )
    const send = ai
      .stream({ model: resolved.model, prompt: "demo" })
      .pipe(
        UsageMonitor.observe(resolved),
        Stream.runCollect,
        Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
      )
    yield* send
    expect((yield* monitor.recent())[0].spend).toMatchObject({ pricing: "estimate", usd: 1.4 })
    yield* send
    yield* charge(connectionID)
    expect((yield* monitor.snapshot())?.budgets).toMatchObject([{ used: 0.1, hard: true, unconfirmed: 2 }])
    const failure = yield* Effect.flip(send)
    expect(failure.reason).toMatchObject({ _tag: "InvalidRequest", parameter: "usage.budget" })
    expect(failure.isRetryable).toBe(false)
    expect(sent).toBe(2)
    expect(yield* monitor.recent()).toHaveLength(3)
    expect(yield* monitor.privacy({ clear: true })).toEqual({ remote: true, analytics: true, days: 90 })
    expect(yield* monitor.recent()).toEqual([])
    expect((yield* monitor.snapshot())?.budgets).toMatchObject([{ used: 0.1, hard: true, unconfirmed: 0 }])
    expect((yield* Effect.flip(send)).reason).toMatchObject({ parameter: "usage.budget" })
    yield* monitor.budget({ ...input, change: { ...change, hard: false } })
    yield* monitor.privacy({ analytics: false })
    yield* send
    expect(sent).toBe(3)
    expect(yield* monitor.recent()).toEqual([])
    expect((yield* monitor.snapshot())?.budgets).toMatchObject([{ used: 0.1, hard: false }])
    yield* monitor.budget({ ...input, change: null })
    expect((yield* monitor.snapshot())?.budgets).toBeUndefined()
  }),
)

transport.effect("one physical stream updates only its resolved connection until the 60 second boundary", () =>
  Effect.gen(function* () {
    const providers = yield* Provider.Service
    const resolver = yield* ModelResolver.Service
    const monitor = yield* UsageMonitor.Service
    const bus = yield* Bus.Service
    const id = Model.ID.make("demo")
    const providerID = Provider.ID.make("nvidia")
    const other = Model.ID.make("second")
    yield* providers.transform((editor) => {
      editor.models.update(providerID, other, () => {})
      for (const route of [providerID, Provider.ID.make("unfamiliar")]) {
        editor.update(route, (provider) => {
          provider.activation = "enabled"
          provider.package = "@opencode/ai/providers/openai-compatible"
          provider.settings = { apiKey: "fixture", baseURL: "https://example.invalid/v1" }
        })
        editor.models.update(route, id, () => {})
      }
    })
    const counts = monitor
      .snapshot()
      .pipe(
        Effect.map(
          (view) =>
            view && Object.fromEntries(view.activity.map((item) => [item.connection.providerID, item.requests.length])),
        ),
      )
    expect(yield* counts).toEqual({ nvidia: 0, unfamiliar: 0 })
    const entry = (yield* monitor.snapshot())!.activity.find((row) => row.connection.providerID === providerID)!
    const connectionID = entry.connection.id
    const manual = monitor
      .snapshot()
      .pipe(
        Effect.map((view) =>
          view?.activity
            .find((row) => row.connection.id === connectionID)
            ?.measurements.find((row) => row.source === "manual"),
        ),
      )
    expect(yield* monitor.manualLimit({ connectionID, rpm: 1 })).toBe(true)
    const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
    if (!resolved) throw new Error("Missing model")
    const events = yield* bus
      .subscribe(UsageLimits.Event.Updated)
      .pipe(Stream.take(1), Stream.runCollect, Effect.forkScoped({ startImmediately: true }))
    const sent: string[] = []
    const http = HttpClient.make((request) =>
      Effect.sync(() => {
        sent.push(request.url)
        const body =
          'data: {"choices":[{"index":0,"delta":{"content":"ok"},"finish_reason":"stop"}],"usage":{"prompt_tokens":12,"completion_tokens":2,"total_tokens":14}}\n\ndata: [DONE]\n\n'
        return HttpClientResponse.fromWeb(
          request,
          new Response(body, {
            headers: {
              "content-type": "text/event-stream",
              "x-ratelimit-remaining-tokens": "73",
              "x-private": "never return me",
            },
          }),
        )
      }),
    )
    const send = ai
      .stream({ model: resolved.model, prompt: "demo" })
      .pipe(
        UsageMonitor.observe(resolved),
        Stream.runCollect,
        Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
      )
    const stream = yield* send
    expect(sent).toEqual(["https://example.invalid/v1/chat/completions"])
    expect(stream.find((event) => event.type === "text-delta")?.text).toBe("ok")
    const rows = (yield* monitor.snapshot())?.activity
    expect(rows?.find((row) => row.connection.providerID === providerID)?.measurements).toMatchObject([
      { source: "local", used: 1 },
      { source: "manual", limit: 1, remaining: 0 },
      { source: "header", unit: "tokens", remaining: 73, scope: { modelID: id } },
      { source: "local", resource: "requests", used: 1, window: { type: "fixed", start: 0, end: 86_400_000 } },
      { source: "local", resource: "spend", unit: "requests", used: 1, window: { type: "fixed" } },
      { source: "local", resource: "tokens", used: 14, window: { type: "rolling", durationMs: 60_000 } },
      { source: "local", resource: "tokens", used: 14, window: { type: "fixed" } },
      { source: "local", resource: "requests", used: 1, scope: { type: "model", modelID: id } },
    ])
    expect(JSON.stringify(rows)).not.toContain("never return me")
    const local = rows
      ?.find((row) => row.connection.id === connectionID)
      ?.measurements.filter(
        (item) =>
          item.source === "local" && item.scope.type !== "model" && ["tokens", "requests"].includes(item.resource),
      )
    expect(local).toHaveLength(4)
    expect(local?.every((item) => item.limit === undefined && item.remaining === undefined)).toBe(true)
    expect(yield* counts).toEqual({ nvidia: 1, unfamiliar: 0 })
    expect((yield* Fiber.join(events))[0].type).toBe("usage.updated")
    yield* TestClock.adjust(59_999)
    expect(yield* manual).toMatchObject({ remaining: 0 })
    yield* TestClock.adjust(1)
    expect(yield* manual).toMatchObject({ remaining: 1 })
    expect(yield* counts).toEqual({ nvidia: 0, unfamiliar: 0 })
    const limited = HttpClient.make((request) =>
      Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          new Response("Too many requests", {
            status: 429,
            headers: { "retry-after": "5" },
          }),
        ),
      ),
    )
    const error = yield* ai
      .generate({ model: resolved.model, prompt: "demo" })
      .pipe(
        UsageMonitor.observe(resolved),
        Effect.flip,
        Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, limited))),
      )
    expect(error.status).toBe(429)
    const readings = (yield* monitor.snapshot())?.activity.find(
      (row) => row.connection.providerID === providerID,
    )?.measurements
    expect(readings?.find((row) => row.resource === "access")).toMatchObject({ error: "limited", retryAt: 65_000 })
    expect(readings?.find((row) => row.resource === "tokens")).toMatchObject({ state: "stale", remaining: 73 })
    expect(readings?.filter((row) => row.source === "local" && row.resource === "tokens")).toMatchObject([
      { used: 14, window: { type: "fixed" } },
    ])
    expect(yield* counts).toEqual({ nvidia: 1, unfamiliar: 0 })
    const second = yield* resolver.resolve(Model.Ref.make({ providerID, id: other }))
    if (!second) throw new Error("Missing second model")
    const rejected = HttpClient.make((request) =>
      Effect.succeed(HttpClientResponse.fromWeb(request, new Response("limited", { status: 429 }))),
    )
    yield* ai
      .generate({ model: second.model, prompt: "demo" })
      .pipe(
        UsageMonitor.observe(second),
        Effect.flip,
        Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, rejected))),
      )
    const limits = (yield* monitor.snapshot())!.activity
      .find((row) => row.connection.id === connectionID)!
      .measurements.filter((item) => item.resource === "access")
    expect(limits).toHaveLength(2)
    const missing = limits.find((item) => item.scope.modelID === other)
    expect(missing).toMatchObject({ error: "limited", scope: { type: "model" } })
    expect(missing?.retryAt).toBeUndefined()
    expect(missing?.resetsAt).toBeUndefined()
    expect(limits.find((item) => item.scope.modelID === id)?.retryAt).toBe(65_000)
    expect(yield* monitor.manualLimit({ connectionID, rpm: null })).toBe(true)
    expect(yield* manual).toBeUndefined()
    for (const kind of ["dailyRequests", "dailyTokens", "weeklyRequests", "monthlyRequests", "tpm"] as const) {
      expect(yield* monitor.manualLimit({ connectionID, kind, limit: 10 })).toBe(true)
    }
    const caps = (yield* monitor.snapshot())!.activity
      .find((row) => row.connection.id === connectionID)!
      .measurements.filter((item) => item.manualKind)
    expect(caps).toHaveLength(5)
    expect(caps.find((item) => item.manualKind === "dailyTokens")).toMatchObject({
      state: "unknown",
      remaining: undefined,
    })
    expect(caps.find((item) => item.manualKind === "dailyRequests")).toMatchObject({
      used: 3,
      remaining: 7,
      resetsAt: 86400000,
    })
    expect(caps.find((item) => item.manualKind === "weeklyRequests")).toMatchObject({ used: 3, resetsAt: 4 * 86400000 })
    expect(caps.find((item) => item.manualKind === "monthlyRequests")).toMatchObject({
      used: 3,
      resetsAt: 31 * 86400000,
    })
    for (const item of caps) yield* monitor.manualLimit({ connectionID, kind: item.manualKind, limit: null })
    expect(yield* manual).toBeUndefined()
    yield* send
    yield* TestClock.adjust(1000)
    const unavailable = HttpClient.make((request) =>
      Effect.succeed(HttpClientResponse.fromWeb(request, new Response("busy", { status: 503 }))),
    )
    yield* ai
      .generate({ model: resolved.model, prompt: "demo" })
      .pipe(
        UsageMonitor.observe(resolved),
        Effect.flip,
        Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, unavailable))),
      )
    const active = monitor
      .snapshot()
      .pipe(
        Effect.map((snapshot) => snapshot?.activity.find((row) => row.connection.id === connectionID)?.measurements),
      )
    const failed = yield* active
    expect(failed?.find((item) => item.source === "header" && item.unit === "tokens")).toMatchObject({
      remaining: 73,
      state: "stale",
      successfulAt: 60_000,
    })
    expect(failed?.find((item) => item.resource === "access" && item.scope.modelID === other)?.error).toBe("limited")
    const success = yield* send
    expect(success.find((event) => event.type === "text-delta")?.text).toBe("ok")
    expect((yield* active)?.find((item) => item.resource === "access" && item.scope.modelID === other)?.error).toBe(
      "limited",
    )
    expect((yield* active)?.find((item) => item.source === "header" && item.unit === "tokens")).toMatchObject({
      remaining: 73,
      state: "known",
      successfulAt: 61_000,
    })
    const previous = yield* monitor.recent()
    expect(yield* monitor.privacy({ analytics: false })).toEqual({ remote: true, analytics: false, days: 90 })
    const denied = yield* ai
      .generate({ model: resolved.model, prompt: "demo" })
      .pipe(
        UsageMonitor.observe(resolved),
        Effect.flip,
        Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, rejected))),
      )
    expect(denied.status).toBe(429)
    expect((yield* active)?.find((item) => item.resource === "access" && item.scope.modelID === id)?.error).toBe(
      "limited",
    )
    expect((yield* active)?.some((item) => item.source === "local")).toBe(false)
    expect(yield* monitor.recent()).toEqual(previous)
    yield* monitor.privacy({ clear: true })
    yield* monitor.privacy({ analytics: true })
    expect(yield* monitor.recent()).toEqual([])
    yield* send
    expect(yield* monitor.recent()).toHaveLength(1)
    yield* TestClock.adjust(32 * 86_400_000)
    expect(yield* monitor.privacy({ days: 31 })).toMatchObject({ days: 31 })
    expect(yield* monitor.recent()).toEqual([])
  }),
)

transport.live("two Responses calls over a reused WebSocket record two attempts, not one handshake", () =>
  Effect.gen(function* () {
    const providers = yield* Provider.Service
    const resolver = yield* ModelResolver.Service
    const monitor = yield* UsageMonitor.Service
    const sockets = yield* SessionModelTransport.Service
    const sessionID = SessionID.create()
    yield* createSession(sessionID)
    let count = 0
    const server = yield* makeWebSocketServer({
      message: (socket) => {
        const id = `resp_${++count}`
        socket.send(JSON.stringify({ type: "response.created", response: { id } }))
        socket.send(
          JSON.stringify({
            type: "response.completed",
            response: { id, output: [], usage: { input_tokens: 10, output_tokens: count, total_tokens: 10 + count } },
          }),
        )
      },
    })
    const providerID = Provider.ID.openai
    const id = Model.ID.make("gpt-5.2")
    yield* providers.transform((editor) => {
      editor.update(providerID, (provider) => {
        provider.activation = "enabled"
        provider.package = "@opencode/ai/providers/openai/responses"
        provider.settings = { apiKey: "fixture", baseURL: server.url.replace(/^ws/, "http").replace(/responses$/, "") }
      })
      editor.models.update(providerID, id, () => {})
    })
    const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
    if (!resolved) throw new Error("Missing model")
    const webSocket = sockets.bind(sessionID)
    const http = HttpClient.make(() => Effect.die("Unexpected HTTP fallback"))
    const send = (prompt: string) =>
      AI.Service.use((llm) => llm.generate(ai.request({ model: resolved.model, prompt }), { webSocket })).pipe(
        UsageMonitor.observe(resolved, { operation: "chat", sessionID }),
        Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
      )
    yield* Effect.gen(function* () {
      yield* send("one")
      const connectionID = (yield* monitor.snapshot())!.activity[0].connection.id
      yield* charge(connectionID)
      const rule = { scope: "provider", period: "week", connectionID } as const
      yield* monitor.budget({ ...rule, change: { limit: 0.1, hard: true } })
      expect((yield* Effect.flip(send("blocked"))).reason).toMatchObject({ parameter: "usage.budget" })
      expect(server.state.messages).toHaveLength(1)
      yield* monitor.budget({ ...rule, change: null })
      yield* send("two")
    }).pipe(Effect.ensuring(sockets.close(sessionID)))
    expect(server.state.opens).toBe(1)
    expect(server.state.messages).toHaveLength(2)
    const attempts = (yield* monitor.recent()).filter((row) => row.sessionID === sessionID)
    expect(attempts.map((row) => row.spend?.total).sort()).toEqual([11, 12])
    expect(attempts.every((row) => row.outcome === "completed" && row.sessionID === sessionID)).toBe(true)
    expect((yield* monitor.snapshot())?.activity[0].requests).toHaveLength(3)
  }),
)

const availablePlans = new Set<string>()
transportLayer(
  HttpClient.make((request) =>
    Effect.sync(() => {
      const account = request.headers["chatgpt-account-id"]
      const allowed = availablePlans.has(account)
      return HttpClientResponse.fromWeb(
        request,
        Response.json({
          account_id: account,
          plan_type: "plus",
          rate_limit: {
            allowed,
            limit_reached: !allowed,
            primary_window: { used_percent: allowed ? 20 : 100, limit_window_seconds: 18000, reset_after_seconds: 500 },
          },
        }),
      )
    }),
  ),
).effect("Codex: priority, confirmed exhaustion, paid API and return without changing the active connection", () =>
  Effect.gen(function* () {
    const monitor = yield* UsageMonitor.Service
    const integrations = yield* Integration.Service
    const credentials = yield* Credential.Service
    const providers = yield* Provider.Service
    const models = yield* Model.Service
    const resolver = yield* ModelResolver.Service
    const integrationID = Integration.ID.make("openai")
    const methodID = Integration.MethodID.make("chatgpt-browser")
    const providerID = Provider.ID.openai
    const modelID = Model.ID.make("gpt-5.6")
    yield* integrations.transform((editor) =>
      editor.method.update({
        integrationID,
        method: { type: "oauth", id: methodID, label: "ChatGPT" },
        authorize: () => Effect.die("unexpected login"),
      }),
    )
    for (const id of ["one", "two"]) {
      yield* credentials.create({
        integrationID,
        activate: id === "one",
        value: Credential.OAuth.make({
          type: "oauth",
          methodID,
          access: id,
          refresh: id,
          expires: 0,
          metadata: { accountID: id },
        }),
      })
    }
    yield* providers.transform((editor) => {
      editor.update(providerID, (item) => {
        item.package = "@opencode/ai/providers/openai/responses"
        item.settings = { baseURL: "https://chatgpt.com/backend-api/codex" }
        item.headers = { "ChatGPT-Account-ID": "one" }
      })
      editor.models.update(providerID, modelID, () => {})
    })
    const target = { providerID, modelID }
    const plan = yield* monitor.route(target)
    expect(plan?.options).toHaveLength(2)
    const members = plan!.options.map((item) => item.id).reverse()
    const saved = yield* monitor.route({
      ...target,
      change: { mode: "priority", members, allowMetered: false, reserve: 0 },
    })
    expect(saved?.next).toEqual({ id: members[0], reason: "priority" })
    const model = yield* models.get(providerID, modelID)
    const resolved = yield* resolver.resolveModel(model!, undefined, true)
    expect(resolved.codexAccount).toBe("two")
    const http = HttpClient.make((request) =>
      Effect.gen(function* () {
        expect(request.headers.authorization).toBe("Bearer two")
        expect(request.headers["chatgpt-account-id"]).toBe("two")
        return HttpClientResponse.fromWeb(request, new Response("denied", { status: 403 }))
      }),
    )
    const error = yield* ai
      .generate({ model: resolved.model, prompt: "test" })
      .pipe(Effect.flip, Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))))
    expect(error.status).toBe(403)
    expect((yield* resolver.resolveModel(model!, undefined, false)).codexAccount).toBe("one")
    yield* credentials.create({
      integrationID,
      activate: false,
      value: Credential.Key.make({ type: "key", key: "paid" }),
    })
    yield* monitor.price({ ...target, change: { input: 1, output: 2 } })
    const options = yield* monitor.route(target)
    const id = options!.options.find((item) => !item.included)!.id
    const backup = { id, ask: false, limit: 10, period: "day" } as const
    const config = { mode: "priority", members, allowMetered: true, backup, reserve: 0 } as const
    expect((yield* monitor.route({ ...target, change: config }))?.rejected).toBe(false)
    const next = resolver.resolveModel(model!, undefined, true)
    availablePlans.clear()
    availablePlans.add("one")
    expect((yield* next).codexAccount).toBe("one")
    availablePlans.clear()
    yield* TestClock.adjust(1000)
    const api = yield* next
    expect(api.backup?.id).toBe(id)
    const sent: string[] = []
    const client = HttpClient.make((request) =>
      Effect.sync(() => {
        sent.push(request.url)
        expect(request.headers.authorization).toBe("Bearer paid")
        expect(request.headers["chatgpt-account-id"]).toBeUndefined()
        const events = [
          { type: "response.created", response: { id: "resp_demo" } },
          {
            type: "response.completed",
            response: {
              id: "resp_demo",
              output: [],
              usage: {
                input_tokens: 100,
                output_tokens: 20,
                total_tokens: 120,
                input_tokens_details: { cached_tokens: 0 },
                output_tokens_details: { reasoning_tokens: 0 },
              },
            },
          },
        ]
        return HttpClientResponse.fromWeb(
          request,
          new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""), {
            headers: { "content-type": "text/event-stream" },
          }),
        )
      }),
    )
    const send = (resolved: ModelResolver.Resolved) =>
      Effect.gen(function* () {
        const aiService = yield* AI.Service
        yield* aiService
          .stream(ai.request({ model: resolved.model, prompt: "demo" }))
          .pipe(UsageMonitor.observe(resolved, { operation: "chat" }), Stream.runDrain)
      }).pipe(Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, client))))
    const kv = yield* KV.Service
    yield* kv.set(Strategies.enabledKey, false)
    expect((yield* next).codexAccount).toBe("one")
    expect((yield* monitor.route(target))?.next?.reason).toBe("active")
    yield* Effect.flip(send(api))
    expect(sent).toHaveLength(0)
    yield* kv.set(Strategies.enabledKey, true)
    yield* send(yield* next)
    expect(sent).toEqual(["https://api.openai.com/v1/responses"])
    expect((yield* monitor.route(target))?.spending?.[0]).toMatchObject({ held: 0, used: 0.00014 })
    expect((yield* monitor.recent())[0]).toMatchObject({
      connectionID: id,
      reason: "backup",
      spend: { pricing: "estimate" },
    })
    yield* monitor.route({ ...target, change: { ...config, backup: { ...backup, limit: api.backup!.amount } } })
    expect((yield* Effect.flip(next))._tag).toBe("SessionRunnerModel.ModelConfigurationError")
    yield* monitor.route({ ...target, change: { ...config, backup: { ...backup, ask: true } } })
    const asking = yield* next
    expect(asking.backup?.approved).toBe(false)
    yield* Effect.flip(send(asking))
    expect(sent).toHaveLength(1)
    availablePlans.add("two")
    yield* TestClock.adjust(1000)
    expect((yield* next).codexAccount).toBe("two")
  }),
)

transport.effect("ChatGPT quota notifications survive Responses SSE and WebSocket without exposing frames", () =>
  Effect.gen(function* () {
    const monitor = yield* UsageMonitor.Service
    const integrations = yield* Integration.Service
    const credentials = yield* Credential.Service
    const providers = yield* Provider.Service
    const resolver = yield* ModelResolver.Service
    const integrationID = Integration.ID.make("openai")
    const methodID = Integration.MethodID.make("chatgpt-browser")
    const providerID = Provider.ID.openai
    const id = Model.ID.make("gpt-5.2")
    yield* integrations.transform((editor) =>
      editor.method.update({
        integrationID,
        method: { type: "oauth", id: methodID, label: "ChatGPT" },
        authorize: () => Effect.die("unexpected login"),
      }),
    )
    yield* credentials.create({
      integrationID,
      value: Credential.OAuth.make({
        type: "oauth",
        methodID,
        access: "fixture",
        refresh: "fixture",
        expires: 0,
      }),
    })
    yield* providers.transform((editor) => {
      editor.update(providerID, (item) => {
        item.package = "@opencode/ai/providers/openai/responses"
        item.settings = { baseURL: "https://chatgpt.com/backend-api/codex" }
      })
      editor.models.update(providerID, id, () => {})
    })
    const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
    if (!resolved) throw new Error("Missing model")
    const frames = (used: number) =>
      [
        { type: "response.created", response: { id: "resp_fixture" } },
        {
          type: "codex.rate_limits",
          plan_type: "plus",
          private: "private-body",
          rate_limits: { primary: { used_percent: used, window_minutes: 300, reset_at: 3000 } },
        },
        { type: "codex.rate_limits", rate_limits: { primary: { used_percent: "bad" } } },
        { type: "response.completed", response: { id: "resp_fixture", output: [] } },
      ].map((item) => JSON.stringify(item))
    const http = HttpClient.make((request) =>
      Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          new Response(
            frames(12)
              .map((text) => `data: ${text}\n\n`)
              .join(""),
            {
              headers: {
                "content-type": "text/event-stream",
                "x-codex-secondary-used-percent": "0",
                "x-codex-secondary-window-minutes": "10080",
              },
            },
          ),
        ),
      ),
    )
    const queue = yield* Queue.unbounded<string>()
    const layer = SessionModelTransport.makeLayer({
      open: () =>
        Effect.succeed({
          sendText: () => Queue.offerAll(queue, frames(28)).pipe(Effect.asVoid),
          messages: Stream.fromQueue(queue),
          close: Effect.void,
        }),
    })
    yield* Effect.gen(function* () {
      const sockets = yield* SessionModelTransport.Service
      const llm = yield* AI.Service
      for (const webSocket of [undefined, sockets.bind(SessionID.create())]) {
        yield* llm
          .stream(ai.request({ model: resolved.model, prompt: "demo" }), { webSocket })
          .pipe(UsageMonitor.observe(resolved), Stream.runDrain)
        const values = (yield* monitor.snapshot())!.activity[0].measurements
        expect(values.find((item) => item.slot === "primary")).toMatchObject({
          source: "sdk",
          plan: "Plus",
          used: webSocket ? 28 : 12,
          window: { durationMs: 18000000 },
          resetsAt: 3000000,
        })
        expect(values.find((item) => item.slot === "secondary")).toMatchObject({ source: "header", remaining: 100 })
        expect(JSON.stringify(values)).not.toContain("private-body")
        yield* TestClock.adjust(1)
      }
    }).pipe(Effect.provide(layer), Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))))
    expect(yield* monitor.recent()).toHaveLength(2)
  }),
)

transport.effect("one subagent step retries after HTTP 429; final usage includes cache and reasoning once", () =>
  Effect.gen(function* () {
    const providers = yield* Provider.Service
    const resolver = yield* ModelResolver.Service
    const monitor = yield* UsageMonitor.Service
    const id = Model.ID.make("demo")
    const providerID = Provider.ID.make("custom")
    yield* providers.transform((editor) => {
      editor.update(providerID, (provider) => {
        provider.activation = "enabled"
        provider.package = "@opencode/ai/providers/openai-compatible"
        provider.settings = { apiKey: "fixture-private", baseURL: "https://example.invalid/v1" }
      })
      editor.models.update(providerID, id, () => {})
    })
    const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
    if (!resolved) throw new Error("Missing model")
    const origin = {
      operation: "chat",
      sessionID: SessionID.create(),
      parentID: SessionID.create(),
      userMessageID: SessionMessage.ID.create(),
      assistantMessageID: SessionMessage.ID.create(),
      agent: Agent.ID.make("explore"),
    } as const
    yield* createSession(origin.parentID)
    yield* createSession(origin.sessionID, origin.parentID)
    const target = { providerID, modelID: id }
    const price = { input: 2, output: 3, read: 1, write: 4, reasoning: 6 }
    expect(yield* monitor.price({ ...target, change: price })).toEqual({ price })
    expect(yield* monitor.price(target)).toEqual({ price })
    expect(yield* monitor.price({ ...target, providerID: Provider.ID.make("another") })).toEqual({ price: null })
    let calls = 0
    const http = HttpClient.make((request) =>
      Effect.sync(() => {
        if (++calls === 1) return HttpClientResponse.fromWeb(request, new Response("limited", { status: 429 }))
        const body = [
          { choices: [{ index: 0, delta: { content: "private-output" }, finish_reason: "stop" }] },
          {
            choices: [],
            usage: {
              prompt_tokens: 18,
              completion_tokens: 8,
              total_tokens: 26,
              prompt_tokens_details: { cached_tokens: 7 },
              cache_creation_input_tokens: 5,
              completion_tokens_details: { reasoning_tokens: 3 },
            },
          },
        ]
          .map((frame) => `data: ${JSON.stringify(frame)}\n\n`)
          .join("")
        return HttpClientResponse.fromWeb(
          request,
          new Response(body + "data: [DONE]\n\n", {
            headers: { "content-type": "text/event-stream" },
          }),
        )
      }),
    )
    yield* ai
      .stream({ model: resolved.model, prompt: "private-input" })
      .pipe(
        UsageMonitor.observe(resolved, origin),
        Stream.runDrain,
        Effect.retry({ times: 1 }),
        Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
      )
    const rows = yield* monitor.recent()
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ ...origin, number: 1, status: 429, outcome: "failed" })
    expect(rows[0].spend).toBeUndefined()
    expect(rows[1]).toMatchObject({
      ...origin,
      number: 2,
      status: 200,
      outcome: "completed",
      stepID: rows[0].stepID,
      spend: { total: 26, input: 18, output: 8, read: 7, write: 5, fresh: 6, reasoning: 3 },
    })
    expect(rows[1].id).not.toBe(rows[0].id)
    expect(rows[1].spend).toMatchObject({ usd: 0.000072, pricing: "estimate", customPrice: true })
    expect(yield* monitor.price({ ...target, change: null })).toEqual({ price: null })
    expect((yield* monitor.recent())[1].spend?.usd).toBe(0.000072)
    expect(JSON.stringify(rows)).not.toContain("private")
  }),
)

transport.effect("a late bill cannot restore erased history or bypass an explicit spending limit", () =>
  Effect.gen(function* () {
    const monitor = yield* UsageMonitor.Service
    const usageObserver = monitor.bind({ integrationID: Integration.ID.make("test") }, Model.ID.make("demo"), [])
    const started = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    const send = Effect.gen(function* () {
      const observer = yield* UsageTransport.Current
      if (!observer) throw new Error("Missing SDK observer")
      yield* observer.opened()
      yield* Deferred.succeed(started, undefined)
      yield* Deferred.await(release)
      return { usage: Usage.make({ cost: { source: "provider", usd: 0.1 } }) }
    }).pipe(UsageMonitor.observe({ usageObserver }))
    yield* monitor.budget({ scope: "total", period: "day", change: { limit: 0.2, hard: true } })
    const pending = yield* send.pipe(Effect.forkChild({ startImmediately: true }))
    yield* Deferred.await(started)
    expect(yield* monitor.recent()).toHaveLength(1)
    yield* monitor.privacy({ clear: true })
    yield* Deferred.succeed(release, undefined)
    yield* Fiber.join(pending)
    expect(yield* monitor.recent()).toEqual([])
    expect((yield* monitor.snapshot())?.budgets).toMatchObject([{ used: 0.1 }])
    yield* monitor.privacy({ analytics: false })
    yield* send
    yield* monitor.privacy({ analytics: true })
    expect(yield* monitor.recent()).toEqual([])
    expect((yield* monitor.snapshot())?.budgets).toMatchObject([{ used: 0.2 }])
    expect(yield* Effect.flip(send)).toMatchObject({ reason: { parameter: "usage.budget" } })
    yield* TestClock.adjust(86_400_000)
    yield* send
    expect((yield* monitor.snapshot())?.budgets).toMatchObject([{ used: 0.1, previous: 0.2 }])
  }),
)

transport.effect("cancelling an SDK stream after a billed step retains usage, TTFT and the reported free price", () =>
  Effect.gen(function* () {
    const monitor = yield* UsageMonitor.Service
    const integrationID = Integration.ID.make("test")
    const usageObserver = monitor.bind({ integrationID }, Model.ID.make("demo"), [])
    const started = yield* Deferred.make<void>()
    const billed = yield* Deferred.make<void>()
    const usage = Usage.make({
      inputTokens: 25,
      nonCachedInputTokens: 12,
      cacheReadInputTokens: 10,
      cacheWriteInputTokens: 3,
      contextTokens: 5,
      outputTokens: 7,
      reasoningTokens: 2,
      cost: { source: "provider", usd: 0 },
    })
    const fiber = yield* Stream.unwrap(
      Effect.gen(function* () {
        const observer = yield* UsageTransport.Current
        if (!observer) throw new Error("Missing SDK observer")
        yield* observer.opened()
        yield* Deferred.succeed(started, undefined)
        yield* Effect.sleep("110 millis")
        return Stream.make(
          StreamEvent.textDelta({ id: "first", text: "partial" }),
          StreamEvent.stepFinish({ index: 0, reason: "stop", usage }),
        ).pipe(Stream.concat(Stream.never))
      }),
    ).pipe(
      UsageMonitor.observe({ usageObserver }, { operation: "compaction" }),
      Stream.runForEach((event) => (event.type === "step-finish" ? Deferred.succeed(billed, undefined) : Effect.void)),
      Effect.forkScoped(),
    )
    yield* Deferred.await(started)
    yield* TestClock.adjust("110 millis")
    yield* Deferred.await(billed)
    yield* TestClock.adjust("230 millis")
    yield* Fiber.interrupt(fiber)
    expect(yield* monitor.recent()).toMatchObject([
      {
        number: 1,
        operation: "compaction",
        outcome: "cancelled",
        started: 0,
        firstToken: 110,
        ended: 340,
        spend: {
          total: 32,
          input: 25,
          output: 7,
          fresh: 12,
          read: 10,
          write: 3,
          reasoning: 2,
          usd: 0,
          pricing: "provider",
        },
      },
    ])
  }),
)

transport.effect("media counts outputs and charges a video once across status and repeated downloads", () =>
  Effect.gen(function* () {
    const providers = yield* Provider.Service
    const monitor = yield* UsageMonitor.Service
    const kv = yield* KV.Service
    const image = Model.Ref.make({ providerID: Provider.ID.make("openai"), id: Model.ID.make("gpt-image-1") })
    const video = Model.Ref.make({ providerID: Provider.ID.make("openrouter"), id: Model.ID.make("video-model") })
    yield* providers.transform((editor) => {
      for (const ref of [image, video]) {
        editor.update(ref.providerID, (provider) => {
          provider.activation = "enabled"
          provider.settings = { apiKey: "fixture-private" }
        })
        editor.models.update(ref.providerID, ref.id, (item) => {
          item.type = ref === image ? "image" : "video"
          item.package =
            ref === image ? "@opencode/ai/providers/openai/images" : "@opencode/ai/providers/openrouter/videos"
        })
      }
    })
    const http = HttpClient.make((request) =>
      Effect.sync(() => {
        const body = request.url.endsWith("/images/generations")
          ? { data: [{ b64_json: "aW1hZ2U=" }], output_format: "png" }
          : request.method === "POST"
            ? { id: "private-job", status: "pending" }
            : {
                status: "completed",
                unsigned_urls: ["https://openrouter.ai/api/v1/videos/private-job/content"],
                usage: { cost: 0.32 },
              }
        return HttpClientResponse.fromWeb(request, Response.json(body))
      }),
    )
    const service = yield* Generate.Service.pipe(
      Effect.provide(
        Generate.layer.pipe(
          Layer.provide(
            Layer.mergeAll(Layer.succeed(AIHttpClient, http), AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
          ),
        ),
      ),
    )
    const sessionID = SessionID.create()
    yield* createSession(sessionID)
    yield* service
      .image({ model: image, prompt: "private" })
      .pipe(UsageLedger.invocation({ sessionID, agent: Agent.ID.make("build"), messageID: SessionMessage.ID.create() }))
    yield* Effect.gen(function* () {
      const job = yield* service.video.start({ model: video, prompt: "private", duration: 5 })
      yield* kv.set("video:local-job", { status: "running", remote: job.id })
      yield* service.video.status(video, job.id)
      yield* service.video.result(video, job.id)
      yield* monitor.budget({ scope: "total", period: "day", change: { limit: 0.3, hard: true } })
      expect((yield* Effect.flip(service.image({ model: image, prompt: "blocked" })))._tag).toBe(
        "Generate.InvalidRequestError",
      )
      yield* service.video.result(video, job.id)
    }).pipe(Effect.provideService(UsageLedger.Current, { sessionID, videoID: "local-job" }))
    const rows = yield* monitor.recent()
    expect(rows.map((item) => item.operation)).toEqual([
      "image",
      "video",
      "video-status",
      "video-result",
      "video-result",
    ])
    expect(rows.filter((item) => item.spend)).toMatchObject([
      { sessionID, spend: { images: 1 } },
      { sessionID, spend: { videos: 1, usd: 0.32, pricing: "provider" } },
    ])
    expect(rows.every((item) => item.spend?.total === undefined && item.spend?.videoSeconds === undefined)).toBe(true)
    expect(JSON.stringify(rows)).not.toContain("private")
    const download = (videoID: string) =>
      service.video
        .result(video, "private-job")
        .pipe(Effect.provideService(UsageLedger.Current, { sessionID, videoID }))
    yield* monitor.privacy({ clear: true })
    yield* download("local-job")
    expect((yield* monitor.snapshot())?.budgets?.[0].used).toBe(0.32)
    expect((yield* monitor.recent())[0].spend).toBeUndefined()
    yield* monitor.privacy({ analytics: false })
    yield* kv.set("video:next-job", { status: "running", remote: "private-job" })
    yield* download("next-job")
    yield* download("next-job")
    expect((yield* monitor.snapshot())?.budgets?.[0].used).toBe(0.64)
    expect(yield* monitor.recent()).toHaveLength(1)
    yield* monitor.privacy({ analytics: true })
    yield* download("next-job")
    expect((yield* monitor.snapshot())?.budgets?.[0].used).toBe(0.64)
    expect((yield* monitor.recent()).every((item) => !item.spend)).toBe(true)
  }),
)

for (const block of [false, true])
  transport.effect(
    `Claude Agent attributes a hidden retry to its actual folder without exposing either path (budget ${block})`,
    () =>
      Effect.gen(function* () {
        const sdk = yield* AISDK.Service
        const providers = yield* Provider.Service
        const monitor = yield* UsageMonitor.Service
        const resolver = yield* ModelResolver.Service
        const id = Model.ID.make("haiku")
        const providerID = Provider.ID.claudeAgent
        const settings = { configDir: ["/private-a", "/private-b"] }
        const refused = FakeClaude.expectTurn({ recording: "api-error" })
        const replies = refused.replies.flatMap((message: SDKMessage): SDKMessage[] => {
          if (message.type === "assistant" && message.error)
            return [
              {
                type: "rate_limit_event",
                uuid: crypto.randomUUID(),
                session_id: message.session_id,
                rate_limit_info: { status: "rejected", rateLimitType: "seven_day", resetsAt: 300 },
              },
              { ...message, error: "rate_limit" as const },
            ]
          if (message.type === "result" && message.subtype === "success")
            return [{ ...message, is_error: true, api_error_status: 429 }]
          return [message]
        })
        const claude = FakeClaude.make([
          FakeClaude.expectStartup(),
          { ...refused, replies },
          FakeClaude.expectInterrupt(),
          ...(block ? [] : [FakeClaude.expectStartup(), FakeClaude.expectTurn(), FakeClaude.expectInterrupt()]),
        ])
        const session = yield* TestSessions.start(claude, TestSessions.storage(), settings)
        yield* sdk.hook.sdk((event) => {
          event.sdk = { languageModel: () => session.model }
        })
        yield* providers.transform((editor) => {
          editor.update(providerID, (provider) => {
            provider.activation = "enabled"
            provider.package = Provider.aisdk("@opencode/claude-agent")
            provider.settings = settings
          })
          editor.models.update(providerID, id, () => {})
        })
        const before = (yield* monitor.snapshot())!.activity
        expect(before.map((row) => row.connection.ordinal)).toEqual([1, 2])
        if (block) {
          const connectionID = before[1].connection.id
          yield* charge(connectionID)
          expect(
            yield* monitor.budget({
              scope: "account",
              period: "day",
              connectionID,
              change: { limit: 0.1, hard: true },
            }),
          ).toBe(true)
        }
        const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
        if (!resolved) throw new Error("Missing SDK model")
        const send = ai.stream({ model: resolved.model, prompt: "demo" }).pipe(
          UsageMonitor.observe(resolved, {
            operation: "generate",
            generateReason: "programmatic",
            generationID: "job",
          }),
          Stream.runCollect,
          Effect.provide(
            AI.layerWith(
              Layer.succeed(
                HttpClient.HttpClient,
                HttpClient.make(() => Effect.die("Unexpected HTTP")),
              ),
            ),
          ),
        )
        if (block) {
          const error = yield* Effect.flip(send)
          expect(error.reason).toMatchObject({ _tag: "InvalidRequest", parameter: "usage.budget" })
          expect(error.message).not.toContain("private-")
          expect((yield* monitor.recent()).filter((item) => item.id !== "charge")).toMatchObject([
            { connectionID: before[0].connection.id, status: 429, outcome: "failed" },
          ])
          yield* session.registry.close()
          claude.check()
          return
        }
        yield* send
        const attempts = yield* monitor.recent()
        expect(attempts).toMatchObject([
          { connectionID: before[0].connection.id, number: 1, outcome: "failed", status: 429 },
          { connectionID: before[1].connection.id, number: 2, outcome: "completed" },
        ])
        expect(attempts[0].stepID).toBe(attempts[1].stepID)
        expect(attempts.map((row) => row.generateReason)).toEqual(["programmatic", "programmatic"])
        expect(attempts.map((row) => row.generationID)).toEqual(["job", "job"])
        expect(attempts[0].id).not.toBe(attempts[1].id)
        const after = (yield* monitor.snapshot())!.activity
        expect(after.map((row) => row.requests.length)).toEqual([1, 1])
        expect(after[0].measurements.find((item) => item.error)).toMatchObject({ error: "limited", retryAt: 300000 })
        expect(after[1].measurements.some((item) => item.error)).toBe(false)
        expect(JSON.stringify(after)).not.toContain("private-")
        yield* session.registry.close()
        claude.check()
      }),
  )

transport.effect("Claude Agent replay reaches the resolved connection through the AI SDK without extra HTTP", () =>
  Effect.gen(function* () {
    const sdk = yield* AISDK.Service
    const providers = yield* Provider.Service
    const monitor = yield* UsageMonitor.Service
    const resolver = yield* ModelResolver.Service
    const id = Model.ID.make("example")
    const providerID = Provider.ID.claudeAgent
    const convert = ConvertClaudeStream.make(TestTools.tools)
    const parts: LanguageModelV3StreamPart[] = []
    for (const line of Recorder.load("tools")) {
      if (line.from !== "claude" || line.message.type === "control_response") continue
      parts.push(...convert(line.message as SDKMessage))
      if (parts.at(-1)?.type === "finish") break
    }
    yield* sdk.hook.sdk((event) => {
      event.sdk = {
        languageModel: () => ({
          specificationVersion: "v3",
          provider: providerID,
          modelId: id,
          doStream: () =>
            Promise.resolve({
              stream: new ReadableStream({
                start(controller) {
                  for (const part of parts) controller.enqueue(part)
                  controller.close()
                },
              }),
            }),
        }),
      }
    })
    yield* providers.transform((editor) => {
      editor.update(providerID, (provider) => {
        provider.activation = "enabled"
        provider.package = Provider.aisdk("@opencode/claude-agent")
      })
      editor.models.update(providerID, id, () => {})
    })
    const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
    if (!resolved) throw new Error("Missing SDK model")
    const events = yield* ai.stream({ model: resolved.model, prompt: "demo" }).pipe(
      UsageMonitor.observe(resolved),
      Stream.runCollect,
      Effect.provide(
        AI.layerWith(
          Layer.succeed(
            HttpClient.HttpClient,
            HttpClient.make(() => Effect.die("Unexpected HTTP")),
          ),
        ),
      ),
    )
    expect(events.filter((event) => event.type === "tool-call")).toHaveLength(2)
    const snapshot = yield* monitor.snapshot()
    expect(snapshot?.activity[0].measurements.slice(0, 2)).toMatchObject([
      { source: "local", used: 1 },
      { source: "sdk", unit: "percent", used: 0, resetsAt: 1792213800000 },
    ])
  }),
)

for (const apiKey of ["public", "private-zen"]) {
  transport.effect(
    `Zen ${apiKey === "public" ? "public" : "key"} accounts for a stream without assuming a balance`,
    () =>
      Effect.gen(function* () {
        const providers = yield* Provider.Service
        const resolver = yield* ModelResolver.Service
        const monitor = yield* UsageMonitor.Service
        const providerID = Provider.ID.opencode
        const id = Model.ID.make("demo-free")
        yield* providers.transform((editor) => {
          editor.update(providerID, (item) => {
            item.activation = "enabled"
            item.package = "@opencode/ai/providers/openai-compatible"
            item.settings = { apiKey, baseURL: "https://opencode.ai/inference/openai/v1" }
          })
          editor.models.update(providerID, id, () => {})
        })
        expect((yield* monitor.snapshot())?.activity).toHaveLength(apiKey === "public" ? 0 : 1)
        const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
        if (!resolved) throw new Error("Missing Zen model")
        let limited = true
        const http = HttpClient.make((request) => {
          if (limited)
            return Effect.succeed(
              HttpClientResponse.fromWeb(
                request,
                Response.json({ error: { message: "limit" } }, { status: 429, headers: { "retry-after": "4" } }),
              ),
            )
          const event = {
            choices: [{ index: 0, delta: { content: "ok" }, finish_reason: "stop" }],
            usage: { prompt_tokens: 11, completion_tokens: 2, total_tokens: 13 },
          }
          return Effect.succeed(
            HttpClientResponse.fromWeb(
              request,
              new Response(`data: ${JSON.stringify(event)}\n\ndata: [DONE]\n\n`, {
                headers: { "content-type": "text/event-stream", "x-ratelimit-remaining-requests": "2" },
              }),
            ),
          )
        })
        const send = ai
          .stream({ model: resolved.model, prompt: "demo" })
          .pipe(
            UsageMonitor.observe(resolved),
            Stream.runDrain,
            Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
          )
        yield* Effect.flip(send)
        const failure = (yield* monitor.snapshot())!.activity[0].measurements.find((row) => row.resource === "access")
        expect(failure).toMatchObject({ error: "limited", retryAt: 4000 })
        yield* TestClock.adjust(4000)
        limited = false
        yield* send
        const rows = (yield* monitor.snapshot())!.activity
        expect(rows[0].measurements.some((row) => row.error)).toBe(false)
        expect(rows).toHaveLength(1)
        expect(rows[0].connection.method).toBe(apiKey === "public" ? "keyless" : "config")
        expect(rows[0].measurements.find((row) => row.source === "header")).toMatchObject({
          remaining: 2,
          resource: "requests",
        })
        expect(rows[0].measurements.some((row) => row.resource === "balance" || row.resource === "budget")).toBe(false)
        const attempts = yield* monitor.recent()
        expect(attempts).toHaveLength(2)
        expect(attempts.find((row) => row.outcome === "completed")?.spend?.total).toBe(13)
        expect(attempts.find((row) => row.status === 429)?.spend).toBeUndefined()
        expect(JSON.stringify(rows)).not.toContain("private-zen")
      }),
  )
}

transport.effect("a shared Moonshot key enables polling only for the region that accepted inference", () =>
  withEnv({ MOONSHOT_API_KEY: "fixture-region" }, () =>
    Effect.gen(function* () {
      const integrations = yield* Integration.Service
      const providers = yield* Provider.Service
      const resolver = yield* ModelResolver.Service
      const monitor = yield* UsageMonitor.Service
      const id = Model.ID.make("kimi-k3.1-pro")
      for (const [name, region] of [
        ["moonshotai", "ai"],
        ["moonshotai-cn", "cn"],
      ]) {
        const providerID = Provider.ID.make(name)
        yield* integrations.transform((editor) =>
          editor.method.update({
            integrationID: Integration.ID.make(name),
            method: { type: "env", names: ["MOONSHOT_API_KEY"] },
          }),
        )
        yield* providers.transform((editor) => {
          editor.update(providerID, (item) => {
            item.package = "@opencode/ai/providers/moonshot/chat"
            item.settings = { baseURL: `https://api.moonshot.${region}/v1` }
          })
          editor.models.update(providerID, id, () => {})
        })
      }
      const current = monitor
        .snapshot()
        .pipe(Effect.map((s) => s!.activity.filter((a) => a.remoteSource).map((a) => a.connection.providerID)))
      expect(yield* current).toEqual([])
      const resolved = yield* resolver.resolve(Model.Ref.make({ providerID: Provider.ID.make("moonshotai-cn"), id }))
      if (!resolved) throw new Error("Missing Moonshot model")
      const replies = [
        new Response(null, { status: 401 }),
        new Response('data: {"error":{"code":401,"message":"invalid key"}}\n\n', {
          headers: { "content-type": "text/event-stream" },
        }),
        new Response(
          'data: {"choices":[{"index":0,"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
          { headers: { "content-type": "text/event-stream" } },
        ),
      ]
      const http = HttpClient.make((request) => {
        expect(request.url).toBe("https://api.moonshot.cn/v1/chat/completions")
        expect(request.headers.authorization).toBe("Bearer fixture-region")
        return Effect.succeed(HttpClientResponse.fromWeb(request, replies.shift()!))
      })
      const send = ai
        .stream({ model: resolved.model, prompt: "demo" })
        .pipe(
          UsageMonitor.observe(resolved),
          Stream.runDrain,
          Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
        )
      yield* Effect.flip(send)
      expect(yield* current).toEqual([])
      yield* Effect.flip(send)
      expect(yield* current).toEqual([])
      yield* send
      expect(yield* current).toEqual([Provider.ID.make("moonshotai-cn")])
      expect(yield* withEnv({ MOONSHOT_API_KEY: "replacement" }, () => current)).toEqual([])
      yield* monitor.privacy({ clear: true })
      expect(yield* current).toEqual([])
    }),
  ),
)

transport.effect("Vertex Express env is visible before a call and follows key rotation", () =>
  withEnv({ GOOGLE_VERTEX_API_KEY: "private-first" }, () =>
    Effect.gen(function* () {
      const providers = yield* Provider.Service
      const integrations = yield* Integration.Service
      const monitor = yield* UsageMonitor.Service
      const providerID = Provider.ID.googleVertex
      yield* integrations.transform((editor) =>
        editor.method.update({
          integrationID: Integration.ID.make(providerID),
          method: { type: "env", names: ["GOOGLE_VERTEX_API_KEY"] },
        }),
      )
      yield* providers.transform((editor) => {
        editor.update(providerID, (item) => {
          item.package = "@opencode/ai/providers/google-vertex/gemini"
          item.settings = { location: "global" }
        })
        editor.models.update(providerID, Model.ID.make("gemini-4-carbon"), () => {})
      })
      const read = monitor.snapshot().pipe(Effect.map((snapshot) => snapshot!.activity))
      const first = yield* read
      expect(first).toMatchObject([{ connection: { providerID, method: "env" }, requests: [] }])
      const second = yield* withEnv({ GOOGLE_VERTEX_API_KEY: "private-second" }, () => read)
      expect(second[0].connection.id).not.toBe(first[0].connection.id)
      expect(JSON.stringify(second)).not.toContain("private")
      expect((yield* read)[0].connection.id).toBe(first[0].connection.id)
    }),
  ),
)

for (const method of ["external", "key"] as const) {
  transport.effect(`Azure ${method} keeps the saved resource independent of the active overlay`, () =>
    Effect.gen(function* () {
      const providers = yield* Provider.Service
      const credentials = yield* Credential.Service
      const registry = yield* UsageRegistry.Service
      const integrationID = Integration.ID.make("azure")
      const integrations = yield* Integration.Service
      yield* integrations.transform((editor) =>
        editor.method.update(
          method === "external"
            ? {
                integrationID,
                method: { type: method, id: Integration.MethodID.make("azure-cli"), label: "Azure CLI" },
              }
            : { integrationID, method: { type: method, label: "API key" } },
        ),
      )
      const configure = (resourceName: string) =>
        providers.transform((editor) => {
          editor.update(Provider.ID.azure, (item) => {
            item.package = "@opencode/ai/providers/azure"
            item.settings = { resourceName }
          })
          editor.models.update(Provider.ID.azure, Model.ID.make("custom"), (item) => {
            item.settings = { resourceName: "private-model" }
          })
        })
      const value = (resourceName: string) =>
        method === "external"
          ? Credential.External.make({
              type: method,
              methodID: Integration.MethodID.make("azure-cli"),
              metadata: { resourceName },
            })
          : Credential.Key.make({ type: method, key: "private-key", metadata: { resourceName } })
      yield* configure("private-one")
      const first = yield* credentials.create({ integrationID, value: value("private-one") })
      const before = yield* registry.list()
      expect(before).toHaveLength(2)
      expect(before[0].method).toBe(method)
      expect(before[1].modelIDs?.map(String)).toEqual(["custom"])
      yield* configure("private-two")
      expect(yield* registry.list()).toEqual(before)
      yield* credentials.update(first.id, { value: value("private-two") })
      const after = yield* registry.list()
      expect(after[0].id).not.toBe(before[0].id)
      expect(after[1].id).toBe(before[1].id)
      expect(JSON.stringify(after)).not.toContain("private-")
    }),
  )
}

transport.effect("Bedrock isolates ambient, static, bearer and saved AWS profiles across endpoints", () =>
  Effect.gen(function* () {
    const providers = yield* Provider.Service
    const registry = yield* UsageRegistry.Service
    const credentials = yield* Credential.Service
    const integrations = yield* Integration.Service
    const providerID = Provider.ID.amazonBedrock
    const integrationID = Integration.ID.make(providerID)
    const methodID = Integration.MethodID.make("aws-profile")
    const configure = (settings: Provider.Settings) =>
      providers.transform((editor) => {
        editor.update(providerID, (p) => {
          p.activation = "enabled"
          p.package = "@opencode/ai/providers/amazon-bedrock"
          p.settings = { region: "us-east-1", ...settings }
        })
        editor.models.update(providerID, Model.ID.make("mantle"), (item) => {
          item.package = "@opencode/ai/providers/amazon-bedrock/mantle/chat"
        })
      })
    const read = registry.list().pipe(
      Effect.map((rows) => {
        expect(JSON.stringify(rows)).not.toContain("fixture-")
        return rows.map((row) => row.id)
      }),
    )
    yield* configure({})
    const ambient = yield* withEnv({ AWS_ACCESS_KEY_ID: "fixture-a" }, () => read)
    expect(ambient).toHaveLength(2)
    expect(ambient[0]).not.toBe(ambient[1])
    const other = yield* withEnv({ AWS_ACCESS_KEY_ID: "fixture-b" }, () => read)
    const ids = [...ambient, ...other]
    for (const name of ["fixture-a", "fixture-b"]) {
      yield* configure({ credentials: { accessKeyId: "fixture-access", secretAccessKey: name, region: "us-east-1" } })
      ids.push(...(yield* read))
      yield* configure({ apiKey: name })
      ids.push(...(yield* read))
    }
    expect(new Set(ids).size).toBe(12)
    yield* integrations.transform((editor) =>
      editor.method.update({ integrationID, method: { type: "external", id: methodID, label: "AWS profile" } }),
    )
    const value = (profile: string) => Credential.External.make({ type: "external", methodID, metadata: { profile } })
    yield* configure({ profile: "fixture-a" })
    const first = yield* credentials.create({ integrationID, value: value("fixture-a") })
    const second = yield* credentials.create({ integrationID, value: value("fixture-b"), activate: false })
    const profiles = yield* read
    expect(new Set(profiles).size).toBe(4)
    yield* configure({ profile: "fixture-b" })
    expect(yield* read).toEqual(profiles)
    yield* integrations.connection.remove(second.id)
    expect(yield* read).toEqual(profiles.slice(0, 2))
    yield* credentials.update(first.id, { value: value("fixture-new") })
    expect((yield* read).some((id) => profiles.includes(id))).toBe(false)
  }),
)

transport.effect("Bedrock Runtime distinguishes model readiness from throttling", () =>
  Effect.gen(function* () {
    const providers = yield* Provider.Service
    const monitor = yield* UsageMonitor.Service
    const resolver = yield* ModelResolver.Service
    const providerID = Provider.ID.amazonBedrock
    const id = Model.ID.make("amazon.nova-lite-v1:0")
    yield* providers.transform((editor) => {
      editor.update(providerID, (p) => {
        p.activation = "enabled"
        p.package = "@opencode/ai/providers/amazon-bedrock"
        p.settings = { region: "us-west-2", apiKey: "fixture-bearer" }
      })
      editor.models.update(providerID, id, () => {})
    })
    const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
    if (!resolved) throw new Error("Missing Runtime model")
    for (const [code, error] of [
      ["ModelNotReadyException", "unavailable"],
      ["ThrottlingException", "limited"],
    ] as const) {
      const http = HttpClient.make((request) => {
        expect(request.url).toMatch(
          /^https:\/\/bedrock-runtime\.us-west-2\.amazonaws\.com\/model\/.*\/converse-stream$/,
        )
        return Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            Response.json(
              { message: "try again" },
              { status: 429, headers: { "x-amzn-errortype": code, "retry-after": "3" } },
            ),
          ),
        )
      })
      yield* ai
        .stream({ model: resolved.model, prompt: "demo" })
        .pipe(
          UsageMonitor.observe(resolved),
          Stream.runDrain,
          Effect.flip,
          Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
        )
      const issue = (yield* monitor.snapshot())!.activity[0].measurements.find((r) => r.error)
      expect(issue).toMatchObject({ error, retryAt: 3000, window: { type: "unknown" } })
    }
  }),
)

for (const mode of ["bearer", "profile", "ambient", "static"] as const) {
  transport.effect(`Bedrock ${mode} tracks Mantle inference without resolving another account`, () =>
    Effect.gen(function* () {
      const root = yield* tmpdirScoped("usage-aws-")
      const file = `${root.path}/credentials`
      yield* Effect.promise(() =>
        Bun.write(file, "[demo]\naws_access_key_id=fixture-profile\naws_secret_access_key=fixture-secret\n"),
      )
      yield* withEnv(
        {
          AWS_CONFIG_FILE: `${root.path}/config`,
          AWS_SHARED_CREDENTIALS_FILE: file,
          AWS_PROFILE: undefined,
          AWS_ACCESS_KEY_ID: mode === "ambient" ? "fixture-ambient" : undefined,
          AWS_SECRET_ACCESS_KEY: mode === "ambient" ? "fixture-secret" : undefined,
          AWS_SESSION_TOKEN: undefined,
          AWS_BEARER_TOKEN_BEDROCK: undefined,
          AWS_EC2_METADATA_DISABLED: "true",
          AWS_CONTAINER_CREDENTIALS_RELATIVE_URI: undefined,
          AWS_CONTAINER_CREDENTIALS_FULL_URI: undefined,
          AWS_WEB_IDENTITY_TOKEN_FILE: undefined,
        },
        () =>
          Effect.gen(function* () {
            const providers = yield* Provider.Service
            const monitor = yield* UsageMonitor.Service
            const resolver = yield* ModelResolver.Service
            const providerID = Provider.ID.amazonBedrock
            const id = Model.ID.make("openai.gpt-oss-120b")
            const region = "us-west-1"
            const credentials = { region, accessKeyId: "fixture-static", secretAccessKey: "fixture-secret" }
            const settings =
              mode === "bearer"
                ? { apiKey: "fixture-bearer" }
                : mode === "profile"
                  ? { profile: "demo" }
                  : mode === "static"
                    ? { credentials }
                    : {}
            yield* providers.transform((editor) => {
              editor.update(providerID, (p) => {
                p.activation = "enabled"
                p.package = "@opencode/ai/providers/amazon-bedrock/mantle/chat"
                p.settings = { region, ...settings }
              })
              editor.models.update(providerID, id, () => {})
            })
            const current = monitor.snapshot().pipe(Effect.map((s) => s!.activity[0]))
            const before = yield* current
            expect(before.connection.method).toBe(mode === "ambient" || mode === "profile" ? "external" : "config")
            const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
            if (!resolved) throw new Error("Missing Mantle model")
            const chunk = {
              choices: [{ index: 0, delta: { content: "ok" }, finish_reason: "stop" }],
              usage: { prompt_tokens: 7, completion_tokens: 3, total_tokens: 10 },
            }
            const replies = [
              Response.json({ error: { message: "throttled" } }, { status: 429, headers: { "retry-after": "2" } }),
              new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
                headers: { "content-type": "text/event-stream" },
              }),
            ]
            const http = HttpClient.make((request) => {
              expect(request.url).toBe("https://bedrock-mantle.us-west-1.api.aws/v1/chat/completions")
              expect(
                request.headers.authorization?.includes(
                  mode === "bearer" ? "Bearer fixture-bearer" : `Credential=fixture-${mode}/`,
                ),
              ).toBe(true)
              return Effect.succeed(HttpClientResponse.fromWeb(request, replies.shift()!))
            })
            const send = ai
              .stream({ model: resolved.model, prompt: "demo" })
              .pipe(
                UsageMonitor.observe(resolved),
                Stream.runDrain,
                Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
              )
            yield* Effect.flip(send)
            expect((yield* current).measurements.find((r) => r.error)).toMatchObject({
              error: "limited",
              retryAt: 2000,
            })
            yield* TestClock.adjust(2000)
            for (const [status, error] of [
              [401, "auth"],
              [403, "permission"],
              [503, "overloaded"],
            ] as const) {
              replies.unshift(Response.json({ message: "temporary failure" }, { status }))
              yield* Effect.flip(send)
              const row = (yield* current).measurements.find((r) => r.error)
              expect(row?.error).toBe(error)
              expect(row?.remaining).toBeUndefined()
            }
            yield* send
            const after = yield* current
            expect(after.connection.id).toBe(before.connection.id)
            expect(after.requests).toHaveLength(5)
            expect(after.measurements.some((r) => r.error || r.resource === "balance")).toBe(false)
            expect((yield* monitor.recent()).map((row) => row.spend?.total)).toEqual([
              undefined,
              undefined,
              undefined,
              undefined,
              10,
            ])
            expect(JSON.stringify(after)).not.toContain("fixture-")
          }),
      )
    }),
  )
}

for (const name of ["cloudflare-workers-ai", "cloudflare-ai-gateway"]) {
  transport.effect(`${name} binds stored account and gateway even when inactive`, () =>
    Effect.gen(function* () {
      const providers = yield* Provider.Service
      const credentials = yield* Credential.Service
      const integrations = yield* Integration.Service
      const registry = yield* UsageRegistry.Service
      const providerID = Provider.ID.make(name)
      const integrationID = Integration.ID.make(name)
      yield* integrations.transform((editor) =>
        editor.method.update({ integrationID, method: { type: "key", label: "Token" } }),
      )
      const settings = (accountId: string, gatewayId: string) =>
        name === "cloudflare-workers-ai" ? { accountId } : { accountId, gatewayId }
      const configure = (account: string, gateway: string) =>
        providers.transform((editor) =>
          editor.update(providerID, (p) => {
            p.package = `@opencode/ai/providers/${name}`
            p.settings = settings(account, gateway)
          }),
        )
      const login = (account: string, gateway: string) =>
        Credential.Key.make({ type: "key", key: "private-key", metadata: settings(account, gateway) })
      yield* configure("private-one", "private-default")
      const first = yield* credentials.create({ integrationID, value: login("private-one", "private-default") })
      yield* credentials.create({ integrationID, value: login("private-two", "private-other"), activate: false })
      const before = yield* registry.list()
      expect(before).toHaveLength(2)
      yield* configure("private-two", "private-other")
      expect(yield* registry.list()).toEqual(before)
      yield* credentials.update(first.id, { value: login("private-one", "private-new") })
      const after = yield* registry.list()
      expect(after[0].id === before[0].id).toBe(name === "cloudflare-workers-ai")
      expect(after[1].id).toBe(before[1].id)
      yield* credentials.update(first.id, { value: login("private-three", "private-new") })
      const moved = yield* registry.list()
      expect(moved[0].id).not.toBe(after[0].id)
      expect(JSON.stringify(moved)).not.toContain("private-")
    }),
  )
}

for (const env of ["AI_GATEWAY_API_KEY", "VERCEL_OIDC_TOKEN"]) {
  transport.effect(`Vercel ${env} attaches Responses usage to the gateway instead of OpenAI`, () =>
    withEnv({ AI_GATEWAY_API_KEY: undefined, VERCEL_OIDC_TOKEN: undefined, [env]: "fixture-private" }, () =>
      Effect.gen(function* () {
        const integrations = yield* Integration.Service
        const providers = yield* Provider.Service
        const resolver = yield* ModelResolver.Service
        const monitor = yield* UsageMonitor.Service
        const providerID = Provider.ID.make("vercel")
        const integrationID = Integration.ID.make("vercel")
        const id = Model.ID.make("openai/gpt-5.1-codex-mini")
        yield* integrations.transform((editor) =>
          editor.method.update({
            integrationID,
            method: { type: "env", names: ["AI_GATEWAY_API_KEY", "VERCEL_OIDC_TOKEN"] },
          }),
        )
        yield* providers.transform((editor) => {
          editor.update(providerID, (p) => {
            p.package = "@opencode/ai/providers/vercel-ai-gateway"
          })
          editor.models.update(providerID, id, () => {})
        })
        const current = monitor.snapshot().pipe(Effect.map((s) => s!.activity[0]))
        const before = yield* current
        expect(before.connection.method).toBe("env")
        const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
        if (!resolved) throw new Error("Missing Vercel model")
        const frames = [
          { type: "response.created", response: { id: "resp_demo" } },
          {
            type: "response.completed",
            response: {
              id: "resp_demo",
              output: [],
              usage: { input_tokens: 7, output_tokens: 3, total_tokens: 10 },
              provider_metadata: {
                gateway: {
                  cost: "0.001",
                  generationId: "private-id",
                  routing: {
                    modelAttempts: [
                      { success: false, canonicalSlug: id, providerAttempts: [] },
                      {
                        success: true,
                        canonicalSlug: "openai/fallback",
                        providerAttempts: [
                          { success: false, credentialType: "byok", provider: "custom", error: "private-detail" },
                          { success: true, credentialType: "system", provider: "openai" },
                        ],
                      },
                    ],
                  },
                },
              },
            },
          },
        ]
          .map((item) => `event: ${item.type}\ndata: ${JSON.stringify(item)}\n\n`)
          .join("")
        const replies = [
          Response.json({ error: { message: "limit" } }, { status: 429, headers: { "retry-after": "3" } }),
          new Response(frames, { headers: { "content-type": "text/event-stream" } }),
        ]
        const http = HttpClient.make((request) => {
          expect(request.url).toBe("https://ai-gateway.vercel.sh/v1/responses")
          expect(request.headers.authorization).toBe("Bearer fixture-private")
          return Effect.succeed(HttpClientResponse.fromWeb(request, replies.shift()!))
        })
        const send = ai
          .stream({ model: resolved.model, prompt: "demo" })
          .pipe(
            UsageMonitor.observe(resolved),
            Stream.runDrain,
            Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
          )
        yield* Effect.flip(send)
        expect((yield* current).measurements.find((row) => row.error)).toMatchObject({
          error: "limited",
          retryAt: 3000,
        })
        yield* TestClock.adjust(3000)
        yield* send
        const after = yield* current
        expect(after.connection.id).toBe(before.connection.id)
        expect(after.requests).toHaveLength(2)
        expect((yield* monitor.recent()).map((row) => row.spend?.total)).toEqual([undefined, 10])
        const charge = (yield* monitor.recent())[1].spend
        expect(charge).toMatchObject({ routedModelID: "openai/fallback", upstream: "openai", byok: false })
        expect(charge?.usd).toBeUndefined()
        expect(JSON.stringify(charge)).not.toContain("private")
      }),
    ),
  )
}

const localRoutes = [
  ["ollama", "http://127.0.0.1:11434/v1"],
  ["lmstudio", "http://127.0.0.1:1234/v1"],
  ["llama.cpp", "http://127.0.0.1:8080/v1"],
  ["vllm", "http://127.0.0.1:8000/v1"],
  ["localai", "http://localhost:8080/v1"],
  ["local-qwen", "http://127.0.0.1:18359/v1"],
  ["local-ipv6", "http://[::1]:18359/v1"],
] as const

for (const [name, baseURL] of localRoutes) {
  transport.effect(`${name} keeps analytics without quota cards, even after 429 and endpoint changes`, () =>
    Effect.gen(function* () {
      const providers = yield* Provider.Service
      const resolver = yield* ModelResolver.Service
      const monitor = yield* UsageMonitor.Service
      const providerID = Provider.ID.make(name)
      const id = Model.ID.make("demo")
      const read = monitor.snapshot().pipe(Effect.map((s) => s!.activity))
      expect(yield* read).toEqual([])
      const configure = (url: string, key: string, activation: "enabled" | "auto") =>
        providers.transform((editor) => {
          editor.update(providerID, (p) => {
            p.activation = activation
            p.package = "@opencode/ai/providers/openai-compatible"
            p.settings = { baseURL: url, provider: name, apiKey: key }
          })
          editor.models.update(providerID, id, () => {})
        })
      yield* configure(baseURL, "", "enabled")
      expect(yield* read).toEqual([])
      const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
      if (!resolved) throw new Error("Missing local model")
      const event = {
        choices: [{ index: 0, delta: { content: "ok" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 7, completion_tokens: 3, total_tokens: 10 },
      }
      const replies = [
        new Response(null, { status: 429, headers: { "retry-after": "2" } }),
        new Response(`data: ${JSON.stringify(event)}\n\ndata: [DONE]\n\n`, {
          headers: { "content-type": "text/event-stream" },
        }),
      ]
      const http = HttpClient.make((request) => {
        expect(request.url).toBe(`${baseURL}/chat/completions`)
        expect(request.headers.authorization).toBeUndefined()
        return Effect.succeed(HttpClientResponse.fromWeb(request, replies.shift()!))
      })
      const send = ai
        .stream({ model: resolved.model, prompt: "demo" })
        .pipe(
          UsageMonitor.observe(resolved),
          Stream.runDrain,
          Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
        )
      yield* Effect.flip(send)
      expect(yield* read).toEqual([])
      yield* TestClock.adjust(2000)
      yield* send
      expect(yield* read).toEqual([])
      expect((yield* monitor.analysis({ group: "model", boundaries: [0, 3000] }))?.rows).toMatchObject([
        { key: id, attempts: 2, failures: 1, total: 10 },
      ])
      expect((yield* monitor.recent())[1]).toMatchObject({ firstToken: 2000, spend: { total: 10 } })
      replies.push(
        new Response(`data: ${JSON.stringify({ choices: event.choices })}\n\ndata: [DONE]\n\n`, {
          headers: { "content-type": "text/event-stream" },
        }),
      )
      yield* send
      const partial = (yield* monitor.recent())[2]
      expect(partial.outcome).toBe("completed")
      expect(partial.spend?.total).toBeUndefined()
      expect(partial.spend?.usd).toBeUndefined()
      yield* configure("http://localhost:9876/v1", "", "enabled")
      expect(yield* read).toEqual([])
      yield* configure(baseURL, "private", "auto")
      expect(yield* read).toEqual([])
      yield* configure("https://hosted.example.test/v1", "private", "enabled")
      expect(yield* read).toMatchObject([{ connection: { method: "config" }, requests: [] }])
    }),
  )
}

it.effect("Kilo isolates model organization overlays without exposing their identifiers", () =>
  Effect.gen(function* () {
    const registry = yield* UsageRegistry.Service
    const providers = yield* Provider.Service
    const id = Provider.ID.make("kilo")
    yield* providers.transform((editor) => {
      editor.update(id, (p) => {
        p.activation = "enabled"
        p.package = "@opencode/ai/providers/openai-compatible"
        p.settings = { baseURL: "https://api.kilo.ai/api/gateway", apiKey: "private-key" }
      })
      for (const model of ["personal", "work", "other"])
        editor.models.update(id, Model.ID.make(model), (m) => {
          if (model !== "personal") m.headers = { "X-KiloCode-OrganizationId": `private-${model}` }
        })
    })
    const rows = yield* registry.list()
    expect(new Set(rows.map((r) => r.id)).size).toBe(3)
    expect(
      rows
        .flatMap((r) => r.modelIDs ?? [])
        .map(String)
        .sort(),
    ).toEqual(["other", "work"])
    expect(JSON.stringify(rows)).not.toContain("private-")
  }),
)

const keyRoutes = [
  ["ollama-cloud", "openai-compatible", "https://ollama.com/v1", "gpt-oss:20b"],
  ["kilo", "openai-compatible", "https://api.kilo.ai/api/gateway", "ricursiveai/ripple-65b-preview"],
  ["nano-gpt", "openai-compatible", "https://nano-gpt.com/api/v1", "fastgpt"],
  ["xiaomi", "openai-compatible", "https://api.xiaomimimo.com/v1", "mimo-v2.6-flash"],
  ...["cn", "sgp", "ams"].map(
    (region) =>
      [
        `xiaomi-token-plan-${region}`,
        "openai-compatible",
        `https://token-plan-${region}.xiaomimimo.com/v1`,
        "mimo-v2.6-flash",
      ] as const,
  ),
  ["custom-chat", "openai-compatible", "https://chat.invalid/v1", "gpt-demo"],
  ["custom-messages", "anthropic-compatible", "https://messages.invalid/v1", "claude-demo"],
  ["gateway", "openai-compatible", "https://gateway.invalid/v1", "openai/gpt-demo"],
  ["late-plugin", "openai-compatible", "https://plugin.invalid/v1", "vendor/model"],
  ...localRoutes.map(([name, url]) => [name, "openai-compatible", url, "demo"] as const),
  // A custom provider ID alone must not grant access to a vendor's administrative API.
  ["cursor", "openai-compatible", "https://gateway.invalid/v1", "demo"],
  ["chutes", "openai-compatible", "https://llm.chutes.ai/v1", "deepseek-ai/DeepSeek-V3.2-TEE"],
  ["synthetic", "openai-compatible", "https://api.synthetic.new/openai/v1", "hf:deepseek-ai/DeepSeek-V4.1-Flash-1017"],
  [
    "cloudflare-workers-ai",
    "cloudflare-workers-ai",
    "https://api.cloudflare.com/client/v4/accounts/demo/ai/v1",
    "@cf/deepseek-ai/deepseek-v4.1-flash-1017",
  ],
  [
    "cloudflare-ai-gateway",
    "cloudflare-ai-gateway",
    "https://api.cloudflare.com/client/v4/accounts/demo/ai/v1",
    "deepseek-ai/deepseek-v4.1-flash-1017",
  ],
  ["azure", "azure/responses", "https://demo.openai.azure.com/openai", "demo-deployment"],
  ["groq", "groq", "https://api.groq.com/openai/v1", "llama-3.3-70b-versatile"],
  ["mistral", "mistral", "https://api.mistral.ai/v1", "ministral-14b-latest"],
  ["cerebras", "cerebras", "https://api.cerebras.ai/v1", "qwen-3.8-27b"],
  ["togetherai", "togetherai", "https://api.together.xyz/v1", "deepseek-ai/DeepSeek-V4.1-Flash"],
  ["fireworks-ai", "fireworks", "https://api.fireworks.ai/inference/v1", "accounts/fireworks/routers/kimi-fast-latest"],
  ["xai", "xai", "https://api.x.ai/v1", "grok-4.20-0309-non-reasoning"],
] as const

for (const [name, pkg, baseURL, model] of keyRoutes) {
  transport.effect(`${name} discovers saved keys before use and isolates replacement and removal`, () =>
    Effect.gen(function* () {
      const integrations = yield* Integration.Service
      const providers = yield* Provider.Service
      const credentials = yield* Credential.Service
      const monitor = yield* UsageMonitor.Service
      const providerID = Provider.ID.make(name)
      const integrationID = Integration.ID.make(name)
      yield* integrations.transform((editor) =>
        editor.method.update({ integrationID, method: { type: "key", label: "API key" } }),
      )
      yield* providers.transform((editor) => {
        editor.update(providerID, (item) => {
          item.package = `@opencode/ai/providers/${pkg}`
          item.settings = { baseURL }
        })
        editor.models.update(providerID, Model.ID.make(model), () => {})
      })
      const key = (key: string) => Credential.Key.make({ type: "key", key })
      const first = yield* credentials.create({ integrationID, value: key("private-first") })
      const second = yield* credentials.create({ integrationID, value: key("private-second"), activate: false })
      const read = monitor.snapshot().pipe(Effect.map((s) => s!.activity.map((r) => r.connection)))
      const before = yield* read
      if (localRoutes.some(([local]) => local === name)) {
        expect(before).toEqual([])
        const resolver = yield* ModelResolver.Service
        const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id: Model.ID.make(model) }))
        if (!resolved) throw new Error("Missing protected local model")
        const http = HttpClient.make((request) => {
          expect(request.headers.authorization).toBe("Bearer private-first")
          return Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 403 })))
        })
        yield* ai
          .stream({ model: resolved.model, prompt: "demo" })
          .pipe(
            UsageMonitor.observe(resolved),
            Stream.runDrain,
            Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
            Effect.flip,
          )
        expect(yield* read).toEqual([])
        expect(yield* monitor.recent()).toMatchObject([{ status: 403, outcome: "failed" }])
        yield* credentials.update(first.id, { value: key("private-new") })
        yield* integrations.connection.remove(second.id)
        expect(yield* read).toEqual([])
        return
      }
      expect(before).toHaveLength(2)
      expect(before[0].id).not.toBe(before[1].id)
      expect(JSON.stringify(before)).not.toContain("private-")
      yield* credentials.update(first.id, { value: key("private-new") })
      const after = yield* read
      expect(after[0].id).not.toBe(before[0].id)
      expect(after[1].id).toBe(before[1].id)
      yield* integrations.connection.remove(second.id)
      expect((yield* read).map((r) => r.id)).toEqual([after[0].id])
    }),
  )
}

const chatRoutes = [
  ...keyRoutes,
  ["astra-chat", "openai/chat", "https://api.openai.com/v1", "gpt-6.3-astra"],
  ["astra-responses", "openai/responses", "https://api.openai.com/v1", "gpt-6.3-astra"],
  ["custom-bearer", "anthropic-compatible", "https://messages.invalid/v1", "claude-demo"],
  ["alibaba", "alibaba/chat", "https://dashscope-intl.aliyuncs.com/compatible-mode/v1", "qwen-plus"],
  ["alibaba-cn", "alibaba/chat", "https://dashscope.aliyuncs.com/compatible-mode/v1", "qwen-plus"],
  ["alibaba-coding-plan", "alibaba/chat", "https://coding-intl.dashscope.aliyuncs.com/v1", "glm-5"],
  ["alibaba-coding-plan-cn", "alibaba/chat", "https://coding.dashscope.aliyuncs.com/v1", "glm-5"],
  ["alibaba-token-plan", "alibaba/chat", "https://token-plan.maas.qwencloudapi.com/compatible-mode/v1", "qwen-plus"],
  ["alibaba-token-plan-cn", "alibaba/chat", "https://token-plan.maas.qianwenaiapi.com/compatible-mode/v1", "qwen-plus"],
  ["moonshotai", "moonshot/chat", "https://api.moonshot.ai/v1", "kimi-k3.1-pro"],
  ["moonshotai-cn", "moonshot/chat", "https://api.moonshot.cn/v1", "kimi-k3.1-pro"],
  ["kimi-code-plan-global", "moonshot/chat", "https://api.kimi.ai/coding/v1", "k3.1-pro-highspeed"],
  ["kimi-code-plan-cn", "moonshot/chat", "https://api.kimi.com/coding/v1", "k3.1-pro-highspeed"],
  ["zai", "zai/chat", "https://api.z.ai/api/paas/v4"],
  ["zhipuai", "zai/chat", "https://open.bigmodel.cn/api/paas/v4"],
  ["zai-coding-plan", "zai-coding-plan/chat", "https://api.z.ai/api/coding/paas/v4"],
  ["zhipuai-coding-plan", "zai-coding-plan/chat", "https://open.bigmodel.cn/api/coding/paas/v4"],
  ["minimax", "minimax/messages", "https://api.minimax.io/anthropic/v1", "MiniMax-M3"],
  ["minimax-cn", "minimax/messages", "https://api.minimax.cn/anthropic/v1", "MiniMax-M3"],
  ["minimax-coding-plan", "minimax/messages", "https://api.minimax.io/anthropic/v1", "MiniMax-M3"],
  ["minimax-cn-coding-plan", "minimax/messages", "https://api.minimax.cn/anthropic/v1", "MiniMax-M3"],
] as const

for (const [name, pkg, baseURL, model = "glm-5"] of chatRoutes) {
  if (pkg === "alibaba/chat") {
    it.effect(`${name} separates workspaces and keys but groups its own media endpoint`, () =>
      Effect.gen(function* () {
        const registry = yield* UsageRegistry.Service
        const providers = yield* Provider.Service
        const providerID = Provider.ID.make(name)
        const settings = { apiKey: "private-key", baseURL, workspaceID: "private-one" }
        yield* providers.transform((editor) => {
          editor.update(providerID, (p) => {
            p.activation = "enabled"
            p.package = `@opencode/ai/providers/${pkg}`
            p.settings = settings
          })
          for (const [id, overlay] of [
            ["text", {}],
            ["media", { baseURL: baseURL.replace("/compatible-mode/v1", "/api/v1") }],
            ["other", { workspaceID: "private-two" }],
            ["new-key", { apiKey: "private-second" }],
            ["proxy", { baseURL: "https://proxy.invalid/v1" }],
          ] as const) {
            editor.models.update(providerID, Model.ID.make(id), (m) => {
              m.settings = { ...settings, ...overlay }
            })
          }
        })
        const rows = yield* registry.list()
        expect(new Set(rows.map((row) => row.id)).size).toBe(4)
        expect(
          rows
            .flatMap((row) => row.modelIDs ?? [])
            .map(String)
            .sort(),
        ).toEqual(["new-key", "other", "proxy"])
        expect(JSON.stringify(rows)).not.toContain("private-")
      }),
    )
  }
  transport.effect(`${name} attributes a throttled request and subsequent streamed usage to the configured key`, () =>
    Effect.gen(function* () {
      const providers = yield* Provider.Service
      const resolver = yield* ModelResolver.Service
      const monitor = yield* UsageMonitor.Service
      const providerID = Provider.ID.make(name)
      const id = Model.ID.make(model)
      const team = name.startsWith("xiaomi-token-plan-")
      yield* providers.transform((editor) => {
        editor.update(providerID, (item) => {
          item.activation = "enabled"
          item.package = `@opencode/ai/providers/${pkg}`
          item.settings =
            name === "custom-bearer"
              ? { authToken: "fixture-private", baseURL }
              : { apiKey: team ? "ttp-fixture-private" : "fixture-private", baseURL }
          if (name === "zhipuai") item.settings.baseURL = `${baseURL}/`
        })
        editor.models.update(providerID, id, () => {})
      })
      const [before] = (yield* monitor.snapshot())!.activity
      const local = localRoutes.some(([local]) => local === name)
      if (local) expect(before).toBeUndefined()
      else expect(before.connection).toMatchObject({ providerID, method: "config" })
      const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
      if (!resolved) throw new Error("Missing model")
      const astra = name.startsWith("astra-")
      const details = {
        cached_tokens: 2,
        cache_write_tokens: 1,
        cache_write_tokens_details: { ttl_12h_tokens: 1, ttl_30m_tokens: 0 },
      }
      const event = {
        choices: [{ index: 0, delta: { content: "ok" }, finish_reason: "stop" }],
        usage: {
          prompt_tokens: 7,
          completion_tokens: 3,
          total_tokens: 10,
          ...(astra ? { prompt_tokens_details: details, completion_tokens_details: { reasoning_tokens: 2 } } : {}),
        },
      }
      const messages = pkg.endsWith("/messages") || pkg === "anthropic-compatible"
      const responses = name === "xai" || pkg.endsWith("/responses")
      const stream = responses
        ? [
            { type: "response.created", response: { id: "resp_demo" } },
            {
              type: "response.completed",
              response: {
                id: "resp_demo",
                output: [],
                usage: {
                  input_tokens: 7,
                  output_tokens: 3,
                  total_tokens: 10,
                  ...(astra ? { input_tokens_details: details, output_tokens_details: { reasoning_tokens: 2 } } : {}),
                },
              },
            },
          ]
            .map((item) => `event: ${item.type}\ndata: ${JSON.stringify(item)}\n\n`)
            .join("")
        : messages
          ? [
              { type: "message_start", message: { usage: { input_tokens: 7, output_tokens: 0 } } },
              { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
              { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "ok" } },
              { type: "content_block_stop", index: 0 },
              { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 3 } },
              { type: "message_stop" },
            ]
              .map((item) => `event: ${item.type}\ndata: ${JSON.stringify(item)}\n\n`)
              .join("")
          : `data: ${JSON.stringify(event)}\n\ndata: [DONE]\n\n`
      const limits: Record<string, string> =
        name === "groq"
          ? {
              "x-ratelimit-limit-requests": "14400",
              "x-ratelimit-remaining-requests": "14370",
              "x-ratelimit-reset-requests": "2m59.56s",
              "x-ratelimit-limit-tokens": "18000",
              "x-ratelimit-remaining-tokens": "17997",
              "x-ratelimit-reset-tokens": "7.66s",
            }
          : name === "mistral"
            ? { "x-ratelimit-limit-req-minute": "100", "x-ratelimit-remaining-req-minute": "88" }
            : {}
      const compatible = name.startsWith("custom-") || name === "gateway" || name === "late-plugin"
      if (compatible) {
        limits[messages ? "anthropic-ratelimit-requests-remaining" : "x-ratelimit-remaining-requests"] = "0"
        limits["x-chutes-quota-total"] = "75"
      }
      if (name === "fireworks-ai") {
        limits["x-ratelimit-limit-tokens-prompt"] = "90000"
        limits["x-ratelimit-limit-tokens-uncached-prompt"] = "30000"
        limits["x-ratelimit-limit-tokens-cache-adjusted-prompt"] = "40000"
        limits["x-ratelimit-limit-tokens-generated"] = "10000"
      }
      if (name === "chutes")
        Object.assign(limits, {
          "x-chutes-quota-total": "100",
          "x-chutes-quota-remaining": "7",
          "x-chutes-quota-used": "92",
        })
      if (name.startsWith("cloudflare-"))
        Object.assign(limits, {
          "ratelimit-policy": '"burst";q=100;w=60, "default";q=200;w=60',
          ratelimit: '"default";r=50;t=30, "burst";r=22;t=5',
        })
      if (name === "azure")
        Object.assign(limits, {
          "x-ratelimit-limit-requests": "60",
          "x-ratelimit-limit-tokens": "150000",
          "x-ratelimit-remaining-requests": "59",
          "x-ratelimit-remaining-tokens": "149984",
          "x-ratelimit-reset-requests": "10",
          "x-ratelimit-reset-tokens": "300",
        })
      const replies = [
        Response.json(
          { error: { message: "limit" } },
          { status: 429, headers: name === "azure" ? { "retry-after-ms": "2000" } : { "retry-after": "2" } },
        ),
        new Response(stream, {
          headers: { "content-type": "text/event-stream", ...limits },
        }),
      ]
      const urls: string[] = []
      const http = HttpClient.make((request) => {
        urls.push(request.url)
        if (team) expect(request.headers.authorization).toBe("Bearer ttp-fixture-private")
        if (name === "custom-messages") {
          expect(request.headers["x-api-key"]).toBe("fixture-private")
          expect(request.headers.authorization).toBeUndefined()
        }
        if (["custom-bearer", "custom-chat", "gateway", "late-plugin"].includes(name))
          expect(request.headers.authorization).toBe("Bearer fixture-private")
        return Effect.succeed(HttpClientResponse.fromWeb(request, replies.shift()!))
      })
      const send = ai
        .stream({ model: resolved.model, prompt: "demo" })
        .pipe(
          UsageMonitor.observe(resolved),
          Stream.runDrain,
          Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
        )
      yield* Effect.flip(send)
      const current = monitor.snapshot().pipe(Effect.map((snapshot) => snapshot!.activity[0]))
      if (local) expect(yield* current).toBeUndefined()
      else expect((yield* current).measurements.find((r) => r.error)).toMatchObject({ error: "limited", retryAt: 2000 })
      yield* TestClock.adjust(2000)
      yield* send
      expect(urls).toEqual(
        Array(2).fill(
          `${baseURL}/${name === "azure" ? "v1/responses?api-version=v1" : responses ? "responses" : messages ? "messages" : "chat/completions"}`,
        ),
      )
      const after = yield* current
      if (local) {
        expect(after).toBeUndefined()
        expect((yield* monitor.recent()).map((row) => row.spend?.total)).toEqual([undefined, 10])
        return
      }
      expect(after.connection.id).toBe(before.connection.id)
      expect(after.requests).toHaveLength(2)
      expect(after.measurements.some((r) => r.error || r.resource === "balance")).toBe(false)
      expect((yield* monitor.recent()).map((row) => row.spend?.total)).toEqual([undefined, 10])
      if (team) expect(after.remoteSource).toBeUndefined()
      if (team || name.startsWith("kimi-code-plan-"))
        expect((yield* monitor.recent())[1].spend?.pricing).toBe("subscription")
      expect(JSON.stringify(after)).not.toContain("fixture-private")
      if (astra) {
        const spend = (yield* monitor.recent())[1].spend
        expect(spend).toMatchObject({ input: 7, output: 3, total: 10, read: 2, write: 1, fresh: 4, reasoning: 2 })
        expect(spend?.usd).toBeUndefined()
      }
      if (compatible) {
        const headers = after.measurements.filter((row) => row.source === "header")
        expect(headers).toMatchObject([
          { scope: { type: "model", modelID: id }, remaining: 0, resource: "requests", window: { type: "unknown" } },
        ])
        expect(headers[0].limit).toBeUndefined()
        expect(headers[0].resetsAt).toBeUndefined()
      }
      if (name === "chutes")
        expect(after.measurements.filter((r) => r.source === "header")).toMatchObject([
          { resource: "quota", remaining: 7, roundedRemaining: true, used: 92, limit: 100 },
        ])
      if (name.startsWith("cloudflare-")) {
        const rows = after.measurements.filter((r) => r.source === "header")
        expect(rows).toMatchObject([
          { resource: "requests", limit: 100, remaining: 22, resetsAt: 7000, window: { durationMs: 60000 } },
          { resource: "requests", limit: 200, remaining: 50, resetsAt: 32000, window: { durationMs: 60000 } },
        ])
        expect(rows[0].scope.id).not.toBe(rows[1].scope.id)
      }
      if (name === "azure") {
        const rows = after.measurements.filter((r) => r.source === "header")
        expect(rows).toMatchObject([
          { resource: "requests", limit: 60, remaining: 59, window: { durationMs: 60000 } },
          { resource: "tokens", limit: 150000, remaining: 149984, window: { durationMs: 60000 } },
        ])
        expect(rows.every((row) => row.scope.modelID === id && row.resetsAt === undefined)).toBe(true)
      }
      if (name === "xai") {
        replies.push(
          Response.json(
            { code: "slow_down", error: "Ramp limit exceeded" },
            {
              status: 429,
              headers: { "retry-after": "7" },
            },
          ),
        )
        yield* Effect.flip(send)
        const issue = (yield* current).measurements.find((row) => row.error)
        expect(issue).toMatchObject({ error: "limited", retryAt: 9000, window: { type: "unknown" } })
        expect(issue?.remaining).toBeUndefined()
        expect(issue?.resetsAt).toBeUndefined()
      }
      if (name === "fireworks-ai") {
        const rows = after.measurements.filter((r) => r.source === "header")
        expect(rows).toMatchObject([
          { resource: "input", limit: 90000 },
          { resource: "input", meter: "uncachedInput", limit: 30000 },
          { resource: "input", meter: "adjustedInput", limit: 40000 },
          { resource: "output", limit: 10000 },
        ])
        for (const row of rows) {
          expect(row.window).toEqual({ type: "period", durationMs: 60000 })
          expect(row.remaining).toBeUndefined()
          expect(row.resetsAt).toBeUndefined()
        }
      }
      if (name === "cerebras") {
        for (const [message, meter] of [
          ["Tokens per minute limit exceeded - too many tokens processed.", undefined],
          ["Uncached TPM exceeded", "uncachedInput"],
          ["Total tokens per minute limit exceeded", "totalTokens"],
        ] as const) {
          replies.push(
            Response.json(
              { code: "token_quota_exceeded", message, type: "too_many_tokens_error", param: "quota" },
              { status: 429, headers: { "retry-after": "3" } },
            ),
          )
          yield* Effect.flip(send)
          const issue = (yield* current).measurements.find((r) => r.error)
          expect(issue?.meter).toBe(meter)
          expect(issue).toMatchObject({
            error: "limited",
            retryAt: 5000,
            window: { type: "period", durationMs: 60000 },
          })
        }
      }
      if (name === "groq") {
        expect(after.measurements.filter((r) => r.source === "header")).toMatchObject([
          { resource: "requests", limit: 14400, remaining: 14370, resetsAt: 181560, window: { durationMs: 86400000 } },
          { resource: "tokens", limit: 18000, remaining: 17997, resetsAt: 9660, window: { durationMs: 60000 } },
        ])
      }
      if (name === "mistral") {
        expect(after.measurements.filter((r) => r.source === "header")).toMatchObject([
          { resource: "requests", limit: 100, remaining: 88, window: { durationMs: 60000 } },
        ])
      }
      if (pkg === "alibaba/chat" || name === "custom-bearer" || keyRoutes.some((route) => route[0] === name)) {
        for (const [status, error] of [
          [401, "auth"],
          [403, "permission"],
          [503, "overloaded"],
        ] as const) {
          replies.push(Response.json({ error: { message: "temporary failure" } }, { status }))
          yield* Effect.flip(send)
          expect((yield* current).measurements.find((r) => r.error)?.error).toBe(error)
        }
        if (name.startsWith("cloudflare-")) {
          expect((yield* current).measurements.filter((r) => r.scope.type === "group")).toMatchObject([
            { state: "stale", remaining: 22 },
            { state: "stale", remaining: 50 },
          ])
        }
        replies.push(new Response(stream, { headers: { "content-type": "text/event-stream", ...limits } }))
        yield* send
        expect((yield* current).measurements.some((r) => r.error)).toBe(false)
        if (name.startsWith("cloudflare-"))
          expect((yield* current).measurements.filter((r) => r.scope.type === "group").map((r) => r.state)).toEqual([
            "known",
            "known",
          ])
      }
      if (pkg === "alibaba/chat") {
        const code = name.includes("token-plan") ? "insufficient_quota" : "Throttling.AllocationQuota"
        const message = name.includes("coding-plan") ? "week allocated quota exceeded" : "quota exceeded"
        replies.push(Response.json({ error: { code, message } }, { status: 429 }))
        yield* Effect.flip(send)
        const issue = (yield* current).measurements.find((row) => row.error)
        expect(issue?.error).toBe("limited")
        expect(issue?.meter).toBe(name.includes("coding-plan") ? "weekly" : undefined)
        expect(issue?.resetsAt).toBeUndefined()
        if (name.includes("coding-plan")) {
          for (const unit of ["hour", "month", "concurrency", "usage"]) {
            replies.push(Response.json({ error: { message: `${unit} allocated quota exceeded` } }, { status: 429 }))
            yield* Effect.flip(send)
            const row = (yield* current).measurements.find((r) => r.error)
            expect(row?.error).toBe("limited")
            expect(row?.meter).toBe(unit === "month" ? "monthly" : undefined)
            expect(row?.window).toEqual(
              unit === "hour" ? { type: "rolling", durationMs: 18000000 } : { type: "unknown" },
            )
          }
        }
        if (!name.includes("plan")) {
          replies.push(
            Response.json({ error: { message: "exhausted", code: "AllocationQuota.FreeTierOnly" } }, { status: 403 }),
          )
          yield* Effect.flip(send)
          expect((yield* current).measurements.find((r) => r.error)).toMatchObject({
            error: "limited",
            meter: "freeModels",
          })
        }
      }
      if (pkg.startsWith("zai")) {
        for (const [code, error] of [
          ["1113", "payment"],
          ["1305", "overloaded"],
          ["1311", "permission"],
          ["1309", "permission"],
          ["1302", "limited"],
        ] as const) {
          replies.push(Response.json({ error: { code, message: "provider error" } }, { status: 429 }))
          yield* Effect.flip(send)
          expect((yield* current).measurements.find((r) => r.error)?.error).toBe(error)
        }
      }
    }),
  )
}

for (const mode of ["ADC", "Express", "accessToken"]) {
  transport.effect(`Vertex ${mode} tracks capacity errors, retry and recovery without inventing a balance`, () =>
    Effect.gen(function* () {
      const providers = yield* Provider.Service
      const monitor = yield* UsageMonitor.Service
      const registry = yield* UsageRegistry.Service
      const id = Model.ID.make("gemini-4-carbon")
      const settings = {
        project: "fixture-project",
        location: "us",
        ...(mode === "Express" ? { apiKey: "fixture-key" } : {}),
        ...(mode === "accessToken" ? { accessToken: "fixture-token" } : {}),
      }
      yield* providers.transform((editor) => {
        editor.update(Provider.ID.googleVertex, (provider) => {
          provider.activation = "enabled"
          provider.package = "@opencode/ai/providers/google-vertex/gemini"
          provider.settings = settings
        })
        editor.models.update(Provider.ID.googleVertex, id, () => {})
      })
      const [entry] = yield* registry.entries()
      expect(entry.connection.method).toBe(mode === "ADC" ? "external" : "config")
      const bind = monitor.bind(entry.route, id, [])!
      const request = HttpClientRequest.post("https://aiplatform.googleapis.com/v1beta1")
      const readings = monitor
        .snapshot()
        .pipe(Effect.map((s) => s!.activity[0].measurements.filter((row) => row.resource === "access")))
      for (const [status, error] of [
        [401, "auth"],
        [408, "timeout"],
        [403, "permission"],
        [503, "overloaded"],
        [429, "limited"],
        [200, undefined],
      ] as const) {
        const observer = bind({ operation: "chat" }, UsageLedger.step())
        const response = new Response(null, { status, headers: status === 429 ? { "retry-after": "5" } : {} })
        yield* observer
          .http(request, (req) => Effect.succeed(HttpClientResponse.fromWeb(req, response)))
          .pipe(Effect.onExit(observer.ledger.close))
        if (error) expect(yield* readings).toMatchObject([{ error, scope: { modelID: id } }])
        else expect(yield* readings).toEqual([])
        if (status === 429) {
          const [limit] = yield* readings
          expect(limit.retryAt).toBe(5000)
          expect(limit.freshUntil).toBe(5000)
          expect(limit.remaining).toBeUndefined()
          yield* TestClock.adjust(5000)
        }
      }
      const snapshot = yield* monitor.snapshot()
      expect(snapshot?.activity[0].requests).toHaveLength(6)
      expect(snapshot?.activity[0].measurements.some((item) => item.resource === "balance")).toBe(false)
      expect(JSON.stringify(snapshot)).not.toContain("fixture-")
    }),
  )
}

transport.effect("saved Argon references resolve to Carbon only on the Gemini Developer API", () =>
  Effect.gen(function* () {
    const providers = yield* Provider.Service
    const resolver = yield* ModelResolver.Service
    const models = yield* Model.Service
    const id = Model.ID.make("gemini-4-argon")
    const carbon = Model.ID.make("gemini-4-carbon")
    const providerID = Provider.ID.google
    const plan = Provider.ID.make("google-ai-plan")
    yield* providers.transform((editor) => {
      for (const provider of [providerID, plan]) {
        editor.update(provider, (item) => {
          item.activation = "enabled"
          item.package = "@opencode/ai/providers/google/interactions"
          item.settings = { baseURL: "https://generativelanguage.googleapis.com/v1beta", apiKey: "fixture" }
        })
        editor.models.update(provider, carbon, () => {})
      }
    })
    expect(yield* models.get(plan, id)).toBeUndefined()
    const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
    if (!resolved) throw new Error("Missing Carbon route")
    expect(String(resolved.model.id)).toBe(carbon)
    const monitor = yield* UsageMonitor.Service
    let limited = true
    const http = HttpClient.make((request) => {
      if (limited)
        return Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            Response.json(
              { error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "Too many requests" } },
              { status: 429, headers: { "retry-after": "7" } },
            ),
          ),
        )
      const usage = { total_input_tokens: 100, total_cached_tokens: 25, total_output_tokens: 3, total_tokens: 103 }
      const event = { event_type: "interaction.completed", interaction: { status: "completed", model: carbon, usage } }
      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          new Response(`data: ${JSON.stringify(event)}\n\n`, {
            headers: { "content-type": "text/event-stream" },
          }),
        ),
      )
    })
    const send = ai
      .stream({ model: resolved.model, prompt: "demo" })
      .pipe(
        UsageMonitor.observe(resolved),
        Stream.runDrain,
        Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
      )
    expect(yield* Effect.flip(send)).toBeDefined()
    const problem = monitor
      .snapshot()
      .pipe(
        Effect.map((snapshot) =>
          snapshot?.activity.flatMap((row) => row.measurements).find((m) => m.error === "limited"),
        ),
      )
    expect(yield* problem).toMatchObject({ retryAt: 7000 })
    limited = false
    yield* TestClock.adjust(7000)
    yield* send
    expect(yield* problem).toBeUndefined()
    const attempts = yield* monitor.recent()
    expect(attempts).toHaveLength(2)
    const success = attempts.find((row) => row.outcome === "completed")
    expect(success).toMatchObject({ modelID: id, spend: { routedModelID: carbon, read: 25, fresh: 75, total: 103 } })
    expect(success?.spend?.write).toBeUndefined()
    expect((yield* models.get(providerID, id))?.id).toBe(id)
    expect((yield* models.all()).some((item) => item.id === id)).toBe(false)
    yield* providers.transform((editor) => {
      editor.update(providerID, (item) => {
        item.settings = { baseURL: "https://proxy.invalid" }
      })
    })
    expect(yield* models.get(providerID, id)).toBeUndefined()
  }),
)

transport.effect("changing the dedicated Copilot environment token isolates manual limits", () =>
  withEnv({ COPILOT_GITHUB_TOKEN: "private-first" }, () =>
    Effect.gen(function* () {
      const integrations = yield* Integration.Service
      const providers = yield* Provider.Service
      const monitor = yield* UsageMonitor.Service
      const integrationID = Integration.ID.make("github-copilot")
      yield* integrations.transform((editor) =>
        editor.method.update({ integrationID, method: { type: "env", names: ["COPILOT_GITHUB_TOKEN"] } }),
      )
      yield* providers.transform((editor) => {
        editor.update(Provider.ID.githubCopilot, (provider) => {
          provider.package = "@opencode/ai/providers/openai/responses"
          provider.settings = { baseURL: "https://api.githubcopilot.com" }
        })
        editor.models.update(Provider.ID.githubCopilot, Model.ID.make("gpt-6-astra"), () => {})
      })
      const row = monitor.snapshot().pipe(Effect.map((snapshot) => snapshot!.activity[0]))
      const before = yield* row
      expect(before.connection.method).toBe("env")
      expect(yield* monitor.manualLimit({ connectionID: before.connection.id, rpm: 5 })).toBe(true)
      const changed = yield* withEnv({ COPILOT_GITHUB_TOKEN: "private-second" }, () => row)
      expect(changed.connection.id).not.toBe(before.connection.id)
      expect(changed.measurements.some((reading) => reading.source === "manual")).toBe(false)
      expect((yield* row).measurements.find((reading) => reading.source === "manual")?.limit).toBe(5)
      expect(JSON.stringify([changed, before])).not.toContain("private")
    }),
  ),
)

it.effect("Anthropic workspace casing is immaterial but changing the token or auth scheme isolates usage", () =>
  Effect.gen(function* () {
    const providers = yield* Provider.Service
    const registry = yield* UsageRegistry.Service
    const providerID = Provider.ID.make("anthropic")
    yield* providers.transform((editor) => {
      editor.update(providerID, (provider) => {
        provider.activation = "enabled"
        provider.package = "@opencode/ai/providers/anthropic"
      })
      for (const [model, field, value, workspace] of [
        ["a", "authToken", "private-1", "private-work"],
        ["b", "authToken", "private-1", "private-work"],
        ["c", "authToken", "private-2", "private-work"],
        ["d", "apiKey", "private-1", "private-work"],
        ["e", "authToken", "private-1", "private-other"],
      ] as const) {
        editor.models.update(providerID, Model.ID.make(model), (item) => {
          item.settings = { [field]: value }
          item.headers = { [model === "b" ? "Anthropic-Workspace-Id" : "anthropic-workspace-id"]: workspace }
        })
      }
    })
    const rows = (yield* registry.list()).filter((row) => row.modelIDs?.length)
    expect(new Set(rows.map((row) => row.id)).size).toBe(4)
    expect(rows.find((row) => row.modelIDs?.length === 2)?.modelIDs?.toSorted()).toEqual([
      Model.ID.make("a"),
      Model.ID.make("b"),
    ])
    expect(JSON.stringify(rows)).not.toContain("private-")
  }),
)

transport.effect("Anthropic Bearer streams keep cache writes and limits in the selected workspace", () =>
  Effect.gen(function* () {
    const providers = yield* Provider.Service
    const resolver = yield* ModelResolver.Service
    const monitor = yield* UsageMonitor.Service
    const providerID = Provider.ID.make("anthropic")
    const id = Model.ID.make("claude-sonnet-4-6")
    yield* providers.transform((editor) => {
      editor.update(providerID, (provider) => {
        provider.activation = "enabled"
        provider.package = "@opencode/ai/providers/anthropic"
        provider.settings = { authToken: "private-token" }
        provider.headers = { "anthropic-workspace-id": "private-one" }
      })
      editor.models.update(providerID, Model.ID.make("default"), () => {})
      editor.models.update(providerID, id, (model) => {
        model.headers = { "anthropic-workspace-id": "private-two" }
      })
    })
    const before = (yield* monitor.snapshot())!.activity
    expect(before).toHaveLength(2)
    const selected = before.find((row) => row.connection.modelIDs?.includes(id))!.connection.id
    const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
    if (!resolved) throw new Error("Missing Anthropic model")
    const usage = { input_tokens: 10, cache_creation_input_tokens: 12, cache_read_input_tokens: 20, output_tokens: 0 }
    const stream = [
      { type: "message_start", message: { usage } },
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "ok" } },
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 2 } },
      { type: "message_stop" },
    ]
      .map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
      .join("")
    const http = HttpClient.make((request) =>
      Effect.sync(() => {
        expect(request.headers.authorization).toBe("Bearer private-token")
        expect(request.headers["x-api-key"]).toBeUndefined()
        expect(request.headers["anthropic-workspace-id"]).toBe("private-two")
        return HttpClientResponse.fromWeb(
          request,
          new Response(stream, {
            headers: {
              "content-type": "text/event-stream",
              "anthropic-ratelimit-output-tokens-remaining": "3000",
              "anthropic-ratelimit-output-tokens-reset": "1970-01-01T00:00:40Z",
            },
          }),
        )
      }),
    )
    const send = (client: HttpClient.HttpClient) =>
      ai
        .stream({ model: resolved.model, prompt: "demo" })
        .pipe(
          UsageMonitor.observe(resolved),
          Stream.runDrain,
          Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, client))),
        )
    yield* send(http)
    const after = (yield* monitor.snapshot())!
    const observed = after.activity.filter((row) => row.requests.length)
    expect(observed.map((row) => row.connection.id)).toEqual([selected])
    expect(observed[0].measurements.find((row) => row.resource === "output")).toMatchObject({
      remaining: 3000,
      resetsAt: 40000,
    })
    expect(JSON.stringify(after)).not.toContain("private-")
    expect(yield* monitor.recent()).toMatchObject([
      { connectionID: selected, spend: { input: 42, output: 2, read: 20, write: 12, total: 44 } },
    ])
    yield* TestClock.adjust("1 second")
    const denied = HttpClient.make((request) =>
      Effect.succeed(HttpClientResponse.fromWeb(request, new Response("expired", { status: 401 }))),
    )
    expect((yield* Effect.flip(send(denied))).status).toBe(401)
    const current = Effect.gen(function* () {
      const rows = (yield* monitor.snapshot())!.activity
      expect(rows.find((row) => row.connection.id !== selected)?.requests).toEqual([])
      return rows.find((row) => row.connection.id === selected)!.measurements
    })
    const failed = yield* current
    expect(failed.find((item) => item.resource === "access")).toMatchObject({ state: "denied", error: "auth" })
    expect(failed.find((item) => item.resource === "output")).toMatchObject({ state: "stale", successfulAt: 0 })
    yield* TestClock.adjust("1 second")
    yield* send(http)
    const recovered = yield* current
    expect(recovered.some((item) => item.error)).toBe(false)
    expect(recovered.find((item) => item.resource === "output")).toMatchObject({ state: "known", successfulAt: 2000 })
  }),
)

transport.effect("Anthropic spend cap and priority headers belong to the key sent before account rotation", () =>
  Effect.gen(function* () {
    const integrations = yield* Integration.Service
    const credentials = yield* Credential.Service
    const providers = yield* Provider.Service
    const resolver = yield* ModelResolver.Service
    const monitor = yield* UsageMonitor.Service
    const integrationID = Integration.ID.make("anthropic")
    const providerID = Provider.ID.make("anthropic")
    const id = Model.ID.make("claude-opus-4-5")
    yield* integrations.transform((editor) =>
      editor.method.update({ integrationID, method: { type: "key", label: "API key" } }),
    )
    yield* providers.transform((editor) => {
      editor.update(providerID, (provider) => {
        provider.package = "@opencode/ai/providers/anthropic"
      })
      editor.models.update(providerID, id, (model) => {
        model.settings = { authToken: "private-override" }
      })
    })
    const key = (key: string) => Credential.Key.make({ type: "key", key })
    const first = yield* credentials.create({ integrationID, value: key("private-original") })
    const second = yield* credentials.create({ integrationID, value: key("private-other"), activate: false })
    const before = (yield* monitor.snapshot())!.activity
    expect(before).toHaveLength(2)
    const original = before.find((row) => row.connection.active)!.connection.id
    const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
    if (!resolved) throw new Error("Missing Anthropic model")
    const http = HttpClient.make((request) =>
      Effect.gen(function* () {
        expect(request.url).toBe("https://api.anthropic.com/v1/messages?beta=true")
        expect(request.headers["x-api-key"]).toBe("private-original")
        expect(request.headers.authorization).toBeUndefined()
        yield* credentials.activate(second.id)
        const error = {
          type: "rate_limit_error",
          message: "Limit reached",
          details: { error_code: "enforced_spend_limit_reached" },
        }
        return HttpClientResponse.fromWeb(
          request,
          Response.json(
            { type: "error", error },
            {
              status: 429,
              headers: { "anthropic-priority-input-tokens-remaining": "2000" },
            },
          ),
        )
      }),
    )
    const error = yield* ai
      .generate({ model: resolved.model, prompt: "demo" })
      .pipe(
        UsageMonitor.observe(resolved),
        Effect.flip,
        Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
      )
    expect(error.details.kind).toBe("quota-exceeded")
    const after = (yield* monitor.snapshot())!
    expect(after.pools).toEqual([])
    expect(after.activity.find((row) => row.connection.active)?.requests).toEqual([])
    const rows = after.activity.find((row) => row.connection.id === original)!.measurements
    expect(rows.filter((item) => item.resource === "access")).toMatchObject([{ error: "spend", retryAt: undefined }])
    expect(rows.find((item) => item.tier)).toMatchObject({ remaining: 2000, scope: { modelID: id } })
    expect(JSON.stringify(after)).not.toContain("private-")
    yield* credentials.update(first.id, { value: key("private-replacement") })
    expect(
      (yield* monitor.snapshot())!.activity.every((row) => !row.requests.length && row.connection.id !== original),
    ).toBe(true)
  }),
)

transport.effect(
  "a request keeps the original key while a new account is selected and replacement receives no prior usage",
  () =>
    Effect.gen(function* () {
      const integrations = yield* Integration.Service
      const credentials = yield* Credential.Service
      const providers = yield* Provider.Service
      const resolver = yield* ModelResolver.Service
      const monitor = yield* UsageMonitor.Service
      const integrationID = Integration.ID.make("nvidia")
      const providerID = Provider.ID.make("nvidia")
      const id = Model.ID.make("demo")
      yield* integrations.transform((editor) =>
        editor.method.update({ integrationID, method: { type: "key", label: "API key" } }),
      )
      yield* providers.transform((editor) => {
        editor.update(providerID, (provider) => {
          provider.package = "@opencode/ai/providers/openai-compatible"
          provider.settings = { baseURL: "https://integrate.api.nvidia.com/v1" }
        })
        editor.models.update(providerID, id, () => {})
      })
      const key = (key: string) => Credential.Key.make({ type: "key", key })
      const first = yield* credentials.create({ integrationID, value: key("original") })
      const second = yield* credentials.create({ integrationID, value: key("other"), activate: false })
      const before = (yield* monitor.snapshot())!.activity
      const original = before.find((row) => row.connection.active)!.connection
      expect(new Set(before.map((row) => row.connection.ordinal)).size).toBe(2)
      expect(yield* monitor.manualLimit({ connectionID: original.id, rpm: 7 })).toBe(true)
      const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
      if (!resolved) throw new Error("Missing model")
      const http = HttpClient.make((request) =>
        Effect.gen(function* () {
          expect(request.headers.authorization).toBe("Bearer original")
          expect(request.url).toBe("https://integrate.api.nvidia.com/v1/chat/completions")
          yield* credentials.activate(second.id)
          return HttpClientResponse.fromWeb(
            request,
            new Response("limited", { status: 429, headers: { "retry-after": "9" } }),
          )
        }),
      )
      const error = yield* ai
        .generate({ model: resolved.model, prompt: "demo" })
        .pipe(
          UsageMonitor.observe(resolved),
          Effect.flip,
          Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
        )
      expect(error.status).toBe(429)
      const after = (yield* monitor.snapshot())!.activity
      expect(after.find((row) => row.connection.active)?.requests).toEqual([])
      const charged = after.find((row) => row.connection.id === original.id)
      expect(charged?.connection).toMatchObject({ active: false, ordinal: original.ordinal })
      expect(charged?.measurements.find((row) => row.source === "manual")).toMatchObject({ remaining: 6 })
      expect(charged?.measurements.find((row) => row.window.type === "fixed")).toMatchObject({ used: 1 })
      expect(after.find((row) => row.connection.active)?.measurements.some((row) => row.source === "manual")).toBe(
        false,
      )
      expect(charged?.measurements.find((row) => row.resource === "access")?.retryAt).toBe(9000)
      yield* credentials.update(first.id, { value: key("replacement") })
      const replaced = (yield* monitor.snapshot())!.activity
      expect(replaced).toHaveLength(2)
      expect(
        replaced.every(
          (row) => row.connection.id !== original.id && !row.requests.length && row.measurements.length === 1,
        ),
      ).toBe(true)
      const pool = UsageMeasure.snapshot(
        replaced.map((row) => ({
          ...row,
          measurements: [
            ...row.measurements,
            {
              ...UsageMeasure.minute(row.connection.id, 4, 0),
              scope: { type: "pool", id: "shared" },
              source: "official",
              remaining: 11,
            },
          ],
        })),
        0,
      )
      expect(pool.pools).toHaveLength(1)
      expect(pool.pools[0].connections).toHaveLength(2)
      expect(pool.pools[0].measurements).toMatchObject([{ remaining: 11 }])
      expect(pool.activity.every((row) => row.measurements.length === 1)).toBe(true)
    }),
)

transport.effect(
  "a primary route confines manual selection to explicitly approved credentials and observes the sent key",
  () =>
    Effect.gen(function* () {
      const integrations = yield* Integration.Service
      const credentials = yield* Credential.Service
      const providers = yield* Provider.Service
      const models = yield* Model.Service
      const resolver = yield* ModelResolver.Service
      const monitor = yield* UsageMonitor.Service
      const integrationID = Integration.ID.make("atlas")
      const providerID = Provider.ID.make("atlas")
      const modelID = Model.ID.make("demo")
      const target = { providerID, modelID }
      yield* integrations.transform((editor) =>
        editor.method.update({ integrationID, method: { type: "key", label: "API key" } }),
      )
      yield* providers.transform((editor) => {
        editor.update(providerID, (provider) => {
          provider.package = "@opencode/ai/providers/openai-compatible"
          provider.settings = { baseURL: "https://atlas.invalid/v1" }
        })
        editor.models.update(providerID, modelID, () => {})
      })
      const add = (key: string, activate: boolean) =>
        credentials.create({ integrationID, value: Credential.Key.make({ type: "key", key }), activate })
      const first = yield* add("one", true)
      yield* add("two", false)
      const rows = (yield* monitor.snapshot())!.activity
      const original = rows.find((row) => row.connection.active)!.connection.id
      const pinned = rows.find((row) => !row.connection.active)!.connection.id
      const model = yield* models.get(providerID, modelID)
      if (!model) throw new Error("Missing model")
      const resolve = resolver.resolveModel(model, undefined, true)
      const config = { mode: "manual", allowMetered: true, members: [pinned, original], reserve: 0 } as const
      expect(yield* monitor.group({ ...target, change: { ...config, allowMetered: false } })).toBe(false)
      expect(yield* monitor.group({ ...target, change: { ...config, members: [pinned] } })).toBe(false)
      expect(yield* monitor.group({ ...target, change: { ...config, members: [original, "b".repeat(64)] } })).toBe(
        false,
      )
      expect(yield* monitor.group(target)).toBeNull()
      expect(yield* monitor.group({ ...target, change: config })).toEqual(config)
      const sessionID = SessionID.create()
      const chat = { ...target, sessionID, chatOnly: true }
      const inChat = resolve.pipe(Effect.provideService(UsageRouting.Chat, sessionID))
      const override = { ...config, members: [original] }
      expect((yield* monitor.route({ ...chat, change: override }))?.next?.id).toBe(original)
      expect((yield* inChat).routeGroup).toBe(original)
      expect((yield* resolve.pipe(Effect.provideService(UsageRouting.Chat, SessionID.create()))).routeGroup).toBe(
        pinned,
      )
      expect((yield* monitor.route({ ...chat, change: null }))?.chatOverride).toBe(false)
      expect((yield* inChat).routeGroup).toBe(pinned)
      const resolved = yield* resolve
      const http = HttpClient.make((request) =>
        Effect.gen(function* () {
          expect(request.headers.authorization).toBe("Bearer two")
          expect(yield* integrations.connection.active(integrationID)).toMatchObject({ id: first.id })
          yield* add("outside", true)
          return HttpClientResponse.fromWeb(request, new Response("denied", { status: 403 }))
        }),
      )
      const error = yield* ai
        .generate({ model: resolved.model, prompt: "demo" })
        .pipe(
          UsageMonitor.observe(resolved),
          Effect.flip,
          Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
        )
      expect(error.status).toBe(403)
      const after = (yield* monitor.snapshot())!.activity
      expect(after.find((row) => row.connection.id === pinned)?.requests).toHaveLength(1)
      expect(after.filter((row) => row.connection.id !== pinned).every((row) => !row.requests.length)).toBe(true)
      expect((yield* Effect.flip(resolve))._tag).toBe("SessionRunnerModel.ModelConfigurationError")
      expect(yield* monitor.group({ ...target, change: null })).toBeNull()
      expect((yield* resolve).routeGroup).toBeUndefined()
    }),
)

transport.effect("native choices use comparable windows on the real transport without moving the active key", () =>
  Effect.gen(function* () {
    const credentials = yield* Credential.Service
    const integrations = yield* Integration.Service
    const providers = yield* Provider.Service
    const models = yield* Model.Service
    const resolver = yield* ModelResolver.Service
    const monitor = yield* UsageMonitor.Service
    const integrationID = Integration.ID.make("atlas")
    const providerID = Provider.ID.make("atlas")
    const modelID = Model.ID.make("demo")
    const target = { providerID, modelID }
    yield* integrations.transform((editor) =>
      editor.method.update({ integrationID, method: { type: "key", label: "API key" } }),
    )
    yield* providers.transform((editor) => {
      editor.update(providerID, (provider) => {
        provider.package = "@opencode/ai/providers/openai-compatible"
        provider.settings = { baseURL: "https://atlas.invalid/v1" }
      })
      editor.models.update(providerID, modelID, () => {})
    })
    for (const key of ["a", "b"])
      yield* credentials.create({
        integrationID,
        value: Credential.Key.make({ type: "key", key }),
        activate: key === "a",
      })
    const rows = (yield* monitor.snapshot())!.activity
    const a = rows.find((row) => row.connection.active)!.connection.id
    const b = rows.find((row) => !row.connection.active)!.connection.id
    const model = yield* models.get(providerID, modelID)
    if (!model) throw new Error("Missing model")
    const resolve = resolver.resolveModel(model, undefined, true)
    const select = (mode: UsageLimits.RouteGroup["mode"], members = [a, b], reserve = 0) =>
      monitor.group({ ...target, change: { mode, members, allowMetered: true, reserve } })
    const sent: string[] = []
    const send = Effect.fnUntraced(function* (remaining: number, seconds: number, status = 200) {
      const resolved = yield* resolve
      const http = HttpClient.make((request) => {
        sent.push(request.headers.authorization)
        const body = JSON.stringify({
          id: "test",
          model: "demo",
          choices: [{ index: 0, delta: { role: "assistant", content: "OK" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 2, completion_tokens: 1, total_tokens: 3 },
        })
        return Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            new Response(`data: ${body}\n\ndata: [DONE]\n\n`, {
              status,
              headers: {
                "content-type": "text/event-stream",
                "ratelimit-policy": '"chat";q=100;w=60;qu="requests"',
                ratelimit: `"chat";r=${remaining};t=${seconds}`,
                "retry-after": "9",
              },
            }),
          ),
        )
      })
      const result = yield* ai
        .stream({ model: resolved.model, prompt: "demo" })
        .pipe(
          UsageMonitor.observe(resolved),
          Stream.runDrain,
          Effect.result,
          Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
        )
      if (status === 200 && result._tag === "Failure") throw result.failure
      expect(result._tag).toBe(status === 200 ? "Success" : "Failure")
    })
    const bus = yield* Bus.Service
    const switches = yield* bus.subscribe(UsageLimits.Event.Updated).pipe(
      Stream.filter((event) => !!event.data.switched),
      Stream.take(2),
      Stream.runCollect,
      Effect.forkScoped({ startImmediately: true }),
    )
    yield* select("maximum", [b, a])
    yield* send(30, 10)
    yield* select("manual", [b, a])
    yield* send(80, 40)
    yield* select("maximum")
    yield* send(80, 40)
    yield* select("reset")
    yield* send(80, 10)
    yield* select("maximum", [b, a])
    yield* send(80, 40)
    expect(sent).toEqual(["Bearer a", "Bearer b", "Bearer b", "Bearer a", "Bearer b"])
    expect((yield* Fiber.join(switches)).map((event) => event.data.switched?.connectionID)).toEqual([a, b])
    yield* select("balanced")
    const retry = resolve.pipe(Effect.provideService(UsageRouting.RetryRoute, b))
    expect((yield* retry).routeGroup).toBe(b)
    yield* Effect.all([send(80, 40), send(80, 40)], { concurrency: 2 })
    expect(sent.slice(-2).sort()).toEqual(["Bearer a", "Bearer b"])
    yield* select("economy", [b, a])
    yield* send(20, 40)
    expect(sent.at(-1)).toBe("Bearer a")
    yield* select("reserve", [a, b], 30)
    yield* send(25, 40)
    expect(sent.at(-1)).toBe("Bearer b")
    expect((yield* Effect.flip(resolve))._tag).toBe("SessionRunnerModel.ModelConfigurationError")
    yield* select("maximum", [b, a])
    yield* TestClock.adjust(41000)
    yield* send(50, 30, 429)
    expect(sent.at(-1)).toBe("Bearer a")
    expect((yield* Effect.flip(resolve))._tag).toBe("SessionRunnerModel.ModelConfigurationError")
    expect((yield* monitor.snapshot())?.activity.find((row) => row.connection.active)?.connection.id).toBe(a)
    yield* TestClock.adjust(9000)
    expect((yield* resolve).routeGroup).toBe(a)
    yield* select("manual")
    expect((yield* Effect.flip(retry))._tag).toBe("SessionRunnerModel.ModelConfigurationError")
  }),
)

test("balance counts a shared pool once and economy prefers an included allowance", () => {
  const integrationID = Integration.ID.make("test")
  const options = ["a", "b", "c"].map((id) => ({
    id,
    included: id === "c",
    active: id === "a",
    entry: {
      route: { integrationID },
      connection: { id, integrationID, name: id, active: id === "a", method: "key" as const, needsAuth: false },
    },
  }))
  const snapshot: UsageLimits.Snapshot = {
    observedAt: 100,
    activity: options.map((item) => ({ connection: item.entry.connection, requests: [], measurements: [] })),
    pools: [{ id: "pool", connections: ["a", "b"], measurements: [] }],
  }
  const group = { mode: "balanced", members: ["a", "b", "c"], allowMetered: true, reserve: 0 } as const
  expect(UsageRouting.select(options, group, snapshot, "demo", "a")?.id).toBe("c")
  expect(UsageRouting.select(options, { ...group, mode: "economy" }, snapshot, "demo")?.id).toBe("c")
  expect(UsageRouting.select(options, { ...group, allowMetered: false }, snapshot, "demo")).toBeUndefined()
  const exhausted = {
    resource: "requests",
    unit: "requests",
    observedAt: 100,
    source: "official",
    state: "known",
    remaining: 0,
    scope: { type: "connection", id: "a" },
    window: { type: "period", durationMs: 3600000 },
  } as const
  const activity = snapshot.activity.map((row) =>
    row.connection.id === "a" ? { ...row, measurements: [{ ...exhausted, meter: "searchRequests" as const }] } : row,
  )
  const plans = options.map((item) => ({ ...item, included: true }))
  const allowance = { ...exhausted, resource: "quota" as const, unit: "percent" as const }
  const drained = { ...snapshot, activity: [{ ...activity[0], measurements: [allowance] }, ...activity.slice(1)] }
  expect(UsageRouting.select(plans, group, drained, "demo")?.id).toBe("c")
  const priority = { ...group, mode: "priority", members: ["b", "a", "c"] } as const
  const mixed = plans.map((item) => ({ ...item, included: item.id !== "c" }))
  const backup = {
    ...priority,
    members: ["a", "b"],
    backup: { id: "c", period: "week", limit: 2, ask: false },
  } as const
  const select = (reading: UsageLimits.Measurement) =>
    UsageRouting.select(
      mixed,
      backup,
      {
        ...snapshot,
        pools: [],
        activity: [drained.activity[0], { ...activity[1], measurements: [reading] }, activity[2]],
      },
      "demo",
      undefined,
      100,
    )
  expect(select(allowance)?.reason).toBe("backup")
  expect(select({ ...allowance, remaining: 12 })?.id).toBe("b")
  for (const item of [
    { observedAt: 99 },
    { state: "stale" },
    { error: "auth" },
    { error: "limited" },
    { source: "header" },
    { remaining: undefined },
    { resetsAt: 99 },
    { conflict: true },
  ] as const)
    expect(select({ ...allowance, ...item })?.reason).not.toBe("backup")
  expect(UsageRouting.select(plans, priority, drained, "demo")?.id).toBe("c")
  expect(UsageRouting.select(plans, priority, snapshot, "demo")?.id).toBe("b")
  expect(UsageRouting.select(plans, { ...priority, members: ["c"] }, snapshot, "demo")?.id).toBe("c")
  expect(UsageRouting.select(plans.slice(1), priority, snapshot, "demo")).toBeUndefined()
  expect(UsageRouting.select(plans, { ...group, mode: "manual" }, drained, "demo")).toBeUndefined()
  expect(
    UsageRouting.select(
      plans.map((item) => ({ ...item, included: item.id !== "c" })),
      group,
      drained,
      "demo",
    ),
  ).toBeUndefined()
  expect(UsageRouting.select(options, group, { ...snapshot, activity }, "demo", "a")?.id).toBe("c")
  expect(
    UsageRouting.select(
      options,
      group,
      {
        ...snapshot,
        activity: [{ ...activity[0], measurements: [exhausted] }, ...activity.slice(1)],
      },
      "demo",
      "a",
    ),
  ).toBeUndefined()
})

it.effect("renewing a known OAuth principal keeps its route; a different owner or workspace does not inherit it", () =>
  Effect.gen(function* () {
    const credentials = yield* Credential.Service
    const integrations = yield* Integration.Service
    const registry = yield* UsageRegistry.Service
    const integrationID = Integration.ID.make("login")
    const methodID = Integration.MethodID.make("browser")
    yield* integrations.transform((editor) =>
      editor.method.update({
        integrationID,
        method: { type: "oauth", label: "Login", id: methodID },
        authorize: () => Effect.die("unexpected login"),
      }),
    )
    const value = (sub: string | undefined, workspaceID: string, token: string) =>
      Credential.OAuth.make({
        type: "oauth",
        methodID,
        metadata: { sub, workspaceID },
        access: token,
        refresh: token,
        expires: 0,
      })
    const login = yield* credentials.create({ integrationID, value: value("private-user", "one", "first") })
    const [initial] = yield* registry.list()
    yield* credentials.refresh(login.id, {
      stale: () => true,
      refresh: () => Effect.succeed(value("private-user", "one", "renewed")),
    })
    expect((yield* registry.list())[0]).toEqual(initial)
    expect(initial.accountID).toBeDefined()
    expect(JSON.stringify(initial)).not.toContain("private-user")
    for (const updated of [
      value("other", "one", "renewed"),
      value("private-user", "two", "renewed"),
      value(undefined, "one", "unknown"),
    ]) {
      yield* credentials.update(login.id, { value: updated })
      const [current] = yield* registry.list()
      expect(current.id).not.toBe(initial.id)
      expect(current.accountID).not.toBe(initial.accountID)
    }
    expect((yield* registry.list())[0].accountID).toBeUndefined()
  }),
)

transport.effect("model overrides share a connection only when the effective endpoint and key coincide", () =>
  Effect.gen(function* () {
    const providers = yield* Provider.Service
    const resolver = yield* ModelResolver.Service
    const monitor = yield* UsageMonitor.Service
    const providerID = Provider.ID.make("custom")
    const id = Model.ID.make("other")
    yield* providers.transform((editor) => {
      editor.update(providerID, (provider) => {
        provider.activation = "enabled"
        provider.package = "@opencode/ai/providers/openai-compatible"
        provider.settings = { apiKey: "fixture-default", baseURL: "https://example.invalid/v1" }
      })
      editor.models.update(providerID, Model.ID.make("default"), () => {})
      for (const model of [id, Model.ID.make("alias")])
        editor.models.update(providerID, model, (item) => {
          item.settings = { apiKey: "fixture-model", baseURL: "https://override.invalid/v1" }
        })
    })
    const snapshot = (yield* monitor.snapshot())!
    expect(snapshot.activity).toHaveLength(2)
    expect(JSON.stringify(snapshot)).not.toContain("fixture-")
    const resolved = yield* resolver.resolve(Model.Ref.make({ providerID, id }))
    if (!resolved) throw new Error("Missing model")
    const http = HttpClient.make((request) =>
      Effect.sync(() => {
        expect(request.url).toBe("https://override.invalid/v1/chat/completions")
        expect(request.headers.authorization).toBe("Bearer fixture-model")
        return HttpClientResponse.fromWeb(request, new Response("denied", { status: 403 }))
      }),
    )
    yield* ai
      .stream({ model: resolved.model, prompt: "demo" })
      .pipe(
        UsageMonitor.observe(resolved),
        Stream.runDrain,
        Effect.flip,
        Effect.provide(AI.layerWith(Layer.succeed(HttpClient.HttpClient, http))),
      )
    const rows = (yield* monitor.snapshot())!.activity
    const observed = rows.filter((item) => item.requests.length)
    expect(observed).toHaveLength(1)
    expect(observed[0].connection.modelIDs?.toSorted()).toEqual([Model.ID.make("alias"), id])
  }),
)

it.effect("removing Gemini clears its last quota row without disabling Ollama", () =>
  Effect.gen(function* () {
    const registry = yield* UsageRegistry.Service
    const integrations = yield* Integration.Service
    const providers = yield* Provider.Service
    const credentials = yield* Credential.Service
    const integrationID = Integration.ID.make("google")
    const local = Provider.ID.make("ollama")
    yield* providers.transform((editor) => {
      editor.update(Provider.ID.google, (provider) => {
        provider.package = "@opencode/ai/providers/google/interactions"
        provider.name = "Gemini"
      })
      editor.models.update(Provider.ID.google, Model.ID.make("gemini-4-carbon"), () => {})
      editor.update(local, (provider) => {
        provider.activation = "enabled"
        provider.name = "Ollama"
      })
    })
    yield* integrations.transform((editor) =>
      editor.method.update({ integrationID, method: { type: "key", label: "Gemini API key" } }),
    )
    const entry = yield* credentials.create({
      integrationID,
      value: Credential.Key.make({ type: "key", key: "fixture" }),
    })
    expect((yield* registry.list()).map((row) => row.providerID)).toEqual([Provider.ID.google])
    yield* integrations.connection.remove(entry.id)
    expect(yield* registry.list()).toEqual([])
    expect((yield* providers.available()).map((row) => row.id)).toContain(local)
  }),
)

it.effect("discovers late routes, keeps inactive keys separate and removes disconnected accounts", () =>
  Effect.gen(function* () {
    const registry = yield* UsageRegistry.Service
    const integrations = yield* Integration.Service
    const providers = yield* Provider.Service
    const credentials = yield* Credential.Service
    const integrationID = Integration.ID.make("nvidia")
    expect(yield* registry.list()).toEqual([])
    yield* providers.transform((editor) => {
      editor.update(Provider.ID.make("catalog"), (provider) => {
        provider.name = "Catalog only"
      })
      editor.update(Provider.ID.opencode, (provider) => {
        provider.activation = "enabled"
        provider.settings = { apiKey: "public" }
      })
      editor.update(Provider.ID.make("unfamiliar"), (provider) => {
        provider.activation = "enabled"
        provider.settings = { apiKey: "fixture-config" }
      })
      editor.update(Provider.ID.make("local"), (provider) => {
        provider.activation = "enabled"
      })
      editor.update(Provider.ID.make("nvidia"), (provider) => {
        provider.name = "NVIDIA"
      })
    })
    expect((yield* registry.list()).map((row) => row.method).sort()).toEqual(["config", "keyless"])
    yield* integrations.transform((editor) =>
      editor.method.update({ integrationID, method: { type: "key", label: "API key" } }),
    )
    const add = (key: string) => credentials.create({ integrationID, value: Credential.Key.make({ type: "key", key }) })
    const first = yield* add("fixture-one")
    const before = yield* registry.list()
    const id = before.find((row) => row.name === "NVIDIA")?.id
    expect(id).toBeDefined()
    const second = yield* add("fixture-two")
    const after = yield* registry.list()
    expect(after).toHaveLength(4)
    expect(after.find((row) => row.id === id)?.active).toBe(false)
    expect(JSON.stringify(after)).not.toContain("fixture-")
    yield* integrations.connection.remove(second.id)
    expect(yield* registry.list()).toEqual(before)
    yield* integrations.connection.remove(first.id)
    expect(yield* registry.list()).toHaveLength(2)
    yield* add("fixture-three")
    expect((yield* registry.list()).find((row) => row.name === "NVIDIA")?.id).not.toBe(id)
  }),
)
