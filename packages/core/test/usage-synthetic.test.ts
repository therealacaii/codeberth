import { expect } from "bun:test"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { UsageRemote } from "@opencode/core/usage/remote"
import { SyntheticUsage } from "@opencode/core/usage/synthetic"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { apiEntry, usageApi } from "./fixture/usage-api"
import { it } from "./lib/effect"

const base = "https://api.synthetic.new/openai/v1"
const data = { subscription: { limit: 135, requests: 0, renewsAt: "2025-09-21T14:36:14.288Z" } }
it.effect("Synthetic weekly credit refills expire the reading without promising a full reset", () => {
  // Response shape reported at https://github.com/cortexkit/insula/issues/43.
  const now = Date.UTC(2026, 11, 16)
  const replies = [0.5, 0, 100, 101]
  return Effect.gen(function* () {
    yield* TestClock.setTime(now)
    const remote = yield* UsageRemote.Service
    const entry = yield* login("weekly")
    const read = remote.cached([entry]).pipe(Effect.map((cache) => cache.get(entry.connection.id)!))
    yield* remote.refresh([entry], false)
    const rows = yield* read
    expect(rows).toMatchObject([
      { meter: "weekly", remaining: 0.5, used: 99.5, refill: { at: now + 60000, percent: 2 }, freshUntil: now + 60000 },
      { meter: "searchRequests", used: 4, limit: 250, remaining: 246, window: { durationMs: 3600000 } },
    ])
    expect(rows[0].resetsAt).toBeUndefined()
    yield* TestClock.adjust(59999)
    expect(yield* remote.refresh([entry], false)).toBe(false)
    yield* TestClock.adjust(1)
    expect(yield* remote.refresh([entry], false)).toBe(true)
    expect((yield* read)[0].remaining).toBe(0)
    expect((yield* read)[0].refill).toBeUndefined()
    yield* remote.refresh([entry], true)
    expect((yield* read)[0].remaining).toBe(100)
    yield* remote.refresh([entry], true)
    expect((yield* read)[0].error).toBe("invalid")
  }).pipe(
    Effect.provide(
      usageApi(() =>
        Response.json({
          ...data,
          planWeeklyLimit: {
            percentRemaining: replies.shift(),
            nextRegenAt: new Date(now + 60000).toISOString(),
            nextRegenPercent: 2,
          },
          search: { hourly: { requests: 4, limit: 250 } },
        }),
      ),
    ),
  )
})

it.effect("Synthetic never reinterprets an unknown credit format as requests", () =>
  Effect.gen(function* () {
    const entry = yield* login("demo")
    const decode = (subscription: unknown) => SyntheticUsage.source.decode({ subscription }, 0, entry.connection)
    const [row] = decode({ requests: 8, limit: -1, renewsAt: "tomorrow" })
    expect(row.used).toBe(8)
    expect(row.limit).toBeUndefined()
    expect(row.resetsAt).toBeUndefined()
    expect(decode({ limit: 0, requests: 0 })).toMatchObject([{ limit: 0, used: 0 }])
    expect(decode({ limit: 100, credits: 25 })).toEqual([])
    expect(decode({ limit: 100, requests: 2.5 })).toEqual([])
  }).pipe(Effect.provide(usageApi(() => Response.error()))),
)
const login = Effect.fn(function* (key: string, url = base) {
  const entry = yield* apiEntry("synthetic", key, url)
  const route = {
    ...entry.route,
    provider: { ...entry.route.provider!, package: "@opencode/ai/providers/openai-compatible" },
  }
  const identify = yield* UsageRegistry.Identity
  return { route, connection: { ...entry.connection, ...identify(route) } }
})

it.effect("Synthetic preserves stale usage during failures and honors retry-after", () => {
  const replies = [
    Response.json(data),
    new Response(null, { status: 401 }),
    new Response(null, { status: 403 }),
    Response.json({ subscription: { credits: 4 } }),
    new Response(null, { status: 503 }),
    new Response(null, { status: 429, headers: { "retry-after": "3" } }),
    Response.json(data),
  ]
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entry = yield* login("old")
    const refresh = remote.refresh([entry], true)
    const read = refresh.pipe(
      Effect.andThen(remote.cached([entry])),
      Effect.map((cache) => cache.get(entry.connection.id)!),
    )
    yield* read
    for (const error of ["auth", "permission", "invalid", "overloaded", "limited"]) {
      expect(yield* read).toMatchObject([{ error }, { state: "stale", used: 0 }])
    }
    expect(yield* refresh).toBe(false)
    yield* TestClock.adjust(3000)
    expect(yield* read).toMatchObject([{ state: "known", used: 0 }])
  }).pipe(Effect.provide(usageApi(() => replies.shift()!)))
})

it.effect("Synthetic keeps keys independent even with identical limits", () =>
  Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entries = [yield* login("old"), yield* login("other")]
    yield* remote.refresh(entries, false)
    const cache = yield* remote.cached(entries)
    expect(entries.map((entry) => cache.get(entry.connection.id)?.[0].used)).toEqual([5, 12])
    expect((yield* remote.cached([yield* login("new")])).size).toBe(0)
    expect(yield* remote.refresh(entries, false)).toBe(false)
  }).pipe(
    Effect.provide(
      usageApi((_, auth) =>
        Response.json({
          subscription: { ...data.subscription, requests: auth === "Bearer old" ? 5 : 12 },
        }),
      ),
    ),
  ),
)

it.effect("Synthetic reads the documented request counter only on the native route", () => {
  const calls: string[][] = []
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entry = yield* login("demo")
    const proxy = yield* login("other", "https://api.synthetic.new.invalid/openai/v1")
    yield* remote.refresh([entry, proxy], false)
    expect(calls).toEqual([["https://api.synthetic.new/v2/quotas", "Bearer demo"]])
    const rows = (yield* remote.cached([entry])).get(entry.connection.id)!
    expect(rows).toMatchObject([
      {
        unit: "requests",
        used: 0,
        limit: 135,
        resetsAt: Date.parse(data.subscription.renewsAt),
        window: { type: "unknown" },
      },
    ])
    expect(rows[0].remaining).toBeUndefined()
    expect(rows[0].plan).toBeUndefined()
  }).pipe(
    Effect.provide(
      usageApi((url, auth) => {
        calls.push([url, auth])
        return Response.json(data)
      }),
    ),
  )
})
