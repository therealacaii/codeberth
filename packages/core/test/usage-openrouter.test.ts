import { expect, test } from "bun:test"
import { Integration } from "@opencode/core/integration"
import { OpenRouterUsage } from "@opencode/core/usage/openrouter"
import { UsageMeasure } from "@opencode/core/usage/measure"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { UsageRemote } from "@opencode/core/usage/remote"
import { Effect } from "effect"
import { apiEntry, usageApi } from "./fixture/usage-api"
import { it } from "./lib/effect"

const base = "https://openrouter.ai/api/v1"
it.effect("OpenRouter a forbidden balance never denies key access or erases spend", () => {
  const replies = [
    new Response(null, { status: 403 }),
    Response.json({ data: { total_credits: 2, total_usage: 3 } }),
    Response.json({ data: {} }),
  ]
  const layer = usageApi((url) => (url.endsWith("/credits") ? replies.shift()! : Response.json({ data: { usage: 7 } })))
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entry = yield* apiEntry("openrouter", "test", base)
    const read = Effect.gen(function* () {
      yield* remote.refresh([entry], true)
      const rows = (yield* remote.cached([entry])).get(entry.connection.id)!
      expect(rows.find((row) => row.meter === "key")).toMatchObject({ state: "known", used: 7 })
      return rows
    })
    expect(yield* read).toContainEqual(expect.objectContaining({ meter: "account", error: "permission" }))
    expect(yield* remote.refresh([entry], false)).toBe(false)
    expect((yield* read).find((row) => row.resource === "balance")).toMatchObject({ remaining: -1, state: "known" })
    expect((yield* read).find((row) => row.resource === "balance")).toMatchObject({
      remaining: -1,
      state: "stale",
      error: "invalid",
    })
  }).pipe(Effect.provide(layer))
})
it.effect("OpenRouter reads both resources per key and skips gateways", () => {
  const calls: string[] = []
  const layer = usageApi((url, auth) => {
    calls.push(url)
    const n = auth === "Bearer secret-a" ? 2 : 9
    return Response.json({
      data: url.endsWith("/credits")
        ? { total_credits: 10, total_usage: n }
        : { limit_remaining: n, label: "secret-label" },
    })
  })
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const a = yield* apiEntry("openrouter", "secret-a", base)
    const b = yield* apiEntry("openrouter", "secret-b", base)
    const proxy = yield* apiEntry("openrouter", "secret-a", "https://proxy.invalid")
    yield* remote.refresh([a, b, proxy], false)
    const cache = yield* remote.cached([a, b, proxy])
    expect(calls.toSorted()).toEqual(["credits", "credits", "key", "key"].map((path) => `${base}/${path}`))
    expect(cache.has(proxy.connection.id)).toBe(false)
    const snapshot = UsageMeasure.snapshot(
      [a, b].map(({ connection }) => ({ connection, requests: [], measurements: cache.get(connection.id)! })),
      0,
    )
    expect(snapshot.pools).toEqual([])
    expect(snapshot.activity.map((row) => row.measurements.find((m) => m.resource === "balance")?.remaining)).toEqual([
      8, 1,
    ])
    expect(JSON.stringify(snapshot)).not.toContain("secret")
  }).pipe(Effect.provide(layer))
})

const connection: UsageLimits.Connection = {
  id: "fixture",
  integrationID: Integration.ID.make("openrouter"),
  name: "OpenRouter",
  method: "key",
  active: true,
  needsAuth: false,
}
const now = Date.UTC(2027, 0, 31, 23, 59, 59)
const key = (data: unknown) => OpenRouterUsage.key.decode({ data }, now, connection)
const balance = (data: unknown) => OpenRouterUsage.credits.decode({ data }, now, connection)

test("OpenRouter UTC day, Monday and month reset independently from lifetime spend", () => {
  const rows = key({
    limit: 25,
    limit_remaining: 5,
    limit_reset: "weekly",
    usage: 100,
    usage_daily: 0,
    usage_weekly: 12,
    usage_monthly: 36,
    effective_budget: { scope: "workspace", reset_interval: null, limit_usd: 10, remaining_usd: -1, spend_usd: 11 },
    free_model_daily_requests: { limit: 70, remaining: 0, used: 71 },
    rate_limit: { requests: 1000 },
  })
  expect(rows).toMatchObject([
    { meter: "key", resource: "budget", limit: 25, remaining: 5 },
    { resource: "spend", used: 100, window: { type: "lifetime" } },
    { used: 0, window: { start: Date.UTC(2027, 0, 31) } },
    { used: 12, window: { start: Date.UTC(2027, 0, 25) } },
    { used: 36, window: { start: Date.UTC(2027, 0, 1) } },
    { meter: "effective", remaining: -1, used: 11 },
    { meter: "freeModels", remaining: 0, unit: "requests" },
  ])
  const activity = rows.map((row) => ({
    ...row,
    scope: { type: "connection", id: "fixture" } as const,
    source: "official" as const,
    observedAt: now,
  }))
  expect(UsageMeasure.reconcile(activity, now + 1000).filter((row) => row.state === "stale")).toHaveLength(5)
  expect(rows[0].used).toBeUndefined()
})

test("active grants and reservations never increase purchased balance or supply a routing allowance", () => {
  const paid = { total_credits: 10, total_usage: 8 }
  const rows = balance({ ...paid, grant_credits: 50, grant_usage: 13 })
  expect(rows).toMatchObject([
    { resource: "balance", meter: "account", remaining: 2 },
    { resource: "budget", meter: "granted", limit: 50, used: 13 },
  ])
  expect(rows[1].remaining).toBeUndefined()
  expect(balance({ ...paid, grant_credits: 50 })).toEqual(balance(paid))
})

test("OpenRouter absent caps are not unlimited, account debt is not key spend", () => {
  expect(key({ limit: null })).toMatchObject([{ state: "unlimited", meter: "key" }])
  expect(key({ limit_remaining: 0, usage: "?", limit_reset: "future" })).toMatchObject([
    { remaining: 0, window: { type: "unknown" } },
  ])
  expect(key({ limit: "0", usage: -1 })).toEqual([])
  expect(balance({ total_credits: 5 })).toEqual([])
  expect(balance({ total_credits: 5, total_usage: 5.25 })).toMatchObject([
    { remaining: -0.25, resource: "balance", currency: "USD" },
  ])
})
