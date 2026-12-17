import { expect } from "bun:test"
import { UsageRemote } from "@opencode/core/usage/remote"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { apiEntry, usageApi } from "./fixture/usage-api"
import { it } from "./lib/effect"

const cloud = (key: string) => apiEntry("xiaomi", key, "https://api.xiaomimimo.com/v1", "openai-compatible")
const plan = (region: string, key: string, host = region) =>
  apiEntry(`xiaomi-token-plan-${region}`, key, `https://token-plan-${host}.xiaomimimo.com/v1`, "openai-compatible")
const account = {
  object: "balance",
  is_available: true,
  balance_infos: [
    {
      currency: "CNY",
      total_available: "8.12",
      frozen_balance: "0.11",
      cash_balance: "2.00",
      gift_balance: "3.00",
      credit_limit: "10.00",
      credit_available: "3.12",
    },
  ],
}
const data = {
  object: "token_plan",
  auto_renew: false,
  period: { start_at: "2026-12-01 00:00:00", end_at: "2027-01-01 00:00:00" },
  quota: { total_credits: 1500, used_credits: 1501, remaining_credits: 0 },
}

it.effect("MiMo never guesses available funds or the end of a malformed billing period", () => {
  const replies = [
    Response.json({
      object: "balance",
      balance_infos: [{ currency: "USD", total_available: "11.00", cash_balance: "0.00", credit_limit: "-1.00" }],
    }),
    Response.json({
      ...data,
      auto_renew: true,
      period: { ...data.period, end_at: "2027-02-30 00:00:00" },
      quota: { used_credits: 5 },
    }),
    Response.json(data),
    Response.json(data),
  ]
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const read = Effect.fn(function* (entry: UsageRegistry.Entry) {
      yield* remote.refresh([entry], true)
      return (yield* remote.cached([entry])).get(entry.connection.id)!
    })
    expect(yield* read(yield* cloud("sk-demo"))).toMatchObject([{ meter: "cash", remaining: 0, currency: "USD" }])
    const entry = yield* plan("cn", "tp-demo")
    const [row] = yield* read(entry)
    expect(row).toMatchObject({ used: 5, window: { type: "unknown" } })
    expect(row.resetsAt).toBeUndefined()
    expect(row.limit).toBeUndefined()
    const end = Date.UTC(2027, 0, 1)
    yield* TestClock.setTime(end - 1000)
    expect(yield* read(entry)).toMatchObject([{ freshUntil: end }])
    yield* TestClock.adjust(1001)
    expect(yield* remote.refresh([entry], false)).toBe(true)
    expect(yield* remote.refresh([entry], false)).toBe(false)
    expect((yield* remote.cached([entry])).get(entry.connection.id)).toMatchObject([{ freshUntil: end }])
  }).pipe(Effect.provide(usageApi(() => replies.shift()!)))
})

for (const region of ["cloud", "cn", "sgp", "ams"]) {
  it.effect(`MiMo ${region} retains a stale reading across access failures`, () => {
    const payload = region === "cloud" ? account : data
    const replies = [
      Response.json(payload),
      new Response(null, { status: 401 }),
      new Response(null, { status: 403 }),
      Response.json({ object: "other" }),
      Response.json(payload),
    ]
    return Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const entry = yield* region === "cloud" ? cloud("sk-demo") : plan(region, "tp-demo")
      const read = remote.refresh([entry], true).pipe(
        Effect.andThen(remote.cached([entry])),
        Effect.map((cache) => cache.get(entry.connection.id)!),
      )
      yield* read
      for (const error of ["auth", "permission", "invalid"] as const) {
        const [issue, ...rows] = yield* read
        expect(issue.error).toBe(error)
        expect(rows.find((r) => r.remaining !== undefined)?.state).toBe("stale")
      }
      expect((yield* read).every((r) => !r.error && r.state === "known")).toBe(true)
    }).pipe(Effect.provide(usageApi(() => replies.shift()!)))
  })
}

it.effect("MiMo separates Cloud money from three Token Plan regions and rejects ambiguous credentials", () => {
  const calls: string[] = []
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const identify = yield* UsageRegistry.Identity
    const first = yield* plan("cn", "tp-demo")
    const route = { ...first.route, connection: { type: "env" as const, name: "XIAOMI_API_KEY" } }
    const env = { route, connection: { ...first.connection, ...identify(route) } }
    const entries = [yield* cloud("sk-demo"), first, yield* plan("sgp", "tp-demo"), yield* plan("ams", "tp-demo")]
    expect(
      yield* remote.refresh(
        [
          env,
          yield* cloud("tp-demo"),
          yield* plan("cn", "ttp-team"),
          yield* plan("sgp", "tp-other", "cn"),
          yield* plan("ams", "sk-demo"),
        ],
        true,
      ),
    ).toBe(false)
    for (const region of ["cn", "sgp", "ams"]) {
      const seats = [yield* plan(region, "ttp-first"), yield* plan(region, "ttp-second")]
      expect(seats[0].connection.id).not.toBe(seats[1].connection.id)
      expect(yield* remote.refresh(seats, true)).toBe(false)
      expect((yield* remote.cached(seats)).size).toBe(0)
    }
    remote.prepareRegion(route, "https://token-plan-cn.xiaomimimo.com/v1/chat/completions", {
      authorization: "Bearer tp-demo",
    })?.()
    expect(yield* remote.refresh([env], true)).toBe(true)
    expect(calls.pop()).toBe("https://token-plan-cn.xiaomimimo.com/v1/platform/token_plan Bearer tp-demo")
    yield* remote.refresh(entries, false)
    expect(calls.sort()).toEqual([
      "https://api.xiaomimimo.com/v1/platform/balance Bearer sk-demo",
      ...["ams", "cn", "sgp"].map(
        (region) => `https://token-plan-${region}.xiaomimimo.com/v1/platform/token_plan Bearer tp-demo`,
      ),
    ])
    const cache = yield* remote.cached(entries)
    expect(cache.size).toBe(4)
    expect(cache.get(entries[0].connection.id)).toMatchObject([
      { blocked: false },
      { meter: "account", remaining: 8.01, currency: "CNY" },
      { meter: "frozen", used: 0.11 },
      { meter: "cash", remaining: 2 },
      { meter: "granted", remaining: 3 },
      { meter: "creditLine", limit: 10, remaining: 3.12 },
    ])
    for (const entry of entries.slice(1)) {
      const rows = cache.get(entry.connection.id)!
      expect(rows).toMatchObject([
        {
          unit: "credits",
          remaining: 0,
          limit: 1500,
          used: 1501,
          window: { type: "fixed", start: Date.UTC(2026, 11, 1), end: Date.UTC(2027, 0, 1) },
        },
      ])
      expect(rows[0].resetsAt).toBeUndefined()
    }
    expect((yield* remote.cached([yield* cloud("sk-new"), yield* plan("cn", "tp-new")])).size).toBe(0)
  }).pipe(
    Effect.provide(
      usageApi((url, auth) => {
        calls.push(`${url} ${auth}`)
        return Response.json(url.endsWith("balance") ? account : data)
      }),
    ),
  )
})
