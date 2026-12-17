import { expect } from "bun:test"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { UsageRemote } from "@opencode/core/usage/remote"
import { UsageMeasure } from "@opencode/core/usage/measure"
import { Effect } from "effect"
import { apiEntry, usageApi } from "./fixture/usage-api"
import { it } from "./lib/effect"

const base = "https://llm.chutes.ai/v1"
const me = "https://api.chutes.ai/users/me"
const account = {
  user_id: "private-user",
  username: "private-name",
  payment_address: "private-address",
  balance: 13.12,
}
const plan = {
  subscription: true,
  four_hour: { usage: 2, cap: 5, remaining: 3, reset_at: "2027-01-01T04:00:00+00:00" },
  monthly: { uncapped: true },
}
it.effect("Chutes restricted account reads neither invalidate inference nor hide a separate budget", () => {
  const replies = [
    Response.json(account),
    new Response(null, { status: 401 }),
    Response.json({ error: "failed" }),
    Response.json(account),
  ]
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entry = yield* login("old")
    const read = remote.refresh([entry], true).pipe(
      Effect.andThen(remote.cached([entry])),
      Effect.map((cache) => cache.get(entry.connection.id)!),
    )
    yield* read
    for (const error of ["permission", "invalid"] as const) {
      const rows = yield* read
      expect(rows.find((row) => row.resource === "access")?.error).toBe(error)
      expect(rows.find((row) => row.resource === "balance")).toMatchObject({ state: "stale", remaining: 13.12 })
      expect(rows.find((row) => row.resource === "budget")).toMatchObject({ state: "known", remaining: 3 })
    }
    expect((yield* read).some((row) => row.error)).toBe(false)
  }).pipe(Effect.provide(usageApi((url) => (url === me ? replies.shift()! : Response.json(plan)))))
})
const login = Effect.fn(function* (key: string, url = base) {
  const entry = yield* apiEntry("chutes", key, url)
  const route = {
    ...entry.route,
    provider: { ...entry.route.provider!, package: "@opencode/ai/providers/openai-compatible" },
  }
  const identify = yield* UsageRegistry.Identity
  return { route, connection: { ...entry.connection, ...identify(route) } }
})

it.effect("Chutes monthly reset is independent of a partial four hour response and subscription removal", () => {
  const replies = [
    {
      ...plan,
      four_hour: { usage: "unexpected" },
      monthly: { usage: 12, cap: 10, remaining: 0, reset_at: "2027-02-01T04:00:00+04:00" },
    },
    { subscription: false },
  ]
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entry = yield* login("old")
    const read = remote.refresh([entry], true).pipe(
      Effect.andThen(remote.cached([entry])),
      Effect.map((cache) => cache.get(entry.connection.id)!),
    )
    const monthly = (yield* read).find((row) => row.meter === "monthly")
    expect(monthly).toMatchObject({ limit: 10, used: 12, remaining: 0, resetsAt: Date.UTC(2027, 1, 1) })
    expect(monthly?.blocked).toBeUndefined()
    expect(yield* read).toMatchObject([{ remaining: 13.12 }])
  }).pipe(Effect.provide(usageApi((url) => Response.json(url === me ? account : replies.shift()))))
})

it.effect("Chutes scopes a shared balance by the confirmed owner without copying profile details", () => {
  const calls: string[] = []
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entries = [yield* login("a"), yield* login("b"), yield* login("c")]
    const proxy = yield* login("private-key", "https://proxy.invalid/v1")
    expect(yield* remote.refresh([proxy], true)).toBe(false)
    yield* remote.refresh(entries, false)
    expect(calls.sort()).toEqual([...Array(3).fill(me), ...Array(3).fill(me + "/subscription_usage")])
    const cache = yield* remote.cached(entries)
    const view = UsageMeasure.snapshot(
      entries.map((entry) => ({
        connection: entry.connection,
        requests: [],
        measurements: cache.get(entry.connection.id)!,
      })),
      0,
    )
    expect(view.pools.map((pool) => pool.connections.length).sort()).toEqual([1, 2])
    expect(view.pools[0].measurements).toMatchObject([{ resource: "balance", remaining: 13.12, currency: "USD" }])
    expect(view.activity[0].measurements).toMatchObject([
      { remaining: 3, used: 2, limit: 5, window: { durationMs: 14400000 }, resetsAt: Date.UTC(2027, 0, 1, 4) },
      { meter: "monthly", state: "unlimited" },
    ])
    expect(JSON.stringify(view)).not.toContain("private-")
  }).pipe(
    Effect.provide(
      usageApi((url, auth) => {
        calls.push(url)
        return Response.json(
          url === me ? (auth === "Bearer c" ? { ...account, user_id: "private-other" } : account) : plan,
        )
      }),
    ),
  )
})
