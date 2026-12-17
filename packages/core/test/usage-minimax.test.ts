import { expect, test } from "bun:test"
import { MiniMaxUsage } from "@opencode/core/usage/minimax"
import { UsageRemote } from "@opencode/core/usage/remote"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { UsageSource } from "@opencode/core/usage/source"
import { Effect } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { apiEntry, usageApi } from "./fixture/usage-api"
import { it } from "./lib/effect"

const general = {
  model_name: "general",
  current_interval_used_percent: "8%",
  current_interval_total_percent: "100%",
  current_interval_status: 1,
  end_time: 1796731215319,
  remains_time: 1553506,
  current_weekly_used_percent: "19%",
  current_weekly_total_percent: "100%",
  current_weekly_status: 1,
  weekly_end_time: 1797274352477,
  weekly_remains_time: 544690664,
}
const sample = { base_resp: { status_code: 0 }, model_remains: [general] }
test("MiniMax time fields are milliseconds and independent non-sliding windows", () => {
  const now = 1796729661813
  const decode = (changes: Record<string, unknown>) =>
    MiniMaxUsage.decode({ ...sample, model_remains: [{ ...general, ...changes }] }, now)
  expect(decode({})).toMatchObject([
    { remaining: 92, window: { type: "period", durationMs: 18000000 }, resetsAt: general.end_time },
    { remaining: 81, window: { type: "period", durationMs: 604800000 }, resetsAt: general.weekly_end_time },
  ])
  expect(decode({ current_interval_status: 3, current_weekly_status: 2, weekly_end_time: undefined })).toMatchObject([
    { state: "unlimited" },
    { blocked: true, remaining: 0, resetsAt: now + general.weekly_remains_time },
  ])
  expect(
    decode({ current_weekly_used_percent: "101%", current_interval_used_percent: "0%", end_time: 1796731215 }),
  ).toMatchObject([{ remaining: 100, resetsAt: now + general.remains_time }])
  expect(decode({ current_interval_used_percent: 8, current_weekly_status: 99 })).toEqual([])
  expect(decode({ model_name: "unknown" })).toEqual([])
  expect(MiniMaxUsage.decode({ ...sample, model_remains: [general, general] }, now)).toEqual([])
})
const login = Effect.fn(function* (region: string, key: string, plan = true, host = region) {
  const name = region === "cn" ? "minimax-cn" : "minimax"
  const entry = yield* apiEntry(plan ? `${name}-coding-plan` : name, key, `https://api.minimax.${host}/anthropic/v1`)
  const route = {
    ...entry.route,
    provider: { ...entry.route.provider!, package: "@opencode/ai/providers/minimax/messages" },
  }
  const identify = yield* UsageRegistry.Identity
  return { route, connection: { ...entry.connection, ...identify(route) } }
})

it.effect("MiniMax rotated plan keys and identical regional credentials never share quota", () => {
  const layer = usageApi((url, auth) => {
    const used = (url.includes(".cn/") ? 20 : 10) + (auth === "Bearer new" ? 1 : 0)
    return Response.json({ ...sample, model_remains: [{ ...general, current_interval_used_percent: `${used}%` }] })
  })
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entries = [
      yield* login("io", "old"),
      yield* login("io", "new"),
      yield* login("cn", "old"),
      yield* login("cn", "new"),
    ]
    yield* remote.refresh(entries, false)
    const cache = yield* remote.cached(entries)
    expect(entries.map((entry) => cache.get(entry.connection.id)?.[0].remaining)).toEqual([90, 89, 80, 79])
    expect(yield* remote.refresh(entries, false)).toBe(false)
  }).pipe(Effect.provide(layer))
})

test("MiniMax ambiguous legacy counters never imply exhaustion or a full allowance", () => {
  for (const count of [0, 228, 1500]) {
    const row = { model_name: "MiniMax-M*", current_interval_total_count: 1500, current_interval_usage_count: count }
    const [result] = MiniMaxUsage.decode({ ...sample, model_remains: [row] }, 0, { id: "test" })
    expect(result.limit).toBe(1500)
    expect(result.remaining).toBeUndefined()
    expect(result.used).toBeUndefined()
  }
})

it.effect("MiniMax skips legacy when polling was disabled or a successful response asks to wait", () =>
  Effect.gen(function* () {
    const target = yield* login("io", "sk-cp-demo")
    for (const wait of [false, true]) {
      const calls: string[] = []
      const http = HttpClient.make((request) =>
        Effect.sync(() => {
          calls.push(request.url)
          const response = Response.json(
            { ...sample, model_remains: [] },
            { headers: wait ? { "retry-after": "12" } : {} },
          )
          return HttpClientResponse.fromWeb(request, response)
        }),
      )
      const rows = yield* UsageSource.read(http, target, MiniMaxUsage.source("io"), 10000, () => wait)
      expect(calls).toHaveLength(1)
      if (wait) expect(rows[0].retryAt).toBe(12000)
    }
  }).pipe(Effect.provide(usageApi(() => new Response(null, { status: 500 })))),
)

for (const region of ["io", "cn"]) {
  it.effect(`MiniMax ${region} legacy windows stay with their model and never bypass an auth or rate error`, () => {
    const calls: string[] = []
    const model = {
      model_name: "MiniMax-M*",
      start_time: 1776355200000,
      end_time: 1776373200000,
      current_interval_total_count: 1500,
      current_interval_usage_count: 228,
      current_interval_remaining_percent: 15.2,
      current_weekly_total_count: 0,
      current_weekly_usage_count: 0,
    }
    const legacy = {
      base_resp: { status_code: 0 },
      model_remains: [
        model,
        {
          ...model,
          model_name: "speech-hd",
          current_interval_total_count: 100,
          current_interval_usage_count: 20,
          current_interval_remaining_percent: 80,
        },
        { ...model, model_name: "image-01", current_interval_remaining_percent: 38 },
      ],
    }
    const replies = [
      new Response(null, { status: 404 }),
      Response.json(legacy),
      Response.json({ ...legacy, model_remains: [] }),
      Response.json(legacy),
      ...[401, 403, 429].map((status) => new Response(null, { status })),
    ]
    return Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const target = yield* login(region, "sk-cp-demo")
      const read = remote.cached([target]).pipe(Effect.map((cache) => cache.get(target.connection.id)!))
      const refresh = remote.refresh([target], true)
      for (const trigger of ["404", "empty"]) {
        yield* refresh
        expect(yield* read, trigger).toMatchObject([
          { unit: "count", scope: { modelID: "MiniMax-M*" }, remaining: 228, used: 1272, resetsAt: model.end_time },
          { unit: "count", scope: { modelID: "speech-hd" }, remaining: 80, used: 20 },
          { unit: "percent", scope: { modelID: "image-01" }, remaining: 38 },
        ])
      }
      for (const error of ["auth", "permission", "limited"] as const) {
        yield* refresh
        expect((yield* read)[0].error).toBe(error)
      }
      const base = `https://api.minimax.${region}`
      const primary = base + "/backend/account/token_plan/remains_percent"
      const fallback = base + "/v1/token_plan/remains"
      expect(calls).toEqual([primary, fallback, primary, fallback, primary, primary, primary])
    }).pipe(
      Effect.provide(
        usageApi((url) => {
          calls.push(url)
          return replies.shift()!
        }),
      ),
    )
  })
  it.effect(`MiniMax ${region} wallet uses only a regional sk-api key and never sums its components`, () => {
    const calls: string[][] = []
    const currency = region === "io" ? "USD" : "CNY"
    const body = {
      base_resp: { status_code: 0 },
      available_amount: "-7.30",
      cash_balance: "0.00",
      voucher_balance: "5.00",
    }
    const replies = [
      body,
      { ...body, currency: "EUR" },
      { base_resp: { status_code: 1003 } },
      { ...body, available_amount: "0.00" },
    ]
    return Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const target = yield* login(region, "sk-api-demo", false)
      const other = region === "io" ? "cn" : "io"
      const entries = [
        target,
        yield* login(region, "sk-api-demo"),
        yield* login(region, "sk-api-demo", false, other),
        yield* login(region, "sk-cp-demo", false),
      ]
      yield* remote.refresh(entries, false)
      expect(yield* remote.refresh(entries, false)).toBe(false)
      expect(calls).toEqual([[`https://api.minimax.${region}/account/query_balance`, "Bearer sk-api-demo"]])
      const read = remote.cached([target]).pipe(Effect.map((cache) => cache.get(target.connection.id)!))
      expect(yield* read).toMatchObject([
        { meter: "account", currency, remaining: -7.3 },
        { meter: "cash", remaining: 0 },
        { meter: "voucher", remaining: 5 },
      ])
      for (const error of ["invalid", "permission"] as const) {
        yield* remote.refresh([target], true)
        expect((yield* read)[0].error).toBe(error)
      }
      yield* remote.refresh([target], true)
      expect((yield* read)[0]).toMatchObject({ state: "known", remaining: 0 })
    }).pipe(
      Effect.provide(
        usageApi((url, auth) => {
          calls.push([url, auth])
          return Response.json(replies.shift())
        }),
      ),
    )
  })
  it.effect(`MiniMax ${region} classifies application errors inside HTTP success`, () => {
    const replies = [
      sample,
      { base_resp: { status_code: 1016 } },
      { base_resp: { status_code: 1003 } },
      { base_resp: { status_code: 0 }, model_remains: [{ current_interval_usage_count: 50 }] },
      sample,
    ]
    return Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const entry = yield* login(region, "demo")
      const refresh = remote.refresh([entry], true)
      const read = remote.cached([entry]).pipe(Effect.map((cache) => cache.get(entry.connection.id)!))
      yield* refresh
      for (const error of ["auth", "permission", "invalid"]) {
        yield* refresh
        expect(yield* read).toMatchObject([
          { error },
          { state: "stale", remaining: 92 },
          { state: "stale", remaining: 81 },
        ])
      }
      yield* refresh
      expect(yield* read).toMatchObject([
        { state: "known", remaining: 92 },
        { state: "known", remaining: 81 },
      ])
    }).pipe(Effect.provide(usageApi(() => Response.json(replies.shift()))))
  })
  it.effect(`MiniMax ${region} only sends an explicit plan key to its own region`, () => {
    const calls: string[][] = []
    const layer = usageApi((url, auth) => {
      calls.push([url, auth])
      return Response.json(sample)
    })
    return Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const target = yield* login(region, "plan")
      const env: UsageRegistry.Entry = {
        connection: { ...target.connection, method: "env" },
        route: { ...target.route, connection: { type: "env", name: "MINIMAX_API_KEY" } },
      }
      expect(
        yield* remote.refresh(
          [
            env,
            yield* login(region, "standard", false),
            yield* login(region, "other", true, region === "cn" ? "io" : "cn"),
          ],
          true,
        ),
      ).toBe(false)
      const identify = yield* UsageRegistry.Identity
      const regional = { ...env, connection: { ...env.connection, ...identify(env.route) } }
      remote.prepareRegion(env.route, `https://api.minimax.${region}/anthropic/v1/messages`, {
        authorization: "Bearer plan",
      })?.()
      expect(yield* remote.refresh([regional], true)).toBe(true)
      expect(calls.pop()).toEqual([
        `https://api.minimax.${region}/backend/account/token_plan/remains_percent`,
        "Bearer plan",
      ])
      yield* remote.refresh([target], false)
      expect(calls).toEqual([
        [`https://api.minimax.${region}/backend/account/token_plan/remains_percent`, "Bearer plan"],
      ])
      expect((yield* remote.cached([target])).get(target.connection.id)).toMatchObject([
        { remaining: 92 },
        { remaining: 81 },
      ])
    }).pipe(Effect.provide(layer))
  })
}
