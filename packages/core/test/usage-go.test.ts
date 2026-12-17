import { expect, test } from "bun:test"
import { GoUsage } from "@opencode/core/usage/go"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { UsageRemote } from "@opencode/core/usage/remote"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { apiEntry, usageApi } from "./fixture/usage-api"
import { it } from "./lib/effect"

const root = "https://opencode.ai/inference/go"
const login = Effect.fn(function* (key: string, baseURL = `${root}/openai/v1`) {
  const entry = yield* apiEntry("opencode-go", key, baseURL)
  const identify = yield* UsageRegistry.Identity
  const route = {
    ...entry.route,
    provider: { ...entry.route.provider!, package: "@opencode/ai/providers/openai-compatible" },
  }
  return { route, connection: { ...entry.connection, ...identify(route) } }
})

it.effect("Go resets expire the cache; a 403 is not a zero allowance", () => {
  const replies = [
    Response.json({ usage: { rolling: { status: "ok", percent: 25, resetsAt: "1970-01-01T00:00:02Z" } } }),
    new Response(null, { status: 403 }),
    new Response(null, { status: 401 }),
  ]
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const a = yield* login("a")
    const refresh = remote.refresh([a], false)
    yield* refresh
    expect(yield* refresh).toBe(false)
    yield* TestClock.adjust(2000)
    expect(yield* refresh).toBe(true)
    const rows = remote.cached([a]).pipe(Effect.map((cache) => cache.get(a.connection.id)))
    expect(yield* rows).toMatchObject([{ error: "permission" }, { remaining: 75, state: "stale" }])
    expect(yield* refresh).toBe(false)
    yield* remote.refresh([a], true)
    expect(yield* rows).toMatchObject([{ error: "auth" }, { remaining: 75, state: "stale" }])
  }).pipe(Effect.provide(usageApi(() => replies.shift()!)))
})

it.effect("Go protocol aliases share one allowance while separate keys do not", () => {
  const calls: string[] = []
  const layer = usageApi((url, auth) => {
    calls.push(url)
    return Response.json({ usage: { weekly: { status: "ok", percent: auth === "Bearer a" ? 10 : 60 } } })
  })
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const aliases = yield* Effect.forEach(GoUsage.source.bases, (base) => login("a", base))
    const other = yield* login("b")
    const entries = [...aliases, other]
    yield* remote.refresh(entries, false)
    expect(calls).toHaveLength(2)
    const cache = yield* remote.cached(entries)
    expect(entries.map((row) => cache.get(row.connection.id)?.[0].remaining)).toEqual([90, 90, 90, 90, 40])
    expect(yield* remote.refresh(entries, false)).toBe(false)
  }).pipe(Effect.provide(layer))
})

it.effect("Go does not send public, Zen or proxy keys to the usage endpoint", () => {
  const calls: string[] = []
  const layer = usageApi((url, auth) => {
    calls.push(url)
    expect(auth).toBe("Bearer fixture")
    return Response.json({ usage: { rolling: { status: "ok", percent: 30 } } })
  })
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const target = yield* login("fixture")
    yield* remote.refresh(
      [
        target,
        yield* login("public"),
        yield* login("other", "https://proxy.invalid"),
        yield* login("zen", "https://opencode.ai/inference/openai/v1"),
      ],
      false,
    )
    expect(calls).toEqual([`${root}/v1/usage`])
    expect((yield* remote.cached([target])).get(target.connection.id)).toMatchObject([{ remaining: 70 }])
  }).pipe(Effect.provide(layer))
})

test("Go keeps three documented meters and discards malformed siblings independently", () => {
  const usage = {
    rolling: { status: "ok", percent: 30, resetsAt: "2026-11-21T15:00:00.000Z" },
    weekly: { status: "rate-limited", percent: 100, resetsAt: "2026-11-23T00:00:00.000Z" },
    monthly: { status: "ok", percent: 50, resetsAt: "2026-12-01T00:00:00.000Z" },
  }
  expect(GoUsage.decode({ usage })).toMatchObject([
    { remaining: 70, window: { type: "rolling", durationMs: 18000000 }, resetsAt: Date.UTC(2026, 10, 21, 15) },
    { meter: "weekly", remaining: 0, blocked: true, resetsAt: Date.UTC(2026, 10, 23) },
    { meter: "monthly", remaining: 50, resetsAt: Date.UTC(2026, 11, 1) },
  ])
  expect(
    GoUsage.decode({
      usage: {
        rolling: { status: "ok", percent: 0, resetsAt: "bad" },
        weekly: { status: "unknown", percent: 15 },
        monthly: { status: "ok", percent: -1 },
      },
    }),
  ).toMatchObject([{ remaining: 100, resetsAt: undefined }])
})

test("Go ignores unrecognized envelopes", () => {
  expect(GoUsage.decode({ data: { percent: 42 } })).toEqual([])
})
