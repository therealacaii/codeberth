import { expect, test } from "bun:test"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Location } from "@opencode/core/location"
import { AbsolutePath } from "@opencode/core/schema"
import { Integration } from "@opencode/core/integration"
import { Provider } from "@opencode/core/provider"
import { CopilotUsage } from "@opencode/core/usage/copilot"
import { UsageMeasure } from "@opencode/core/usage/measure"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { UsageRemote } from "@opencode/core/usage/remote"
import { UsageSource } from "@opencode/core/usage/source"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { LayerNodePlatform } from "@opencode/util/effect/app-node-platform"
import { Deferred, Effect, Fiber, Layer } from "effect"
import { TestClock } from "effect/testing"
import { HttpClient, HttpClientResponse } from "effect/http"
import { it } from "./lib/effect"

const integrationID = Integration.ID.make("github-copilot")
function login(metadata: Record<string, unknown> = {}, grant = "private-device"): UsageRegistry.Entry {
  const provider = {
    ...Provider.Info.empty(Provider.ID.githubCopilot),
    package: "@opencode/ai/providers/openai/responses",
    settings: { baseURL: "https://api.githubcopilot.com" },
  }
  return {
    connection: {
      id: "route",
      name: "GitHub Copilot",
      integrationID,
      providerID: provider.id,
      method: "oauth",
      active: false,
      needsAuth: false,
    },
    route: {
      integrationID,
      provider,
      credential: {
        type: "oauth",
        methodID: Integration.MethodID.make("device"),
        access: "private-short",
        refresh: grant,
        expires: 0,
        metadata,
      },
    },
  }
}

function environment(key: string, name = "COPILOT_GITHUB_TOKEN"): UsageRegistry.Entry {
  const entry = login()
  return {
    connection: { ...entry.connection, method: "env" },
    route: { ...entry.route, connection: { type: "env", name }, credential: { type: "key", key } },
  }
}

test("Copilot environment adapter never reads generic GitHub credentials or configured proxy keys", () => {
  const { route } = environment("private")
  const source = CopilotUsage.forRoute(route)
  expect(UsageSource.accepts(source, route)).toBe(true)
  expect(UsageSource.accepts(source, { ...route, connection: undefined })).toBe(false)
  for (const name of ["GITHUB_TOKEN", "GH_TOKEN"]) {
    expect(UsageSource.accepts(source, environment("private", name).route)).toBe(false)
  }
  expect(UsageSource.accepts(source, login().route)).toBe(false)
  expect(UsageSource.accepts(source, { ...route, model: { settings: { baseURL: "https://proxy.invalid" } } })).toBe(
    false,
  )
})

it.effect("Copilot environment requests preserve partial limits and signal conflicting response percentages", () =>
  Effect.gen(function* () {
    const entry = environment("private-env")
    const http = HttpClient.make((request) => {
      expect(request.url).toBe("https://api.github.com/copilot_internal/user")
      expect(request.headers.authorization).toBe("Bearer private-env")
      const body = {
        copilot_plan: "private-name",
        token_based_billing: true,
        quota_reset_date_utc: "2027-01-01T00:00:00Z",
        quota_snapshots: {
          chat: { percent_remaining: "invalid" },
          premium_interactions: { quota_remaining: "0", percent_remaining: 0 },
        },
      }
      return Effect.succeed(HttpClientResponse.fromWeb(request, Response.json(body)))
    })
    const rows = yield* UsageSource.read(http, entry, CopilotUsage.forRoute(entry.route))
    const headers = CopilotUsage.headers(entry.connection.id, { "x-quota-snapshot-premium_interactions": "rem=42" }, 1)
    const result = UsageMeasure.reconcile([...rows, ...headers], 1)
    expect(result).toMatchObject([
      { unit: "credits", remaining: 0, resetsAt: Date.UTC(2027, 0, 1) },
      { unit: "percent", source: "official", remaining: 0, conflict: true },
    ])
    expect(result[0].limit).toBeUndefined()
    expect(JSON.stringify(result)).not.toContain("private")
  }),
)

it.effect("a late Copilot 401 cannot poison a replacement environment token", () =>
  Effect.gen(function* () {
    const started = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    const http = HttpClient.make((request) =>
      Effect.gen(function* () {
        if (request.headers.authorization === "Bearer private-old") {
          yield* Deferred.succeed(started, undefined)
          yield* Deferred.await(release)
          return HttpClientResponse.fromWeb(request, new Response(null, { status: 401 }))
        }
        const body = { quota_snapshots: { premium_interactions: { percent_remaining: 77 } } }
        return HttpClientResponse.fromWeb(request, Response.json(body))
      }),
    )
    yield* Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const identify = yield* UsageRegistry.Identity
      const entries = ["private-old", "private-new"].map((key) => {
        const entry = environment(key)
        return { ...entry, connection: { ...entry.connection, ...identify(entry.route) } }
      })
      const pending = yield* remote.refresh([entries[0]], false).pipe(Effect.forkChild({ startImmediately: true }))
      yield* Deferred.await(started)
      expect(yield* remote.refresh([entries[1]], false)).toBe(true)
      yield* Deferred.succeed(release, undefined)
      yield* Fiber.join(pending)
      const cache = yield* remote.cached(entries)
      expect(cache.get(entries[0].connection.id)).toMatchObject([{ state: "denied", error: "auth" }])
      expect(cache.get(entries[1].connection.id)).toMatchObject([{ state: "known", remaining: 77 }])
      expect(yield* remote.refresh(entries, false)).toBe(false)
    }).pipe(Effect.provide(layer(http)))
  }),
)

function layer(http: HttpClient.HttpClient) {
  return AppNodeBuilder.build(LayerNode.group([UsageRemote.node, UsageRegistry.identity]), [
    Location.node.replace(Location.boundNode({ directory: AbsolutePath.make("/fixture") })),
    LayerNodePlatform.httpClient.replace(Layer.succeed(HttpClient.HttpClient, http)),
  ])
}

it.effect("Copilot routes for one grant share a cache but another device and Enterprise never inherit it", () =>
  Effect.gen(function* () {
    const calls: string[] = []
    const http = HttpClient.make((request) => {
      calls.push(request.url)
      const percent_remaining = request.headers.authorization === "Bearer private-device" ? 11 : 82
      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          Response.json({
            quota_snapshots: { premium_interactions: { percent_remaining } },
          }),
        ),
      )
    })
    yield* Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const identify = yield* UsageRegistry.Identity
      const bind = (entry: UsageRegistry.Entry) => ({
        route: entry.route,
        connection: { ...entry.connection, ...identify(entry.route) },
      })
      const one = bind(login())
      const two = bind(login({}, "private-second"))
      const enterprise = bind(login({ enterpriseUrl: "company.ghe.com" }))
      const messages = login()
      messages.route.model = { settings: { baseURL: "https://api.business.githubcopilot.com/v1" } }
      const alias = bind(messages)
      expect(alias.connection.id).toBe(one.connection.id)
      expect(new Set([one, two, enterprise].map((row) => row.connection.id)).size).toBe(3)
      yield* remote.refresh([one, two], false)
      expect(yield* remote.refresh([alias], false)).toBe(false)
      const rows = yield* remote.cached([alias, two, enterprise])
      expect(rows.get(alias.connection.id)).toMatchObject([{ remaining: 11 }])
      expect(rows.get(two.connection.id)).toMatchObject([{ remaining: 82 }])
      expect(rows.has(enterprise.connection.id)).toBe(false)
      expect(calls).toHaveLength(2)
    }).pipe(Effect.provide(layer(http)))
  }),
)

it.effect("Copilot keeps the last successful allowance but never caches a denial as a success", () =>
  Effect.gen(function* () {
    const snapshot = (remaining: number) =>
      Response.json({
        token_based_billing: false,
        quota_snapshots: { premium_interactions: { remaining, entitlement: 200 } },
      })
    const replies = [
      snapshot(50),
      new Response(null, { status: 429, headers: { "retry-after": "4" } }),
      Response.json({ chat_enabled: false }),
      Response.json({ quota_snapshots: { premium_interactions: { percent_remaining: "bad" } } }),
      snapshot(0),
    ]
    const http = HttpClient.make((request) => Effect.succeed(HttpClientResponse.fromWeb(request, replies.shift()!)))
    yield* Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const identify = yield* UsageRegistry.Identity
      const entry = login()
      const connection = { ...entry.connection, ...identify(entry.route) }
      const entries = [{ ...entry, connection }]
      const refresh = remote.refresh(entries, true)
      const cached = remote.cached(entries).pipe(Effect.map((result) => result.get(connection.id)))
      yield* refresh
      yield* TestClock.adjust("1 second")
      for (const error of ["limited", "permission", "invalid"]) {
        expect(yield* refresh).toBe(true)
        const rows = yield* cached
        expect(rows).toHaveLength(2)
        expect(rows?.find((row) => row.resource === "quota")).toMatchObject({
          state: "stale",
          remaining: 50,
          successfulAt: 0,
          error,
        })
        expect(rows?.find((row) => row.resource === "access")?.successfulAt).toBeUndefined()
        expect(yield* remote.refresh(entries, false)).toBe(false)
        if (error === "limited") {
          expect(yield* refresh).toBe(false)
          yield* TestClock.adjust("4 seconds")
        }
      }
      yield* refresh
      expect(yield* cached).toMatchObject([{ state: "known", remaining: 0, successfulAt: 5000 }])
      expect(replies).toHaveLength(0)
    }).pipe(Effect.provide(layer(http)))
  }),
)

it.effect("Copilot device caches separate tenants and seats without assuming a shared budget", () =>
  Effect.gen(function* () {
    const calls: string[] = []
    const http = HttpClient.make((request) => {
      const host = new URL(request.url).hostname
      calls.push(host)
      const remaining = host === "api.b.ghe.com" ? 9 : request.headers.authorization === "Bearer private-second" ? 7 : 0
      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          Response.json({
            copilot_plan: "enterprise",
            token_based_billing: true,
            quota_snapshots: { premium_interactions: { entitlement: 100, quota_remaining: remaining } },
          }),
        ),
      )
    })
    yield* Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const identify = yield* UsageRegistry.Identity
      const entries = [
        login({ enterpriseUrl: "a.ghe.com" }),
        login({ enterpriseUrl: "b.ghe.com" }),
        login({ enterpriseUrl: "a.ghe.com" }, "private-second"),
      ].map((entry) => ({
        route: entry.route,
        connection: { ...entry.connection, ...identify(entry.route) },
      }))
      yield* remote.refresh([...entries, entries[0]], false)
      const rows = yield* remote.cached(entries)
      expect(rows.size).toBe(3)
      expect(calls.toSorted()).toEqual(["api.a.ghe.com", "api.a.ghe.com", "api.b.ghe.com"])
      const activity = entries.map(({ connection }) => ({
        connection,
        measurements: rows.get(connection.id)!,
        requests: [],
      }))
      const snapshot = UsageMeasure.snapshot(activity, 0)
      expect(snapshot.pools).toEqual([])
      expect(snapshot.activity.map((row) => row.measurements[0].remaining)).toEqual([0, 9, 7])
      expect(JSON.stringify(snapshot)).not.toContain("ghe.com")
    }).pipe(Effect.provide(layer(http)))
  }),
)

it.effect("Copilot Enterprise refuses redirects and does not fall back to the public API", () =>
  Effect.gen(function* () {
    const calls: string[] = []
    const http = yield* HttpClient.HttpClient.pipe(
      Effect.provide(
        LayerNode.compile(LayerNodePlatform.httpClient, {
          replacements: [
            LayerNodePlatform.httpFetch.replace(
              LayerNodePlatform.fetchLayer(async (url, init) => {
                calls.push(url instanceof Request ? url.url : String(url))
                expect(init?.redirect).toBe("manual")
                expect(init?.credentials).toBe("omit")
                if (calls.length === 1) return Response.redirect(CopilotUsage.source.endpoint, 302)
                return Response.json({ quota_snapshots: { chat: { percent_remaining: 90 } } }, { status: 403 })
              }),
            ),
          ],
        }),
      ),
    )
    yield* Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const identify = yield* UsageRegistry.Identity
      const entry = login({ enterpriseUrl: "demo.ghe.com" })
      const connection = { ...entry.connection, ...identify(entry.route) }
      const entries = [{ ...entry, connection }]
      for (const error of ["unavailable", "permission"]) {
        expect(yield* remote.refresh(entries, true)).toBe(true)
        expect((yield* remote.cached(entries)).get(connection.id)).toMatchObject([{ resource: "access", error }])
        expect(yield* remote.refresh(entries, false)).toBe(false)
      }
      expect(calls).toEqual(Array(2).fill("https://api.demo.ghe.com/copilot_internal/user"))
    }).pipe(Effect.provide(layer(http)))
  }),
)

it.effect("Copilot Enterprise separates unlimited completions from consumed AI credits", () =>
  Effect.gen(function* () {
    const entry = login({ enterpriseUrl: "private-company.ghe.com" })
    entry.route.model = { settings: { baseURL: "https://copilot-api.private-company.ghe.com/v1" } }
    const http = HttpClient.make((request) => {
      expect(request.url).toBe("https://api.private-company.ghe.com/copilot_internal/user")
      expect(request.headers.authorization).toBe("Bearer private-device")
      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          Response.json({
            copilot_plan: "enterprise",
            token_based_billing: true,
            quota_reset_date_utc: "2027-01-01T00:00:00Z",
            quota_snapshots: {
              completions: { unlimited: true, credits_used: 99 },
              premium_interactions: { unlimited: true, has_quota: true, credits_used: "2.25", percent_remaining: 100 },
            },
          }),
        ),
      )
    })
    const rows = yield* UsageSource.read(http, entry, CopilotUsage.forRoute(entry.route))
    expect(rows).toMatchObject([
      { meter: "completions", unit: "requests", state: "unlimited" },
      { meter: "premium", unit: "credits", state: "unlimited", plan: "Enterprise" },
      { meter: "premium", resource: "spend", unit: "credits", used: 2.25, resetsAt: Date.UTC(2027, 0, 1) },
    ])
    expect(JSON.stringify(rows)).not.toContain("private")
  }),
)

test("Copilot Enterprise only trusts device tenant metadata and rejects cross-tenant reuse", () => {
  const first = login({ enterpriseUrl: "company.ghe.com" })
  const second = login({ enterpriseUrl: "other.ghe.com" })
  const source = CopilotUsage.forRoute(first.route)
  expect(source.endpoint).toBe("https://api.company.ghe.com/copilot_internal/user")
  expect(UsageSource.accepts(source, second.route)).toBe(false)
  for (const tenant of [
    "example.com",
    "company.ghe.com.invalid",
    "a.b.ghe.com",
    "ghe.com",
    "demo@company.ghe.com",
    "company.ghe.com/other",
    "company.ghe.com:80",
  ]) {
    const { route } = login({ enterpriseUrl: tenant })
    expect(UsageSource.accepts(CopilotUsage.forRoute(route), route)).toBe(false)
  }
  first.route.model = { settings: { baseURL: "https://copilot-api.other.ghe.com/v1" } }
  expect(UsageSource.accepts(source, first.route)).toBe(false)
})

test("Copilot legacy Free and premium requests never become AI credits by inference", () => {
  const body = {
    access_type_sku: "free_limited_copilot",
    monthly_quotas: { chat: 50, completions: 1000 },
    limited_user_quotas: { chat: 0, completions: 250 },
    quota_reset_date: "2027-01-01",
    quota_snapshots: {
      premium_interactions: {
        entitlement: 100,
        remaining: 40,
        percent_remaining: 40,
        overage_permitted: true,
        overage_count: 1.5,
      },
    },
  }
  expect(CopilotUsage.decode(body)).toMatchObject([
    { meter: "chat", plan: "Free", unit: "requests", remaining: 0, resetsAt: undefined },
    { meter: "completions", remaining: 250 },
    { meter: "premium", unit: "percent", remaining: 40 },
  ])
  expect(CopilotUsage.decode({ ...body, token_based_billing: false }).slice(2)).toMatchObject([
    { meter: "premium", unit: "requests", remaining: 40, limit: 100 },
    { meter: "premium", unit: "percent", remaining: 40 },
    { meter: "overage", unit: "requests", used: 1.5 },
  ])
})

test("Copilot personal unlimited does not restore an exhausted pool or fabricate a denominator", () => {
  const rows = CopilotUsage.decode({
    copilot_plan: "enterprise",
    token_based_billing: true,
    quota_snapshots: {
      chat: { unlimited: true, has_quota: false, percent_remaining: 100 },
      completions: { entitlement: 0, percent_remaining: 0 },
      premium_interactions: { entitlement: "-1", has_quota: true, credits_used: "18.25", percent_remaining: 100 },
    },
  })
  expect(rows).toMatchObject([
    { meter: "chat", resource: "access", error: "limited" },
    { meter: "premium", state: "unlimited" },
    { meter: "premium", resource: "spend", used: 18.25, unit: "credits" },
  ])
  expect(rows.every((row) => row.limit === undefined && row.remaining === undefined)).toBe(true)
})

test("Copilot header rem is a percentage, with independent session and weekly expiry", () => {
  const now = Date.UTC(2026, 11, 15)
  const rows = CopilotUsage.headers(
    "device",
    {
      "x-quota-snapshot-premium_models": "ent=4000&rem=63.5",
      "x-quota-snapshot-premium_interactions": "ent=4000&rem=61",
      "x-quota-snapshot-chat": "rem=0junk&rst=invalid",
      "x-usage-ratelimit-session": "rem=0&rst=2026-12-15T00%3A00%3A03Z",
      "x-usage-ratelimit-weekly": "rem=10&rst=2026-12-20T00%3A00%3A00Z",
    },
    now,
  )
  expect(UsageMeasure.reconcile(rows, now + 3000)).toMatchObject([
    { meter: "premium", remaining: 63.5, unit: "percent", limit: 100, resetsAt: undefined },
    { meter: "session", remaining: 0, state: "stale", resetsAt: now + 3000 },
    { meter: "weekly", remaining: 10, state: "known", window: { type: "period", durationMs: 604800000 } },
  ])
  expect(CopilotUsage.headers("device", { "x-quota-snapshot-chat": "ent=100&rst=bad" }, now)).toEqual([])
})

test("Copilot rejects unrelated credentials even when a model uses the public host", () => {
  const { route } = login()
  expect(UsageSource.accepts(CopilotUsage.source, { ...route, credential: undefined })).toBe(false)
  expect(UsageSource.accepts(CopilotUsage.source, { ...route, model: { headers: { authorization: "private" } } })).toBe(
    false,
  )
  expect(UsageSource.accepts(CopilotUsage.source, { ...route, integrationID: Integration.ID.make("openai") })).toBe(
    false,
  )
})

it.effect("Copilot public device uses the GitHub grant, never an Enterprise or gateway credential", () =>
  Effect.gen(function* () {
    const calls: string[] = []
    const http = HttpClient.make((request) => {
      calls.push(request.url)
      expect(request.headers.authorization).toBe("Bearer private-device")
      expect(request.headers["x-github-api-version"]).toBe("2025-04-01")
      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          Response.json({
            copilot_plan: "individual_pro",
            token_based_billing: true,
            quota_snapshots: {
              premium_interactions: {
                entitlement: "4000",
                quota_remaining: 2500.5,
                has_quota: false,
                credits_used: 8000,
              },
            },
            login: "private-name",
          }),
        ),
      )
    })
    const read = (entry: UsageRegistry.Entry) => UsageSource.read(http, entry, CopilotUsage.source)
    const custom = login()
    custom.route.model = { settings: { baseURL: "https://api.githubcopilot.com.invalid" } }
    for (const entry of [
      custom,
      login({ enterpriseUrl: "company.ghe.com" }),
      login({ apiEndpoint: "https://proxy.invalid" }),
    ])
      expect(yield* read(entry)).toEqual([])
    const rows = yield* read(login({ apiEndpoint: "https://api.individual.githubcopilot.com" }))
    expect(rows).toMatchObject([{ plan: "Pro+", meter: "premium", unit: "credits", remaining: 2500.5, limit: 4000 }])
    expect(rows[0].used).toBeUndefined()
    expect(JSON.stringify(rows)).not.toContain("private")
    expect(calls).toEqual(["https://api.github.com/copilot_internal/user"])
  }),
)
