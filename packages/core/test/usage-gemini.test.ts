import { expect } from "bun:test"
import { Usage } from "@opencode/ai/effect"
import { UsageLedger } from "@opencode/core/usage/ledger"
import { GeminiUsage } from "@opencode/core/usage/gemini"
import { Integration } from "@opencode/core/integration"
import { UsageMeasure } from "@opencode/core/usage/measure"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { UsageRemote } from "@opencode/core/usage/remote"
import { apiEntry, usageApi } from "./fixture/usage-api"
import { Model } from "@opencode/schema/model"
import { Money } from "@opencode/schema/money"
import { Project } from "@opencode/schema/project"
import { Effect, Exit } from "effect"
import { TestClock } from "effect/testing"
import { it } from "./lib/effect"

const planEntry = Effect.fn(function* (token: string) {
  const identify = yield* UsageRegistry.Identity
  const entry = yield* apiEntry("google-ai-plan", token, "https://generativelanguage.googleapis.com/v1beta")
  const route: UsageRegistry.Route = {
    ...entry.route,
    provider: { ...entry.route.provider!, package: "@opencode/ai/providers/google/interactions" },
    credential: {
      type: "oauth",
      methodID: Integration.MethodID.make("google"),
      access: token,
      refresh: `refresh-${token}`,
      expires: 0,
    },
  }
  return { route, connection: { ...entry.connection, method: "oauth" as const, ...identify(route) } }
})

it.effect("Ultra auth and malformed responses cannot reset usage to a full allowance", () => {
  const replies = [
    Response.json({ remainingPercentage: 42 }),
    new Response(null, { status: 401 }),
    Response.json({ remainingPercentage: 101 }),
    Response.json({ remainingPercentage: 0 }),
  ]
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const plan = yield* planEntry("demo")
    const refresh = remote.refresh([plan], true)
    const read = remote.cached([plan]).pipe(Effect.map((cache) => cache.get(plan.connection.id)))
    yield* refresh
    for (const error of ["auth", "invalid"]) {
      yield* refresh
      expect((yield* read)?.find((row) => row.meter === "monthly")).toMatchObject({
        state: "stale",
        remaining: 42,
        error,
      })
      expect(yield* remote.refresh([plan], false)).toBe(false)
    }
    yield* refresh
    expect(yield* read).toMatchObject([{ state: "known", remaining: 0 }])
  }).pipe(Effect.provide(usageApi(() => replies.shift()!)))
})

it.effect("Ultra isolates two saved grants from each other and Gemini keys", () => {
  const calls: string[] = []
  const layer = usageApi((url, auth) => {
    calls.push(url)
    return Response.json({ remainingPercentage: auth === "Bearer a" ? 11 : 90 })
  })
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const a = yield* planEntry("a")
    const b = yield* planEntry("b")
    const key = yield* apiEntry("google", "a", "https://generativelanguage.googleapis.com/v1beta")
    const entries = [a, b, key]
    yield* remote.refresh(entries, false)
    const cache = yield* remote.cached(entries)
    expect(cache.size).toBe(2)
    expect(cache.has(key.connection.id)).toBe(false)
    const snapshot = UsageMeasure.snapshot(
      entries.map(({ connection }) => ({ connection, requests: [], measurements: cache.get(connection.id) ?? [] })),
      0,
    )
    expect(snapshot.pools).toEqual([])
    expect(snapshot.activity.map((row) => row.measurements[0]?.remaining)).toEqual([11, 90, undefined])
    expect(yield* remote.refresh(entries, false)).toBe(false)
    expect(calls).toHaveLength(2)
  }).pipe(Effect.provide(layer))
})

it.effect("Ultra consumption shares never appear as per-model quotas", () => {
  const calls: string[] = []
  const layer = usageApi((url, auth) => {
    calls.push(url)
    expect(auth).toBe("Bearer demo")
    return Response.json({
      remainingPercentage: 0,
      resetTime: "1970-01-01T01:00:05+01:00",
      modelUsages: [
        { modelId: "gemini-4-carbon", usedPercentage: 61.5 },
        { modelId: "gemini-4-neon", usedPercentage: 38.5 },
        { modelId: "private-name", usedPercentage: 20 },
        { modelId: "gemini-4-hydrogen", usedPercentage: 120 },
      ],
    })
  })
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const plan = yield* planEntry("demo")
    yield* remote.refresh([plan], false)
    expect(calls).toEqual(["https://generativelanguage.googleapis.com/v1alpha:getUsagePerUserQuota"])
    const rows = (yield* remote.cached([plan])).get(plan.connection.id)!
    expect(rows).toMatchObject([
      { resource: "quota", meter: "monthly", remaining: 0, resetsAt: 5000 },
      { resource: "spend", meter: "modelShare", used: 61.5 },
      { resource: "spend", meter: "modelShare", used: 38.5 },
    ])
    expect(rows.slice(1).every((row) => row.remaining === undefined && row.limit === undefined)).toBe(true)
    expect(UsageMeasure.reconcile(rows, 5000).every((row) => row.state === "stale")).toBe(true)
    const source = GeminiUsage.plan("2.5.0")
    expect(source.headers?.("demo", plan)["user-agent"]).toBe("opencode/2.5.0")
    expect(
      source.decode(
        { remainingPercentage: 100, modelUsages: [{ modelId: "gemini-4-carbon", usedPercentage: 90 }] },
        0,
        plan.connection,
      ),
    ).toHaveLength(1)
  }).pipe(Effect.provide(layer))
})

it.effect("Gemini keys and quota projects do not imply a shared pool or AI Plan pricing", () => {
  const base = "https://generativelanguage.googleapis.com/v1beta"
  const calls: string[] = []
  const layer = usageApi((url) => {
    calls.push(url)
    return Response.json({})
  })
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const identify = yield* UsageRegistry.Identity
    const a = yield* apiEntry("google", "private-a", base)
    const b = yield* apiEntry("google", "private-b", base)
    const plan = yield* apiEntry("google-ai-plan", "private-a", base)
    const gateway = yield* apiEntry("google", "private-a", "https://proxy.invalid")
    const project = (id: string) =>
      identify({ ...a.route, model: { settings: { baseURL: base }, headers: { "X-Goog-User-Project": id } } }).id
    expect(new Set([a.connection.id, b.connection.id, plan.connection.id, project("a"), project("b")]).size).toBe(5)
    expect(GeminiUsage.developer(a.route)).toBe(true)
    expect(GeminiUsage.developer(gateway.route)).toBe(false)
    expect(GeminiUsage.developer(plan.route)).toBe(false)
    expect(yield* remote.refresh([a, b, plan, gateway], true)).toBe(false)
    expect(calls).toEqual([])
  }).pipe(Effect.provide(layer))
})

it.effect("Gemini 4 cache pricing changes at request start and never assumes write volume", () =>
  Effect.gen(function* () {
    const price = (n: number) => Money.USDPerMillionTokens.make(n)
    const costs = [{ input: price(4), output: price(20), cache: { read: price(0.2), write: price(0) } }]
    const rows: UsageLedger.Attempt[] = []
    const call = (geminiDeveloper: boolean, write?: number, cost?: Usage["cost"]) =>
      Effect.gen(function* () {
        const ledger = UsageLedger.track(
          {
            connectionID: "fixture",
            modelID: Model.ID.make("gemini-4-carbon"),
            projectID: Project.ID.make("fixture"),
            geminiDeveloper,
          },
          costs,
          { operation: "chat" },
          UsageLedger.step(),
          (row, phase) =>
            Effect.sync(() => {
              if (phase === "finish") rows.push(row)
            }),
        )
        yield* ledger.begin
        yield* TestClock.adjust(1)
        yield* ledger.result({
          usage: new Usage({
            nonCachedInputTokens: 10,
            cacheReadInputTokens: 100,
            cacheWriteInputTokens: write,
            outputTokens: 1,
            cost,
          }),
        })
        yield* ledger.close(Exit.void)
      })
    yield* TestClock.setTime(Date.UTC(2027, 0, 12) - 1)
    yield* call(true)
    yield* call(true)
    yield* call(true, 2)
    yield* call(true, 0)
    yield* call(false)
    yield* call(true, undefined, { source: "provider", usd: 0.1 })
    expect(rows.map((row) => row.spend?.usd)).toEqual([0.00008, undefined, 0.00009, 0.00008, 0.00008, 0.1])
    expect(rows[1].spend?.write).toBeUndefined()
    expect(rows[1].spend?.read).toBe(100)
  }),
)
