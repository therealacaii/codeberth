import { expect } from "bun:test"
import { Credential } from "@opencode/core/credential"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Flag } from "@opencode/core/flag"
import { Integration } from "@opencode/core/integration"
import { KV } from "@opencode/core/kv"
import { Location } from "@opencode/core/location"
import { Model } from "@opencode/core/model"
import { Provider } from "@opencode/core/provider"
import { Quota } from "@opencode/core/quota"
import { Strategies } from "@opencode/core/quota/strategies"

import { AbsolutePath } from "@opencode/core/schema"
import { UsageRemote } from "@opencode/core/usage/remote"
import { OllamaUsage } from "@opencode/core/usage/ollama"
import { UsageMonitor } from "@opencode/core/usage/service"
import { UsageSource } from "@opencode/core/usage/source"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { LayerNodePlatform } from "@opencode/util/effect/app-node-platform"
import { Deferred, Effect, Fiber, Layer, Schema } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { it } from "./lib/effect"
import { apiEntry } from "./fixture/usage-api"

const providerID = Provider.ID.make("fixture")
const integrationID = Integration.ID.make("fixture")
const provider = { ...Provider.Info.empty(providerID), package: "fixture-transport" }
const entry: UsageRegistry.Entry = {
  connection: {
    id: "secondary",
    providerID,
    integrationID,
    name: "Fixture",
    active: false,
    needsAuth: false,
    method: "key",
  },
  route: { integrationID, provider, credential: { type: "key", key: "test-key" } },
}
const balance = Schema.is(Schema.Struct({ credits: Schema.Finite }))
const source: UsageSource.Adapter = {
  provider: "fixture",
  packages: ["fixture-transport"],
  auth: "key",
  bases: ["https://model.example/v1"],
  endpoint: "https://usage.example/balance",
  decode: (data) =>
    balance(data)
      ? [
          {
            resource: "balance",
            unit: "credits",
            state: "known",
            remaining: data.credits,
            window: { type: "instant" },
          },
        ]
      : [],
}

function client(fetch: LayerNodePlatform.Fetch) {
  return LayerNode.compile(LayerNodePlatform.httpClient, {
    replacements: [LayerNodePlatform.httpFetch.replace(LayerNodePlatform.fetchLayer(fetch))],
  })
}

it.effect("Ollama Cloud separates purchased credits and legacy windows and never probes local Ollama", () =>
  Effect.gen(function* () {
    const id = Provider.ID.make("ollama-cloud")
    const route = {
      ...entry.route,
      integrationID: Integration.ID.make(id),
      provider: {
        ...Provider.Info.empty(id),
        package: "@opencode/ai/providers/openai-compatible",
        settings: { baseURL: "https://ollama.com/v1" },
      },
    }
    const source = OllamaUsage.balance
    const read = (response: Response) =>
      UsageSource.read(
        HttpClient.make((request) => {
          expect(request.url).toBe("https://ollama.com/api/balance")
          expect(request.headers.authorization).toBe("Bearer test-key")
          return Effect.succeed(HttpClientResponse.fromWeb(request, response))
        }),
        { ...entry, route },
        source,
      )
    expect(UsageSource.accepts(source, { ...route, integrationID: Integration.ID.make("ollama") })).toBe(false)
    expect(
      UsageSource.accepts(source, {
        ...route,
        provider: { ...route.provider, settings: { baseURL: "http://localhost:11434/v1" } },
      }),
    ).toBe(false)
    const end = 60_000
    const until = new Date(end).toISOString()
    const period = { from: new Date(0).toISOString(), until }
    const current = { balance_usd: 0, allowance_usd: 100, period }
    const purchased = { balance_usd: 25 }
    expect(yield* read(Response.json({ included: current, purchased }))).toMatchObject([
      { meter: "monthly", remaining: 0, limit: 100, currency: "USD", resetsAt: end, freshUntil: end },
      { meter: "toppedUp", remaining: 25, currency: "USD", window: { type: "instant" } },
    ])
    const session = { remaining_percent: 75, resets_at: until }
    const weekly = { remaining_percent: 0, resets_at: until }
    expect(yield* read(Response.json({ included: { session, weekly } }))).toMatchObject([
      { meter: "session", remaining: 75, unit: "percent", resetsAt: end },
      { meter: "weekly", remaining: 0, unit: "percent", resetsAt: end },
    ])
    expect(yield* read(Response.json({ included: { session: { ...session, remaining_percent: 101 } } }))).toMatchObject(
      [{ error: "invalid" }],
    )
    expect(yield* read(new Response(null, { status: 429, headers: { "Retry-After": "9" } }))).toMatchObject([
      { error: "limited", retryAt: 9000 },
    ])
    expect(yield* read(new Response(null, { status: 401 }))).toMatchObject([{ error: "auth" }])
    yield* TestClock.adjust(end)
    expect(yield* read(Response.json({ included: current, purchased }))).toMatchObject([
      { meter: "toppedUp", remaining: 25 },
    ])
  }),
)

it.effect("a queued background cache hit cannot suppress final recovery confirmation", () =>
  Effect.gen(function* () {
    const calls: string[] = []
    const full = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    const http = HttpClient.make((request) =>
      Effect.gen(function* () {
        calls.push(request.headers.authorization)
        if (calls.length === 4) yield* Deferred.succeed(full, undefined)
        if (calls.length > 1) yield* Deferred.await(release)
        return HttpClientResponse.fromWeb(request, Response.json({ usage: { weekly: { status: "ok", percent: 10 } } }))
      }),
    )
    const layer = AppNodeBuilder.build(LayerNode.group([UsageRemote.node, UsageRegistry.identity]), [
      Location.node.replace(Location.boundNode({ directory: AbsolutePath.make("/fixture") })),
      LayerNodePlatform.httpClient.replace(Layer.succeed(HttpClient.HttpClient, http)),
    ])
    yield* Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const account = (key: string) =>
        apiEntry("opencode-go", key, "https://opencode.ai/inference/go/openai/v1", "openai-compatible")
      const target = yield* account("selected")
      expect(yield* remote.probe(target, "due")).toBe(true)
      const others = yield* Effect.forEach(["a", "b", "c"], account)
      const refresh = yield* remote.refresh(others, true).pipe(Effect.forkChild({ startImmediately: true }))
      yield* Deferred.await(full)
      yield* TestClock.adjust(1)
      const due = yield* remote.probe(target, "due").pipe(Effect.forkChild({ startImmediately: true }))
      const confirm = yield* remote.probe(target, "confirm").pipe(Effect.forkChild({ startImmediately: true }))
      yield* Deferred.succeed(release, undefined)
      yield* Fiber.join(refresh)
      yield* Fiber.join(due)
      yield* Fiber.join(confirm)
      expect(calls.filter((key) => key === "Bearer selected")).toHaveLength(2)
    }).pipe(Effect.provide(layer))
  }),
)

it.effect("native recovery rechecks the active plan, never a sibling key or a failed cached allowance", () =>
  Effect.gen(function* () {
    const calls: string[] = []
    const http = HttpClient.make((request) =>
      Effect.sync(() => {
        calls.push(request.headers.authorization)
        const remaining = request.headers.authorization === "Bearer selected" ? 64 : 99
        return HttpClientResponse.fromWeb(
          request,
          calls.length > 3
            ? new Response(null, { status: 503 })
            : Response.json({
                success: true,
                code: 200,
                data: { limits: [{ type: "TOKENS_LIMIT", unit: 6, percentage: 100 - remaining }] },
              }),
        )
      }),
    )
    const layer = AppNodeBuilder.build(
      LayerNode.group([Quota.node, UsageMonitor.node, Credential.node, Integration.node, Provider.node]),
      [
        Location.node.replace(Location.boundNode({ directory: AbsolutePath.make("/fixture") })),
        Flag.node.replace(Flag.testLayer([], { overrides: "native_usage" })),
        LayerNodePlatform.httpClient.replace(Layer.succeed(HttpClient.HttpClient, http)),
      ],
    )
    yield* Effect.gen(function* () {
      const quota = yield* Quota.Service
      const monitor = yield* UsageMonitor.Service
      const providers = yield* Provider.Service
      const credentials = yield* Credential.Service
      const integrations = yield* Integration.Service

      expect(yield* quota.snapshot()).toBeNull()
      const integrationID = Integration.ID.make("zai-coding-plan")
      const providerID = Provider.ID.make(integrationID)
      yield* integrations.transform((editor) => {
        editor.method.update({ integrationID, method: { type: "key", label: "Key" } })
      })
      yield* providers.transform((editor) => {
        editor.update(providerID, (item) => {
          item.package = "@opencode/ai/providers/zai-coding-plan/chat"
          item.settings = { baseURL: "https://api.z.ai/api/coding/paas/v4" }
        })
        editor.models.update(providerID, Model.ID.make("demo"), () => {})
      })
      for (const key of ["selected", "other"])
        yield* credentials.create({
          integrationID,
          value: Credential.Key.make({ type: "key", key }),
          activate: key === "selected",
        })
      const view = yield* quota.snapshot()
      expect(view?.map((row) => row.windows[0].remainingPercent).toSorted()).toEqual([64, 99])
      expect(yield* quota.snapshot()).toEqual(view)
      expect(calls).toHaveLength(2)
      const options = quota
        .snapshot({ alternativesFor: "openai" })
        .pipe(Effect.map((cards) => Strategies.alternatives(cards ?? [], "openai")))
      yield* TestClock.adjust(1)
      expect(yield* options).toEqual([{ provider: providerID, remainingPercent: 64 }])
      expect(calls.at(-1)).toBe("Bearer selected")
      yield* monitor.privacy({ polling: { providers: ["openai"] } })
      yield* TestClock.adjust(1)
      expect(yield* options).toEqual([])
      expect(calls).toHaveLength(3)
      yield* monitor.privacy({ polling: {} })
      yield* monitor.privacy({ remote: false })
      expect(yield* options).toEqual([])
      expect(calls).toHaveLength(3)
      yield* monitor.privacy({ remote: true })
      yield* TestClock.adjust(1)
      expect(yield* options).toEqual([])
      expect(calls).toHaveLength(4)
    }).pipe(Effect.provide(layer))
  }),
)

it.effect("refresh shares work, renews an inactive grant, honors Retry-After and isolates a replacement key", () =>
  Effect.gen(function* () {
    const calls: string[] = []
    const entered = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    const last = yield* Deferred.make<void>()
    const finish = yield* Deferred.make<void>()
    const clearing = yield* Deferred.make<void>()
    const cleared = yield* Deferred.make<void>()
    const http = HttpClient.make((request) =>
      Effect.gen(function* () {
        calls.push(request.headers.authorization)
        if (calls.length === 1) {
          yield* Deferred.succeed(entered, undefined)
          yield* Deferred.await(release)
        }
        if (calls.length === 6) {
          yield* Deferred.succeed(last, undefined)
          yield* Deferred.await(finish)
        }
        if (calls.length === 7) {
          yield* Deferred.succeed(clearing, undefined)
          yield* Deferred.await(cleared)
        }
        return HttpClientResponse.fromWeb(
          request,
          calls.length === 2
            ? new Response("private-body", { status: 429, headers: { "retry-after": "9" } })
            : Response.json({ credits: calls.length, private: "private-body" }),
        )
      }),
    )
    const layer = AppNodeBuilder.build(
      LayerNode.group([UsageMonitor.node, Credential.node, Integration.node, Provider.node, KV.node]),
      [
        Location.node.replace(Location.boundNode({ directory: AbsolutePath.make("/fixture") })),
        Flag.node.replace(Flag.testLayer([], { overrides: "native_usage" })),
        LayerNodePlatform.httpClient.replace(Layer.succeed(HttpClient.HttpClient, http)),
        UsageRemote.node.replace(UsageRemote.configured([source, { ...source, auth: ["login"] }])),
      ],
    )
    yield* Effect.gen(function* () {
      const monitor = yield* UsageMonitor.Service
      const providers = yield* Provider.Service
      const credentials = yield* Credential.Service
      const integrations = yield* Integration.Service
      const kv = yield* KV.Service
      const methodID = Integration.MethodID.make("login")
      yield* integrations.transform((editor) => {
        editor.method.update({ integrationID, method: { type: "key", label: "Key" } })
        editor.method.update({
          integrationID,
          method: { id: methodID, type: "oauth", label: "Sign in" },
          authorize: () => Effect.die("unexpected login"),
          refresh: (value) =>
            Effect.succeed(Credential.OAuth.make({ ...value, access: "private-renewed", expires: 0 })),
        })
      })
      yield* providers.transform((editor) => {
        editor.update(providerID, (item) => {
          item.package = provider.package
        })
        editor.models.update(providerID, Model.ID.make("demo"), () => {})
        editor.update(Provider.ID.make("custom"), (item) => {
          item.activation = "enabled"
          item.package = provider.package
          item.settings = { apiKey: "private-proxy" }
        })
      })
      const active = yield* credentials.create({
        integrationID,
        value: Credential.Key.make({ type: "key", key: "private-primary" }),
      })
      yield* credentials.create({
        integrationID,
        activate: false,
        value: Credential.OAuth.make({
          type: "oauth",
          methodID,
          expires: 1,
          access: "private-old",
          refresh: "private-renew",
          metadata: { sub: "private-owner" },
        }),
      })
      const rows = monitor.snapshot().pipe(Effect.map((snapshot) => snapshot?.activity ?? []))
      const before = yield* rows
      const login = before.find((row) => row.connection.method === "oauth")!.connection
      expect(login.active).toBe(false)
      const key = before.find((row) => row.connection.method === "key")!.connection
      expect(before.find((row) => row.connection.id === key.id)?.refreshAt).toBe(0)
      expect(before.find((row) => row.connection.providerID === "custom")?.refreshAt).toBeUndefined()
      yield* monitor.privacy({ polling: { providers: [] } })
      yield* monitor.refresh()
      yield* monitor.refresh(login.id, true)
      const paused = (yield* rows).find((row) => row.connection.id === login.id)
      expect(paused?.remoteSource).toBe(true)
      expect(paused?.refreshAt).toBeUndefined()
      yield* monitor.privacy({ polling: { providers: [providerID], intervalMs: 1200 } })
      expect(calls).toEqual([])
      yield* monitor.refresh("missing", true)
      const first = yield* monitor.refresh(login.id, true).pipe(Effect.forkChild({ startImmediately: true }))
      yield* Deferred.await(entered)
      const other = yield* monitor.refresh(login.id, true).pipe(Effect.forkChild({ startImmediately: true }))
      yield* Effect.yieldNow
      yield* Deferred.succeed(release, undefined)
      yield* Fiber.join(first)
      yield* Fiber.join(other)
      const balanceOf = (id: string) =>
        rows.pipe(
          Effect.map((items) =>
            items.find((item) => item.connection.id === id)?.measurements.find((value) => value.resource === "balance"),
          ),
        )
      expect(calls).toEqual(["Bearer private-renewed"])
      expect(yield* balanceOf(login.id)).toMatchObject({ remaining: 1, state: "known", successfulAt: 0 })
      expect((yield* rows).find((row) => row.connection.id === login.id)?.refreshAt).toBe(1200)
      expect(yield* balanceOf(key.id)).toBeUndefined()
      expect(yield* integrations.connection.active(integrationID)).toMatchObject({ id: active.id })
      yield* TestClock.adjust(1000)
      yield* monitor.refresh(login.id)
      yield* monitor.refresh(login.id, true)
      yield* monitor.refresh(login.id, true)
      expect(calls).toHaveLength(2)
      yield* monitor.privacy({ polling: { intervalMs: 1 } })
      expect((yield* rows).find((row) => row.connection.id === login.id)?.refreshAt).toBe(16_000)
      expect(yield* balanceOf(login.id)).toMatchObject({
        remaining: 1,
        state: "stale",
        error: "limited",
        observedAt: 1000,
        successfulAt: 0,
        retryAt: 10000,
      })
      yield* TestClock.adjust(9000)
      yield* monitor.refresh(undefined, true)
      expect(calls.slice(2).sort()).toEqual(["Bearer private-primary", "Bearer private-renewed"])
      expect(yield* balanceOf(key.id)).toMatchObject({ state: "known" })
      expect(yield* balanceOf(login.id)).toMatchObject({ state: "known" })
      yield* credentials.update(active.id, { value: Credential.Key.make({ type: "key", key: "private-replacement" }) })
      expect(yield* balanceOf(key.id)).toBeUndefined()
      const after = yield* rows
      expect(
        after.find((row) => row.connection.method === "key")?.measurements.some((m) => m.source === "official"),
      ).toBe(false)
      expect(after.every((row) => row.requests.length === 0)).toBe(true)
      expect(JSON.stringify([after, yield* kv.scan({ prefix: "usage:remote:" })])).not.toContain("private-")
      expect(yield* monitor.privacy({ remote: false })).toEqual({
        analytics: true,
        remote: false,
        days: 90,
        polling: { intervalMs: 1 },
      })
      yield* monitor.refresh()
      yield* monitor.refresh(login.id, true)
      expect(calls).toHaveLength(4)
      expect((yield* rows).every((row) => row.refreshAt === undefined)).toBe(true)
      expect(yield* balanceOf(login.id)).toMatchObject({ state: "known" })
      yield* monitor.privacy({ clear: true })
      expect(yield* balanceOf(login.id)).toBeUndefined()
      expect((yield* kv.scan({ prefix: "usage:remote:" })).entries).toEqual([])
      yield* monitor.privacy({ analytics: false })
      yield* monitor.privacy({ remote: true })
      yield* monitor.refresh(login.id, true)
      expect(calls).toHaveLength(5)
      expect(yield* balanceOf(login.id)).toMatchObject({ state: "known" })
      const pending = yield* monitor.refresh(login.id, true).pipe(Effect.forkChild({ startImmediately: true }))
      yield* Deferred.await(last)
      yield* monitor.privacy({ polling: { providers: [] } })
      yield* Deferred.succeed(finish, undefined)
      yield* Fiber.join(pending)
      expect(yield* balanceOf(login.id)).toMatchObject({ remaining: 5 })
      yield* monitor.privacy({ polling: {} })
      const late = yield* monitor.refresh(login.id, true).pipe(Effect.forkChild({ startImmediately: true }))
      yield* Deferred.await(clearing)
      yield* monitor.privacy({ remote: false })
      yield* monitor.privacy({ clear: true })
      yield* Deferred.succeed(cleared, undefined)
      yield* Fiber.join(late)
      expect(yield* balanceOf(login.id)).toBeUndefined()
    }).pipe(Effect.provide(layer))
  }),
)

it.effect("only the configured issuer can read a saved inactive key, with no redirects or ambient credentials", () =>
  Effect.gen(function* () {
    const calls: (RequestInit & { url: string })[] = []
    const http = yield* HttpClient.HttpClient.pipe(
      Effect.provide(
        client(async (url, init) => {
          // Inspect the actual fetch options: Bun 1.4 reports "include" even on a Request made with "omit".
          calls.push({ ...init, url: url instanceof Request ? url.url : String(url) })
          return Response.redirect("https://unrelated.example", 307)
        }),
      ),
    )
    for (const change of [
      { integrationID: Integration.ID.make("proxy") },
      { provider: { ...provider, id: Provider.ID.make("proxy") } },
      { provider: { ...provider, package: "other-package" } },
      { provider: { ...provider, settings: { baseURL: "https://model.example.attacker.invalid/v1" } } },
      { provider: { ...provider, settings: { endpoint: "https://proxy.example" } } },
      { model: { settings: { baseURL: "https://proxy.example/v1" } } },
      { model: { headers: { Authorization: "alternate" } } },
      {
        credential: {
          type: "oauth",
          methodID: Integration.MethodID.make("another"),
          expires: 10,
          access: "x",
          refresh: "y",
        },
      },
    ] satisfies Partial<UsageRegistry.Route>[]) {
      expect(yield* UsageSource.read(http, { ...entry, route: { ...entry.route, ...change } }, source)).toEqual([])
    }
    expect(calls).toHaveLength(0)
    expect(yield* UsageSource.read(http, entry, source)).toMatchObject([
      { error: "unavailable", scope: { id: "secondary" } },
    ])
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe(source.endpoint)
    expect(calls[0].method).toBe("GET")
    expect(calls[0].redirect).toBe("manual")
    expect(calls[0].credentials).toBe("omit")
    const headers = new Headers(calls[0].headers)
    expect(headers.get("authorization")).toBe("Bearer test-key")
    expect(headers.has("cookie")).toBe(false)
  }),
)

it.effect("a quota read returns normalized values or a bounded status, never a body or an exception", () =>
  Effect.gen(function* () {
    const responses = [
      Response.json({ credits: 0, private: "test-key" }),
      Response.json({ credits: -1 }),
      Response.json({ credits: "12" }),
      new Response("private"),
      Response.json({ credits: 20, private: "a".repeat(1024 * 1024) }),
      ...[401, 403, 402, 429, 503, 500].map(
        (status) => new Response("private", { status, headers: status === 429 ? { "retry-after": "5" } : {} }),
      ),
    ]
    const http = yield* HttpClient.HttpClient.pipe(
      Effect.provide(
        client(async () => {
          const response = responses.shift()
          if (!response) throw new Error("offline: test-key")
          return response
        }),
      ),
    )
    const read = UsageSource.read(http, entry, source)
    const success = yield* read
    expect(success).toMatchObject([{ state: "known", remaining: 0, source: "official" }])
    expect(JSON.stringify(success)).not.toContain("test-key")
    for (const error of [
      "invalid",
      "invalid",
      "invalid",
      "invalid",
      "auth",
      "permission",
      "payment",
      "limited",
      "overloaded",
      "unavailable",
      "offline",
    ]) {
      const rows = yield* read
      expect(rows).toMatchObject([
        { error, state: error === "auth" || error === "permission" ? "denied" : "unavailable" },
      ])
      expect(JSON.stringify(rows)).not.toMatch(/test-key|private/)
      if (error === "limited") expect(rows[0].retryAt).toBe(5000)
    }
    const broken = yield* UsageSource.read(http, entry, {
      ...source,
      headers: () => {
        throw new Error("test-key")
      },
    })
    expect(broken).toMatchObject([{ error: "invalid" }])
  }),
)

it.effect("a stalled quota read times out independently of model traffic", () =>
  Effect.gen(function* () {
    const http = HttpClient.make(() => Effect.never)
    const fiber = yield* UsageSource.read(http, entry, source).pipe(Effect.forkChild({ startImmediately: true }))
    yield* TestClock.adjust("10 seconds")
    expect(yield* Fiber.join(fiber)).toMatchObject([{ error: "timeout" }])
    const short = yield* UsageSource.read(http, entry, source, 450).pipe(Effect.forkChild({ startImmediately: true }))
    yield* TestClock.adjust(449)
    expect(short.pollUnsafe()).toBeUndefined()
    yield* TestClock.adjust(1)
    expect(yield* Fiber.join(short)).toMatchObject([{ error: "timeout", observedAt: 10450 }])
  }),
)
