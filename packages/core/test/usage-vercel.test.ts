import { expect } from "bun:test"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { UsageRemote } from "@opencode/core/usage/remote"
import { UsageMeasure } from "@opencode/core/usage/measure"
import { Effect } from "effect"
import { apiEntry, usageApi } from "./fixture/usage-api"
import { it } from "./lib/effect"

const base = "https://ai-gateway.vercel.sh/v1"
const data = {
  balance: "8.75",
  total_used: "4.50",
  token_pass: { remaining: "12.34", resets_at: "2026-12-01T00:00:00.000Z" },
}
const login = Effect.fn(function* (key: string, oidc: boolean, url = base) {
  const entry = yield* apiEntry("vercel", key, url)
  const route: UsageRegistry.Route = {
    ...entry.route,
    provider: { ...entry.route.provider!, package: "@opencode/ai/providers/vercel-ai-gateway" },
    connection: oidc ? { type: "env", name: "VERCEL_OIDC_TOKEN" } : undefined,
  }
  const identify = yield* UsageRegistry.Identity
  return {
    route,
    connection: { ...entry.connection, ...identify(route), method: oidc ? ("env" as const) : ("key" as const) },
  }
})

it.effect("only accepted Vercel OIDC claims with the same owner ID share credit", () =>
  Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const token = (owner_id: string, iss = "https://oidc.vercel.com") =>
      `demo.${Buffer.from(JSON.stringify({ iss, owner: "demo", owner_id })).toString("base64url")}.test`
    const key = token("team_private")
    const entries = [
      yield* login(key, true),
      yield* login(token("team_private", "https://oidc.vercel.com/demo"), true),
      yield* login(token("team_other"), true),
      yield* login(key, false),
      yield* login(token("team_private", "https://issuer.invalid"), true),
      yield* login(`${key}denied`, true),
    ]
    yield* remote.refresh(entries, false)
    const cache = yield* remote.cached(entries)
    const view = UsageMeasure.snapshot(
      entries.map(({ connection }) => ({ connection, requests: [], measurements: cache.get(connection.id)! })),
      0,
    )
    expect(view.pools.map((pool) => pool.connections.length)).toEqual([2, 1])
    expect(view.pools[0].measurements.filter((item) => item.resource === "balance")).toMatchObject([
      { remaining: 8.75 },
    ])
    expect(view.activity.slice(3).map((item) => item.measurements[0].scope.type)).toEqual([
      "connection",
      "connection",
      "connection",
    ])
    expect(view.activity[5].measurements[0].error).toBe("auth")
    expect(JSON.stringify(view)).not.toContain("team_private")
  }).pipe(
    Effect.provide(
      usageApi((_, auth) => (auth.endsWith("denied") ? new Response(null, { status: 401 }) : Response.json(data))),
    ),
  ),
)

it.effect("Vercel key and OIDC rotation never share a balance based on model or issuer", () =>
  Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entries = [
      yield* login("old", false),
      yield* login("old", true),
      yield* login("new", false),
      yield* login("new", true),
    ]
    yield* remote.refresh(entries.slice(0, 2), false)
    expect((yield* remote.cached(entries.slice(2))).size).toBe(0)
    yield* remote.refresh(entries, false)
    const cache = yield* remote.cached(entries)
    expect(cache.size).toBe(4)
    expect(entries.map((entry) => cache.get(entry.connection.id)?.[0].remaining)).toEqual([1, 1, 2, 2])
    expect(yield* remote.refresh(entries, false)).toBe(false)
  }).pipe(Effect.provide(usageApi((_, auth) => Response.json({ balance: auth === "Bearer old" ? "1" : "2" })))),
)

for (const oidc of [false, true]) {
  const label = oidc ? "Vercel OIDC" : "Vercel key"
  it.effect(`${label} keeps last good readings stale on errors and revokes an absent pass`, () => {
    const replies = [
      Response.json(data),
      new Response(null, { status: 401 }),
      new Response(null, { status: 403 }),
      Response.json({ error: "failed", ...data }),
      Response.json({ ...data, token_pass: null }),
    ]
    return Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const target = yield* login("demo", oidc)
      const read = remote.refresh([target], true).pipe(
        Effect.andThen(remote.cached([target])),
        Effect.map((cache) => cache.get(target.connection.id)!),
      )
      yield* read
      for (const error of ["auth", "permission", "invalid"] as const) {
        const [issue, ...rows] = yield* read
        expect(issue.error).toBe(error)
        expect(rows.map((row) => row.state)).toEqual(["stale", "stale", "stale"])
      }
      expect(yield* read).toMatchObject([
        { state: "known", remaining: 8.75 },
        { state: "known", used: 4.5 },
      ])
    }).pipe(Effect.provide(usageApi(() => replies.shift()!)))
  })
  it.effect(`${label} keeps missing Token Pass credit distinct from zero or no subscription`, () => {
    const replies = [
      { token_pass: { ...data.token_pass, remaining: null } },
      { balance: "-1", total_used: "oops", token_pass: { remaining: "0", resets_at: "bad" } },
      { balance: "0", token_pass: null },
    ]
    return Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const target = yield* login("demo", oidc)
      const read = remote.refresh([target], true).pipe(
        Effect.andThen(remote.cached([target])),
        Effect.map((cache) => cache.get(target.connection.id)!),
      )
      const unknown = yield* read
      expect(unknown).toMatchObject([{ state: "unknown", resetsAt: Date.UTC(2026, 11, 1) }])
      expect(unknown[0].remaining).toBeUndefined()
      const empty = yield* read
      expect(empty).toMatchObject([{ remaining: -1 }, { remaining: 0, state: "known" }])
      expect(empty[1].resetsAt).toBeUndefined()
      expect(empty[1].limit).toBeUndefined()
      expect(empty[1].blocked).toBeUndefined()
      expect(yield* read).toMatchObject([{ resource: "balance", remaining: 0 }])
    }).pipe(Effect.provide(usageApi(() => Response.json(replies.shift()))))
  })
  it.effect(`${label} reads credits only from the native team endpoint`, () => {
    const calls: string[][] = []
    return Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const target = yield* login("demo", oidc)
      const proxy = yield* login("private", oidc, "https://proxy.invalid/v1")
      expect(yield* remote.refresh([proxy], true)).toBe(false)
      yield* remote.refresh([target], false)
      expect(calls).toEqual([[base + "/credits", "Bearer demo"]])
      const rows = (yield* remote.cached([target])).get(target.connection.id)
      expect(rows).toMatchObject([
        { resource: "balance", remaining: 8.75, currency: "USD" },
        { resource: "spend", used: 4.5, window: { type: "lifetime" } },
        { resource: "budget", remaining: 12.34, plan: "Vercel Token Pass", resetsAt: Date.UTC(2026, 11, 1) },
      ])
    }).pipe(
      Effect.provide(
        usageApi((url, auth) => {
          calls.push([url, auth])
          return Response.json(data)
        }),
      ),
    )
  })
}
