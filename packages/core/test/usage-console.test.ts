import { expect } from "bun:test"
import { Integration } from "@opencode/core/integration"
import { Provider } from "@opencode/core/provider"
import { ConsoleUsage } from "@opencode/core/usage/console"
import { UsageMeasure } from "@opencode/core/usage/measure"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { UsageRemote } from "@opencode/core/usage/remote"
import { UsageSubscriptions } from "@opencode/core/usage/subscriptions"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { usageApi } from "./fixture/usage-api"
import { it } from "./lib/effect"

const integrationID = Integration.ID.make("opencode")
const policy = {
  ruleID: "private-rule",
  scope: "each",
  per: "set",
  coverage: "all",
  models: [],
  vendors: [],
  picked: false,
  shared: false,
  limitDollars: 20,
  spentDollars: 8,
  resetsAt: "2027-01-01T00:00:00Z",
}
const usage = { usage: { weekly: { status: "ok", percent: 35 } } }
const login = Effect.fn(function* (orgID: string, userID = "demo", server?: string, service = false) {
  const identify = yield* UsageRegistry.Identity
  const metadata = { orgID, userID, server }
  const credential = service
    ? { type: "key" as const, key: userID, metadata }
    : {
        type: "oauth" as const,
        methodID: Integration.MethodID.make("device"),
        access: userID,
        refresh: "fixture",
        expires: 3600000,
        metadata,
      }
  const route = { ...zen(), credential }
  return {
    route,
    connection: {
      ...identify(route),
      name: "Console",
      integrationID,
      method: credential.type,
      active: false,
      needsAuth: false,
    },
  }
})

it.effect("Console service keys isolate Go windows, rotation and retries by workspace", () => {
  const calls: string[] = []
  const layer = usageApi((url, auth, headers) => {
    calls.push(url)
    if (headers["x-opencode-org-id"] === "b") return new Response(null, { status: 403 })
    if (auth === "Bearer second") return new Response(null, { status: 429, headers: { "retry-after": "3" } })
    return Response.json({
      usage: {
        rolling: { status: "ok", percent: 10 },
        weekly: { status: "ok", percent: 30 },
        monthly: { status: "rate-limited", percent: 100 },
      },
    })
  })
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entries = [
      yield* login("a", "first", undefined, true),
      yield* login("b", "first", undefined, true),
      yield* login("a", "second", undefined, true),
    ]
    yield* remote.refresh(entries, false)
    expect(calls).toEqual(Array(3).fill("https://opencode.ai/zen/go/v1/usage"))
    const cache = yield* remote.cached(entries)
    expect(cache.size).toBe(3)
    const [a, b, c] = entries.map((entry) => cache.get(entry.connection.id)!)
    expect(a.map((row) => row.remaining)).toEqual([90, 70, 0])
    expect(b).toMatchObject([{ error: "permission" }])
    expect(c).toMatchObject([{ error: "limited", retryAt: 3000 }])
    const cards = entries.map(({ connection, route }) => {
      const current = { ...connection, active: true }
      const snapshot = UsageMeasure.snapshot(
        [{ connection: current, measurements: cache.get(connection.id)!, requests: [] }],
        0,
      )
      return UsageSubscriptions.list(snapshot, [{ connection: current, route }])
    })
    expect(cards[0]).toMatchObject([
      {
        providerID: "opencode-go",
        stale: false,
        billing: "subscription",
        windows: [{ rowID: "rolling" }, { rowID: "weekly" }, { rowID: "monthly", remainingPercent: 0 }],
      },
    ])
    expect(cards[1]).toEqual([])
    expect(cards[2]).toMatchObject([{ providerID: "opencode-go", stale: true, retryAt: 3000 }])
    expect(yield* remote.refresh([entries[2]], true)).toBe(false)
  }).pipe(Effect.provide(layer))
})

it.effect("Console failures stay independent and expired grants make no requests", () => {
  const calls: string[] = []
  const layer = usageApi((url, auth, headers) => {
    calls.push(url)
    if (auth === "Bearer service") {
      expect(headers["x-opencode-org-id"]).toBe("team")
      return Response.json(usage)
    }
    if (auth === "Bearer denied") return new Response(null, { status: 403 })
    return url.endsWith("budgets") ? Response.json([policy]) : Response.json({ error: "unknown" })
  })
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entries = [
      yield* login("team", "service", undefined, true),
      yield* login("team", "denied"),
      yield* login("team", "partial"),
    ]
    const expired = yield* login("team", "expired")
    const credential = expired.route.credential
    if (credential.type !== "oauth") throw new Error("Expected device grant")
    entries.push({ ...expired, route: { ...expired.route, credential: { ...credential, expires: 1 } } })
    yield* TestClock.adjust(1)
    yield* remote.refresh(entries, false)
    expect(calls).toHaveLength(13)
    const cache = yield* remote.cached(entries)
    const rows = UsageMeasure.snapshot(
      entries.map(({ connection }) => ({
        connection,
        requests: [],
        measurements: cache.get(connection.id)!,
      })),
      0,
    ).activity
    expect(rows[0].measurements).toMatchObject([{ resource: "quota", remaining: 65 }])
    expect(rows[1].measurements.map((r) => r.plan).sort()).toEqual(["OpenCode Console", "OpenCode Go", "OpenCode Zen"])
    expect(rows[1].measurements.every((r) => r.error === "permission")).toBe(true)
    expect(rows[2].measurements.find((r) => r.resource === "budget")?.remaining).toBe(12)
    expect(rows[2].measurements.find((r) => r.plan === "OpenCode Go")?.error).toBe("invalid")
    expect(rows[3].measurements.map((r) => r.error)).toEqual(["auth", "auth", "auth"])
    expect(yield* remote.refresh(entries, false)).toBe(false)
  }).pipe(Effect.provide(layer))
})

it.effect("Console counts a workspace rule once but keeps personal budgets and organizations separate", () => {
  const layer = usageApi((url) =>
    Response.json(
      url.endsWith("budgets") ? [policy, { ...policy, scope: "combined", shared: true, ruleID: "shared" }] : usage,
    ),
  )
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const identify = yield* UsageRegistry.Identity
    const entries = [yield* login("a", "one"), yield* login("a", "two"), yield* login("b", "one")]
    const route = { ...entries[0].route, model: { headers: { "X-Org-ID": "b" } } }
    const override = { route, connection: { ...entries[0].connection, ...identify(route) } }
    expect(override.connection.id).not.toBe(entries[0].connection.id)
    expect(yield* remote.refresh([override], true)).toBe(false)
    yield* remote.refresh(entries, false)
    const cache = yield* remote.cached(entries)
    const data = UsageMeasure.snapshot(
      entries.map(({ connection }) => ({
        connection,
        requests: [],
        measurements: cache.get(connection.id)!,
      })),
      0,
    )
    expect(data.pools.map((p) => p.connections.length)).toEqual([2, 1])
    expect(data.pools[0].measurements).toMatchObject([{ remaining: 12 }])
    const personal = data.activity.map((row) => row.measurements.find((r) => r.resource === "budget")!.scope.id)
    expect(new Set(personal).size).toBe(3)
  }).pipe(Effect.provide(layer))
})

it.effect("Console does not fill missing model spend with the set maximum or retain removed rules", () => {
  const model = { providerID: "opencode", modelID: "demo", name: "Demo" }
  const rules = [
    { ruleID: "broken" },
    {
      ...policy,
      per: "model",
      coverage: "models",
      models: [
        { ...model, spentDollars: 21 },
        { ...model, modelID: "other" },
      ],
      resetsAt: "1970-01-01T00:00:02Z",
    },
  ]
  const replies = [rules, []]
  const layer = usageApi((url) => Response.json(url.endsWith("budgets") ? replies.shift() : usage))
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entry = yield* login("workspace")
    const refresh = remote.refresh([entry], false)
    const read = remote.cached([entry]).pipe(Effect.map((cache) => cache.get(entry.connection.id)!))
    yield* refresh
    const rows = (yield* read).filter((r) => r.resource === "budget")
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ scope: { modelID: "demo" }, remaining: -1, blocked: true, freshUntil: 2000 })
    expect(rows[1].used).toBeUndefined()
    expect(rows[1].remaining).toBeUndefined()
    yield* TestClock.adjust(2000)
    expect(yield* refresh).toBe(true)
    expect((yield* read).filter((row) => row.plan !== "OpenCode Zen")).toMatchObject([
      { resource: "quota", remaining: 65 },
    ])
    expect(yield* refresh).toBe(false)
  }).pipe(Effect.provide(layer))
})

it.effect("Console sends only the selected organization to the corresponding endpoint", () => {
  const calls: string[][] = []
  const layer = usageApi((url, auth, headers) => {
    calls.push([url, auth, headers["x-org-id"] ?? "", headers["x-opencode-org-id"] ?? ""])
    if (url.endsWith("/status")) return Response.json({ balanceMicroCents: "-150000000" })
    if (url.endsWith("/account")) return Response.json({ creditLimitMicroCents: 0 })
    if (url.endsWith("/auto-recharge")) return Response.json({ enabled: false })
    if (url.endsWith("/cost-by-day"))
      return Response.json([
        { date: "1969-12-31", totalCostMicroCents: 999999999 },
        { date: "1970-01-01", totalCostMicroCents: "15000000" },
        { date: "1970-01-02", totalCostMicroCents: 25000000 },
      ])
    return Response.json(url.endsWith("budgets") ? [policy] : usage)
  })
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const selected = yield* login("private-org")
    const entries = [selected, yield* login("other", "hidden", "https://example.invalid"), yield* login("bad\norg")]
    yield* remote.refresh(entries, false)
    expect(calls.sort()).toEqual([
      ["https://opencode.ai/console/api/billing/account", "Bearer demo", "private-org", ""],
      ["https://opencode.ai/console/api/billing/auto-recharge", "Bearer demo", "private-org", ""],
      ["https://opencode.ai/console/api/billing/status", "Bearer demo", "private-org", ""],
      ["https://opencode.ai/console/api/policies/current-budgets", "Bearer demo", "private-org", ""],
      ["https://opencode.ai/console/api/usage/cost-by-day", "Bearer demo", "private-org", ""],
      ["https://opencode.ai/zen/go/v1/usage", "Bearer demo", "", "private-org"],
    ])
    const measurements = (yield* remote.cached(entries)).get(selected.connection.id)!
    const values = UsageMeasure.snapshot([{ connection: selected.connection, requests: [], measurements }], 0)
      .activity[0].measurements
    expect(values.find((v) => v.resource === "budget")).toMatchObject({ currency: "USD", remaining: 12, used: 8 })
    expect(values.find((v) => v.resource === "quota")).toMatchObject({ remaining: 65 })
    expect(values.find((v) => v.resource === "balance" && !v.meter)?.remaining).toBe(-1.5)
    expect(values.find((v) => v.meter === "creditLine")?.limit).toBe(0)
    expect(values.find((v) => v.plan === "OpenCode Zen" && v.resource === "access")?.autoRecharge).toBe(false)
    expect(values.find((v) => v.resource === "spend")).toMatchObject({
      used: 0.4,
      window: { type: "fixed", start: 0, end: 2678400000 },
    })
    expect(JSON.stringify(values)).not.toContain("private")
  }).pipe(Effect.provide(layer))
})
function zen(baseURL = ConsoleUsage.bases[0]): UsageRegistry.Route {
  return {
    integrationID,
    provider: {
      ...Provider.Info.empty(Provider.ID.opencode),
      package: "@opencode/ai/providers/openai-compatible",
      settings: { baseURL },
    },
  }
}

it.effect("Console keys and grants do not cross organizations or servers", () =>
  Effect.gen(function* () {
    const identify = yield* UsageRegistry.Identity
    for (const auth of [
      { type: "key" as const, key: "fixture" },
      {
        type: "oauth" as const,
        methodID: Integration.MethodID.make("device"),
        access: "fixture",
        refresh: "demo",
        expires: 0,
      },
    ]) {
      const id = (orgID: string, server?: string) =>
        identify({ ...zen(), credential: { ...auth, metadata: { orgID, server } } }).id
      expect(id("a")).not.toBe(id("b"))
      expect(id("a")).not.toBe(id("a", "https://private.invalid/console"))
      expect(id("a")).toBe(id("a", "https://console.opencode.ai"))
    }
  }).pipe(Effect.provide(usageApi(() => Response.json({})))),
)

it.effect("Zen public aliases share local usage but never query workspace APIs", () =>
  Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const identify = yield* UsageRegistry.Identity
    const entries = ConsoleUsage.bases.map((baseURL) => {
      const route = zen(baseURL)
      const provider = { ...route.provider!, settings: { baseURL, apiKey: "public" } }
      const identity = identify({ ...route, provider })
      return {
        route: { ...route, provider },
        connection: {
          ...identity,
          name: "Zen",
          integrationID,
          method: "keyless" as const,
          active: true,
          needsAuth: false,
        },
      }
    })
    expect(new Set(entries.map((entry) => entry.connection.id)).size).toBe(1)
    expect(identify({ ...zen(), credential: { type: "key", key: "private" } }).id).not.toBe(entries[0].connection.id)
    expect(yield* remote.refresh(entries, true)).toBe(false)
  }).pipe(Effect.provide(usageApi(() => Response.json({})))),
)

it.effect("Zen protocol changes keep one key and exclude foreign endpoints", () => {
  const calls: string[] = []
  const layer = usageApi((url) => {
    calls.push(url)
    return Response.json({})
  })
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const identify = yield* UsageRegistry.Identity
    const entry = (base: string, key: string) => {
      const route = { ...zen(base), credential: { type: "key" as const, key } }
      return {
        route,
        connection: {
          ...identify(route),
          integrationID,
          name: "Zen",
          active: true,
          needsAuth: false,
          method: "key" as const,
        },
      }
    }
    const rows = ConsoleUsage.bases.map((base) => entry(base, "fixture"))
    expect(new Set(rows.map((row) => row.connection.id)).size).toBe(1)
    const second = entry(ConsoleUsage.bases[0], "other")
    const gateway = entry("https://proxy.invalid", "fixture")
    expect(new Set([rows[0], second, gateway].map((row) => row.connection.id)).size).toBe(3)
    expect(yield* remote.refresh([...rows, second, gateway], true)).toBe(false)
    expect(calls).toEqual([])
  }).pipe(Effect.provide(layer))
})
