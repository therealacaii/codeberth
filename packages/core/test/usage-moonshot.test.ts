import { expect, test } from "bun:test"
import { MoonshotUsage } from "@opencode/core/usage/moonshot"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { UsageRemote } from "@opencode/core/usage/remote"
import { Effect } from "effect"
import { apiEntry, usageApi } from "./fixture/usage-api"
import { it } from "./lib/effect"

const routes = [
  ["moonshotai", "https://api.moonshot.ai/v1", "USD"],
  ["moonshotai-cn", "https://api.moonshot.cn/v1", "CNY"],
  ["kimi-code-plan-global", "https://api.kimi.ai/coding/v1", undefined],
  ["kimi-code-plan-cn", "https://api.kimi.com/coding/v1", undefined],
] as const
const account = {
  code: 0,
  status: true,
  data: { available_balance: 49.58894, voucher_balance: 46.58893, cash_balance: 3.00001 },
}
const plan = {
  usage: { limit: "200", used: "30" },
  limits: [{ window: { duration: 300, timeUnit: "MINUTE" }, detail: { limit: 50, remaining: 20 } }],
}
test("Moonshot keeps cash debt and vouchers independent even with missing available balance", () => {
  const data = { cash_balance: -5, voucher_balance: 7 }
  for (const currency of ["USD", "CNY"] as const) {
    expect(MoonshotUsage.balance({ ...account, data }, currency)).toMatchObject([
      { meter: "voucher", remaining: 7 },
      { meter: "cash", remaining: -5 },
    ])
    expect(MoonshotUsage.balance({ ...account, data: { ...data, available_balance: 7 } }, currency)[0]).toMatchObject({
      remaining: 7,
      blocked: false,
    })
    expect(
      MoonshotUsage.balance({ ...account, data: { available_balance: 0, voucher_balance: -1 } }, currency),
    ).toMatchObject([{ remaining: 0, blocked: true }])
    expect(MoonshotUsage.balance({ ...account, code: 1 }, currency)).toEqual([])
  }
})
test("Kimi Code uses explicit periods and skips contradictory or unknown amounts", () => {
  const rows = MoonshotUsage.quota(
    {
      usage: { title: "Monthly quota", limit: 200, remaining: 20, resetAt: "2027-01-01T00:00:00Z" },
      limits: [
        { duration: 7, timeUnit: "TIME_UNIT_DAY", limit: 20, used: 22, reset_in: 2 },
        { duration: 2, timeUnit: "MILLISECOND", limit: 3, remaining: 3, name: "private-label" },
        { limit: 0, remaining: 0 },
        { limit: 4, used: 3, remaining: 4 },
        { limit: 100 },
      ],
    },
    1000,
    "fixture",
  )
  expect(rows).toMatchObject([
    { meter: "monthly", remaining: 10, resetsAt: Date.UTC(2027, 0, 1) },
    { window: { durationMs: 604800000 }, blocked: true, resetsAt: 3000 },
    { remaining: 100, window: { type: "unknown" } },
  ])
  expect(JSON.stringify(rows)).not.toContain("private-label")
})
const login = Effect.fn(function* (name: string, base: string, key: string) {
  const entry = yield* apiEntry(name, key, base)
  const route = {
    ...entry.route,
    provider: { ...entry.route.provider!, package: "@opencode/ai/providers/moonshot/chat" },
  }
  const identify = yield* UsageRegistry.Identity
  return { route, connection: { ...entry.connection, ...identify(route) } }
})

it.effect("Moonshot and Kimi isolate credentials across regions and key rotation", () => {
  const layer = usageApi((url, auth) => {
    const n = auth === "Bearer new" ? 40 : 20
    return Response.json(
      url.endsWith("balance") ? { ...account, data: { available_balance: n } } : { usage: { limit: 100, used: n } },
    )
  })
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entries: UsageRegistry.Entry[] = []
    for (const [name, base] of routes) entries.push(yield* login(name, base, "old"), yield* login(name, base, "new"))
    yield* remote.refresh(entries, false)
    const cache = yield* remote.cached(entries)
    expect(cache.size).toBe(8)
    expect(entries.map((entry) => cache.get(entry.connection.id)?.[0].remaining)).toEqual([
      20, 40, 20, 40, 80, 60, 80, 60,
    ])
    expect(yield* remote.refresh(entries, false)).toBe(false)
  }).pipe(Effect.provide(layer))
})
for (const [name, base, currency] of routes) {
  it.effect(`${name} retains last good values independently on credential and format errors`, () => {
    const body = currency ? account : plan
    const replies = [
      Response.json(body),
      new Response(null, { status: 401 }),
      Response.json({ error: { code: "unexpected" } }),
      Response.json(body),
    ]
    return Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const entry = yield* login(name, base, "demo")
      const refresh = remote.refresh([entry], true)
      const read = remote.cached([entry]).pipe(Effect.map((cache) => cache.get(entry.connection.id)!))
      yield* refresh
      const values = yield* read
      for (const error of ["auth", "invalid"] as const) {
        yield* refresh
        const [issue, ...stale] = yield* read
        expect(issue.error).toBe(error)
        expect(stale.map((row) => [row.state, row.remaining])).toEqual(values.map((row) => ["stale", row.remaining]))
      }
      yield* refresh
      expect(yield* read).toEqual(values)
    }).pipe(Effect.provide(usageApi(() => replies.shift()!)))
  })
  it.effect(`${name} uses the selected regional endpoint and credential only`, () => {
    const calls: string[][] = []
    const layer = usageApi((url, auth) => {
      calls.push([url, auth])
      return Response.json(currency ? account : plan)
    })
    return Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const target = yield* login(name, base, "demo")
      const env: UsageRegistry.Entry = {
        connection: { ...target.connection, method: "env" },
        route: { ...target.route, connection: { type: "env", name: currency ? "MOONSHOT_API_KEY" : "KIMI_API_KEY" } },
      }
      const others = yield* Effect.forEach(
        routes.filter((row) => row[1] !== base),
        (row) => login(name, row[1], "other"),
      )
      expect(yield* remote.refresh([env, ...others], true)).toBe(false)
      const identify = yield* UsageRegistry.Identity
      const regional = { ...env, connection: { ...env.connection, ...identify(env.route) } }
      const url = `${base}/chat/completions`
      expect(remote.prepareRegion(env.route, url, { authorization: "Bearer other" })).toBeUndefined()
      expect(remote.prepareRegion(env.route, `${url}/other`, { authorization: "Bearer demo" })).toBeUndefined()
      const confirm = remote.prepareRegion(env.route, url, { authorization: "Bearer demo" })
      expect(yield* remote.refresh([regional], true)).toBe(false)
      confirm?.()
      expect(yield* remote.refresh([regional], true)).toBe(true)
      expect(calls.pop()).toEqual([base + (currency ? "/users/me/balance" : "/usages"), "Bearer demo"])
      yield* remote.refresh([target], false)
      expect(calls).toEqual([[base + (currency ? "/users/me/balance" : "/usages"), "Bearer demo"]])
      const rows = (yield* remote.cached([target])).get(target.connection.id)!
      if (currency)
        expect(rows.map((row) => [row.currency, row.remaining])).toEqual([
          [currency, 49.58894],
          [currency, 46.58893],
          [currency, 3.00001],
        ])
      else
        expect(rows).toMatchObject([
          { remaining: 85, window: { type: "unknown" } },
          { remaining: 40, window: { type: "rolling", durationMs: 18000000 } },
        ])
    }).pipe(Effect.provide(layer))
  })
}
