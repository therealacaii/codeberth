import { expect } from "bun:test"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { UsageRemote } from "@opencode/core/usage/remote"
import { UsageMeasure } from "@opencode/core/usage/measure"
import { Effect } from "effect"
import { apiEntry, usageApi } from "./fixture/usage-api"
import { it } from "./lib/effect"

const login = Effect.fn(function* (key: string, team?: string, url = "https://api.kilo.ai/api/gateway") {
  const entry = yield* apiEntry("kilo", key, url)
  const route = {
    ...entry.route,
    provider: {
      ...entry.route.provider!,
      package: "@opencode/ai/providers/openai-compatible",
      headers: team === undefined ? undefined : { "X-KiloCode-OrganizationId": team },
    },
  }
  const identify = yield* UsageRegistry.Identity
  return { route, connection: { ...entry.connection, ...identify(route) } }
})

it.effect("Kilo does not invent a zero balance on missing data or failed access", () => {
  const replies = [
    Response.json({ balance: 12.3 }),
    Response.json({}),
    new Response(null, { status: 401 }),
    new Response(null, { status: 403 }),
    Response.json({ balance: 0 }),
  ]
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entry = yield* login("old")
    const read = remote.refresh([entry], true).pipe(
      Effect.andThen(remote.cached([entry])),
      Effect.map((cache) => cache.get(entry.connection.id)!),
    )
    yield* read
    for (const error of ["invalid", "auth", "permission"]) {
      expect(yield* read).toMatchObject([{ error }, { state: "stale", remaining: 12.3 }])
    }
    const [row] = yield* read
    expect(row).toMatchObject({ state: "known", remaining: 0 })
    expect(row.limit).toBeUndefined()
    expect(row.resetsAt).toBeUndefined()
    expect((yield* remote.cached([yield* login("new")])).size).toBe(0)
  }).pipe(Effect.provide(usageApi(() => replies.shift()!)))
})

it.effect("Kilo separates the personal balance from confirmed organization pools", () => {
  const calls: string[][] = []
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entries = [
      yield* login("a"),
      yield* login("a", "private-org"),
      yield* login("b", "private-org"),
      yield* login("a", "private-other"),
    ]
    yield* remote.refresh(
      [...entries, yield* login("secret", "bad org"), yield* login("secret", undefined, "https://proxy.invalid")],
      true,
    )
    expect(calls.map((c) => c[0])).toEqual(Array(4).fill("https://api.kilo.ai/api/profile/balance"))
    expect(calls.map((c) => c.slice(1).join(":")).sort()).toEqual([
      "Bearer a:",
      "Bearer a:private-org",
      "Bearer a:private-other",
      "Bearer b:private-org",
    ])
    const cache = yield* remote.cached(entries)
    expect(cache.size).toBe(4)
    const view = UsageMeasure.snapshot(
      entries.map((e) => ({ connection: e.connection, requests: [], measurements: cache.get(e.connection.id)! })),
      0,
    )
    expect(view.pools.map((pool) => pool.connections.length).sort()).toEqual([1, 2])
    expect(view.activity[0].measurements).toMatchObject([{ meter: "account", currency: "USD", remaining: 12.3 }])
    expect(JSON.stringify(view)).not.toContain("private-")
  }).pipe(
    Effect.provide(
      usageApi((url, auth, headers) => {
        calls.push([url, auth, headers["x-kilocode-organizationid"] ?? ""])
        return Response.json({ balance: headers["x-kilocode-organizationid"] ? 0 : 12.3 })
      }),
    ),
  )
})
