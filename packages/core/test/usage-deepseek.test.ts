import { expect } from "bun:test"
import { UsageRemote } from "@opencode/core/usage/remote"
import { UsageMeasure } from "@opencode/core/usage/measure"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { apiEntry, usageApi } from "./fixture/usage-api"
import { it } from "./lib/effect"

const base = "https://api.deepseek.com"
const entry = (key: string) => apiEntry("deepseek", key, base)

it.effect("DeepSeek keeps last known money until a valid zero replaces it", () => {
  const balance = (value: string) => Response.json({ balance_infos: [{ currency: "CNY", total_balance: value }] })
  const replies = [
    balance("2"),
    new Response(null, { status: 401 }),
    balance("invalid"),
    new Response(null, { status: 429, headers: { "retry-after": "3" } }),
    balance("0"),
  ]
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const a = yield* entry("fixture")
    const refresh = remote.refresh([a], true)
    const rows = remote.cached([a]).pipe(Effect.map((cache) => cache.get(a.connection.id)!))
    yield* refresh
    for (const error of ["auth", "invalid", "limited"]) {
      yield* refresh
      expect((yield* rows).find((row) => row.resource === "balance")).toMatchObject({
        state: "stale",
        remaining: 2,
        error,
      })
      expect(yield* remote.refresh([a], false)).toBe(false)
    }
    expect(yield* refresh).toBe(false)
    yield* TestClock.adjust("3 seconds")
    yield* refresh
    expect(yield* rows).toMatchObject([{ state: "known", remaining: 0 }])
  }).pipe(Effect.provide(usageApi(() => replies.shift()!)))
})

it.effect("DeepSeek uses the exact key and excludes custom gateways", () => {
  const calls: string[] = []
  const layer = usageApi((url, auth) => {
    calls.push(url)
    const first = auth === "Bearer secret-a"
    return Response.json({
      is_available: !first,
      balance_infos: [{ currency: "USD", total_balance: first ? "-1" : "2" }],
    })
  })
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const a = yield* entry("secret-a")
    const b = yield* entry("secret-b")
    const proxy = yield* apiEntry("deepseek", "secret-c", "https://api.deepseek.com.invalid")
    yield* remote.refresh([a, b, proxy], false)
    const cache = yield* remote.cached([a, b, proxy])
    expect(calls).toEqual(Array(2).fill(`${base}/user/balance`))
    expect(cache.has(proxy.connection.id)).toBe(false)
    expect(cache.get(a.connection.id)).toMatchObject([{ blocked: true }, { remaining: -1 }])
    expect(cache.get(b.connection.id)).toMatchObject([{ blocked: false }, { remaining: 2 }])
    expect(JSON.stringify([...cache])).not.toContain("secret")
  }).pipe(Effect.provide(layer))
})

it.effect("DeepSeek keeps currencies, grants and deposits distinct even when a total is missing", () =>
  Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const account = yield* entry("fixture")
    yield* remote.refresh([account], false)
    const rows = (yield* remote.cached([account])).get(account.connection.id)!
    expect(UsageMeasure.reconcile(rows, 0)).toMatchObject([
      { resource: "access", blocked: false },
      { meter: "account", currency: "CNY", remaining: 110 },
      { meter: "granted", currency: "CNY", remaining: 10 },
      { meter: "toppedUp", currency: "CNY", remaining: 100 },
      { meter: "granted", currency: "USD", remaining: 0 },
      { meter: "toppedUp", currency: "USD", remaining: 0.001 },
    ])
  }).pipe(
    Effect.provide(
      usageApi(() =>
        Response.json({
          is_available: true,
          balance_infos: [
            { currency: "CNY", total_balance: "110.00", granted_balance: "10.00", topped_up_balance: "100.00" },
            { currency: "USD", total_balance: "0abc", granted_balance: "0", topped_up_balance: "0.001" },
            { currency: "XYZ", total_balance: "1000" },
            null,
          ],
        }),
      ),
    ),
  ),
)
