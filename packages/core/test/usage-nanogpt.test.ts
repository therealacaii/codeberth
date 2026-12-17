import { expect } from "bun:test"
import { UsageRemote } from "@opencode/core/usage/remote"
import { Effect } from "effect"
import { apiEntry, usageApi } from "./fixture/usage-api"
import { it } from "./lib/effect"

const login = (key: string, host = "nano-gpt.com") =>
  apiEntry("nano-gpt", key, `https://${host}/api/v1`, "openai-compatible")
const data = {
  active: true,
  state: "active",
  limits: { dailyInputTokens: 1000000, weeklyInputTokens: 6000000, dailyImages: 10 },
  dailyInputTokens: { used: 250000, remaining: 750000, percentUsed: 0.25, resetAt: 1788652800000 },
  weeklyInputTokens: { used: 1500000, remaining: 4500000, percentUsed: 0.25, resetAt: 1788739200000 },
  dailyImages: { used: 2, remaining: 8, percentUsed: 0.2, resetAt: 1788652800000 },
}
const money = { usd_balance: "129.46956147", nano_balance: "26.71801147", nanoDepositAddress: "private-address" }

it.effect("NanoGPT keeps degraded, absent, trial and over-limit counters distinct", () => {
  const replies = [
    Response.json({
      ...data,
      dailyInputTokens: { degraded: true, remaining: null, used: null },
      weeklyInputTokens: null,
      dailyImages: { used: 12, remaining: 0, percentUsed: 1.2 },
    }),
    new Response(null, { status: 401 }),
    Response.json({ usageUnits: "tokens", tokenLimits: { total: 50 }, tokens: { used: 12, remaining: 38 } }),
    Response.json({ active: false, state: "inactive" }),
  ]
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entry = yield* login("old")
    const read = remote.refresh([entry], true).pipe(
      Effect.andThen(remote.cached([entry])),
      Effect.map((cache) => cache.get(entry.connection.id)!),
    )
    const partial = yield* read
    expect(partial).toMatchObject([
      { remaining: 0, currency: "USD" },
      { resource: "input", state: "unknown" },
      { unit: "images", used: 12, remaining: 0 },
      { resource: "spend", state: "unknown" },
    ])
    expect(partial[1].remaining).toBeUndefined()
    expect(partial[2].blocked).toBeUndefined()
    expect(partial[3].used).toBeUndefined()
    const failed = yield* read
    expect(failed[0]).toMatchObject({ state: "known", remaining: 0 })
    expect(failed.find((row) => row.resource === "access")?.error).toBe("auth")
    expect(failed.find((row) => row.unit === "images")?.state).toBe("stale")
    expect(yield* read).toMatchObject([
      { remaining: 0 },
      { unit: "tokens", resource: "tokens", remaining: 38, limit: 50 },
      { resource: "spend", state: "unknown" },
    ])
    expect(yield* read).toMatchObject([{ remaining: 0 }, { resource: "spend", state: "unknown" }])
  }).pipe(
    Effect.provide(
      usageApi((url) =>
        url.endsWith("balance")
          ? Response.json({ usd_balance: "0", nano_balance: "invalid" })
          : url.includes("/subscription/")
            ? replies.shift()!
            : Response.json({
                timezone: "UTC",
                from: "2026-05-01",
                to: "2026-05-31",
                totals: { netCostUsd: 0 },
                source: { missingRollupDays: ["2026-05-01"] },
              }),
      ),
    ),
  )
})

it.effect("NanoGPT keeps bodyless balance reads and subscription requests on the configured origin", () => {
  const calls: string[] = []
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entries = [
      yield* login("old"),
      yield* login("other", "api.nano-gpt.com"),
      yield* login("secret", "nano-gpt.com.invalid"),
    ]
    yield* remote.refresh(entries, false)
    expect(calls.sort()).toEqual([
      "GET https://api.nano-gpt.com/api/subscription/v1/usage Bearer other -",
      "GET https://api.nano-gpt.com/api/v1/usage Bearer other -",
      "GET https://nano-gpt.com/api/subscription/v1/usage Bearer old -",
      "GET https://nano-gpt.com/api/v1/usage Bearer old -",
      "POST https://api.nano-gpt.com/api/check-balance - other",
      "POST https://nano-gpt.com/api/check-balance - old",
    ])
    const cache = yield* remote.cached(entries)
    expect(cache.size).toBe(2)
    const rows = cache.get(entries[0].connection.id)!
    expect(rows).toMatchObject([
      { currency: "USD", remaining: 129.46956147 },
      { currency: "XNO", remaining: 26.71801147 },
      {
        resource: "input",
        remaining: 750000,
        limit: 1000000,
        window: { durationMs: 86400000 },
        resetsAt: 1788652800000,
      },
      { resource: "input", remaining: 4500000, window: { durationMs: 604800000 }, resetsAt: 1788739200000 },
      { resource: "media", unit: "images", remaining: 8, limit: 10 },
      {
        resource: "spend",
        currency: "USD",
        used: 40.93,
        window: { type: "fixed", start: Date.UTC(2026, 4, 1), end: Date.UTC(2026, 5, 1) },
      },
    ])
    expect(JSON.stringify(rows)).not.toContain("private-")
    expect((yield* remote.cached([yield* login("replacement")])).size).toBe(0)
  }).pipe(
    Effect.provide(
      usageApi((url, auth, headers, method) => {
        calls.push(`${method} ${url} ${auth ?? "-"} ${headers["x-api-key"] ?? "-"}`)
        if (url.endsWith("/api/v1/usage"))
          return Response.json({
            timezone: "UTC",
            from: "2026-05-01",
            to: "2026-05-31",
            totals: { costUsd: 42.18, refundedUsd: 1.25, netCostUsd: 40.93 },
            data: [{ netCostUsd: 43 }],
          })
        return Response.json(method === "POST" ? money : data)
      }),
    ),
  )
})
