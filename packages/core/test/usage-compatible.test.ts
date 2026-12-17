import { expect } from "bun:test"
import { UsageRemote } from "@opencode/core/usage/remote"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { Effect } from "effect"
import { apiEntry, usageApi } from "./fixture/usage-api"
import { it } from "./lib/effect"

it.effect("equivalent API base URLs cannot bypass an account budget", () =>
  Effect.gen(function* () {
    const identify = yield* UsageRegistry.Identity
    const owner = Effect.fn(function* (suffix: string) {
      const entry = yield* apiEntry("mistral", "demo", `https://api.mistral.ai/v1${suffix}`)
      return identify(entry.route, "budget").id
    })
    const id = yield* owner("")
    expect(yield* owner("/")).toBe(id)
    expect(yield* owner("///")).toBe(id)
    expect(yield* owner("/gateway")).not.toBe(id)
  }).pipe(Effect.provide(usageApi(() => Response.error()))),
)

it.effect("Mistral API budgets use the public key and never infer spend from Vibe or a missing currency", () => {
  const api = { usage_percentage: 42.5, initial_budget: 300, currency: "EUR", reset_at: "2027-01-01T00:00:00Z" }
  const replies = [
    Response.json({ api_budget: api, vibe_budget: { ...api, initial_budget: 500, payg_enabled: true } }),
    Response.json({ api_budget: { ...api, currency: null } }),
    Response.json({ api_budget: { ...api, initial_budget: 0 } }),
    Response.json({ vibe_budget: api }),
    ...[401, 403, 429].map((status) => new Response(null, { status })),
  ]
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entry = yield* apiEntry("mistral", "demo", "https://api.mistral.ai/v1")
    const proxy = yield* apiEntry("mistral", "other", "https://proxy.invalid/v1")
    const read = remote.refresh([entry, proxy], true).pipe(
      Effect.andThen(remote.cached([entry, proxy])),
      Effect.map((cache) => {
        expect(cache.has(proxy.connection.id)).toBe(false)
        return cache.get(entry.connection.id)!
      }),
    )
    const rows = yield* read
    expect(rows).toMatchObject([
      {
        resource: "budget",
        scope: { type: "organization" },
        currency: "EUR",
        limit: 300,
        resetsAt: Date.UTC(2027, 0, 1),
      },
      { unit: "percent", used: 42.5, remaining: 57.5 },
    ])
    expect(rows[0].remaining).toBeUndefined()
    expect(yield* remote.refresh([entry], false)).toBe(false)
    expect(yield* read).toMatchObject([{ state: "unknown" }])
    expect(yield* read).toMatchObject([{ limit: 0, unit: "currency" }])
    for (const error of ["invalid", "permission", "permission", "limited"] as const)
      expect((yield* read)[0].error).toBe(error)
    expect(replies).toHaveLength(0)
  }).pipe(
    Effect.provide(
      usageApi((url, auth, headers) => {
        expect(url).toBe("https://api.mistral.ai/v1/billing/budget")
        expect(auth).toBeUndefined()
        expect(headers["x-api-key"]).toBe("demo")
        return replies.shift()!
      }),
    ),
  )
})

it.effect("Fireworks distinguishes suspension from rate tier and never picks among multiple accounts", () => {
  const statuses = [401, 403, 429]
  const account = {
    name: "accounts/private-owner",
    email: "private-user",
    ratelimitTier: 0,
    suspendState: "MONTHLY_SPEND_LIMIT_EXCEEDED",
  }
  const bodies = [
    { accounts: [account], totalSize: 1 },
    { accounts: [{ ...account, suspendState: "UNSUSPENDED" }] },
    { accounts: [account, account] },
    { accounts: [account], nextPageToken: "more" },
    { accounts: [account], totalSize: 3 },
    { accounts: [{ ...account, suspendState: "CREDIT_DEPLETED" }] },
  ]
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entry = yield* apiEntry("fireworks-ai", "demo", "https://api.fireworks.ai/inference/v1", "fireworks")
    const proxy = yield* apiEntry("fireworks-ai", "other", "https://proxy.invalid/inference/v1", "fireworks")
    const read = remote.refresh([entry, proxy], true).pipe(
      Effect.andThen(remote.cached([entry, proxy])),
      Effect.map((cache) => {
        expect(cache.size).toBe(1)
        const values = cache.get(entry.connection.id)!
        expect(JSON.stringify(values)).not.toContain("private")
        expect(values[0]?.limit).toBeUndefined()
        expect(values[0]?.remaining).toBeUndefined()
        return values[0]
      }),
    )
    expect(yield* read).toMatchObject({ blocked: true, meter: "monthly", scope: { type: "account" } })
    expect(yield* read).toMatchObject({ blocked: false })
    for (let i = 0; i < 3; i++) expect(yield* read).toBeUndefined()
    expect(yield* read).toMatchObject({ blocked: true })
    expect(bodies).toHaveLength(0)
    expect(yield* read).toMatchObject({ error: "permission" })
    expect(yield* read).toMatchObject({ error: "permission" })
    expect(yield* read).toMatchObject({ error: "limited" })
  }).pipe(
    Effect.provide(
      usageApi((url, auth) => {
        expect(url).toBe("https://api.fireworks.ai/v1/accounts")
        expect(auth).toBe("Bearer demo")
        if (bodies.length) return Response.json(bodies.shift())
        return new Response(null, { status: statuses.shift() })
      }),
    ),
  )
})

it.effect("LocalAI user keys read only their own loopback server and keep model limits separate", () => {
  const calls: string[] = []
  const key = "lai-" + "a".repeat(64)
  const other = "lai-" + "b".repeat(64)
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const local = (token: string, url = "http://localhost:8080/v1") =>
      apiEntry("localai", token, url, "openai-compatible")
    const first = yield* local(key)
    const second = yield* local(other, "http://127.0.0.1:8080/v1")
    const entries = [
      first,
      second,
      yield* local("legacy"),
      yield* local(key, "http://localhost:8081/v1"),
      yield* local(key, "https://gateway.invalid/v1"),
    ]
    expect(yield* remote.refresh(entries, true)).toBe(true)
    const data = yield* remote.cached(entries)
    expect(data.size).toBe(2)
    expect(data.get(first.connection.id)).toMatchObject([
      { scope: { type: "account" }, unit: "requests", remaining: 7, window: { type: "rolling", durationMs: 86400000 } },
      {
        scope: { type: "model", modelID: "demo" },
        unit: "tokens",
        used: 101,
        remaining: 0,
        window: { durationMs: 5400000 },
      },
    ])
    expect(data.get(first.connection.id)?.some((row) => row.resetsAt !== undefined)).toBe(false)
    expect(data.get(second.connection.id)).toMatchObject([{ error: "permission" }])
    expect(yield* remote.refresh(entries, false)).toBe(false)
    expect(calls.sort()).toEqual(["http://127.0.0.1:8080/api/auth/quota", "http://localhost:8080/api/auth/quota"])
  }).pipe(
    Effect.provide(
      usageApi((url, auth) => {
        calls.push(url)
        if (url.startsWith("http://127.0.0.1:")) {
          expect(auth).toBe(`Bearer ${other}`)
          return new Response(null, { status: 403 })
        }
        expect(auth).toBe(`Bearer ${key}`)
        return Response.json({
          quotas: [
            { model: "", max_requests: 10, current_requests: 3, max_total_tokens: null, window: "1d" },
            {
              model: "demo",
              max_total_tokens: 100,
              current_total_tokens: 101,
              window: "1h30m0s",
              resets_at: "2026-01-01T00:00:00Z",
            },
            { model: "", max_requests: 1, current_requests: 0, window: "invalid" },
          ],
        })
      }),
    ),
  )
})

it.effect("compatible routes never acquire a quota endpoint by name or hostname", () => {
  const calls: string[] = []
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const routes = [
      ["cursor", "https://gateway.invalid/v1"],
      ["custom", "https://llm.chutes.ai/v1"],
      ["custom-chat", "https://chat.invalid/v1"],
      ["custom-messages", "https://messages.invalid/v1"],
      ["custom-bearer", "https://messages.invalid/v1"],
      ["late-plugin", "https://plugin.invalid/v1"],
      ["gateway", "https://gateway.invalid/v1"],
      ["anthropic", "https://messages.invalid/v1"],
      ["openai", "https://gateway.invalid/v1"],
      ["synthetic", "https://gateway.invalid/v1"],
      ["ollama", "http://127.0.0.1:11434/v1"],
      ["lmstudio", "http://127.0.0.1:1234/v1"],
      ["llama.cpp", "http://127.0.0.1:8080/v1"],
      ["vllm", "http://127.0.0.1:8000/v1"],
      ["localai", "http://localhost:8080/v1"],
    ]
    const identify = yield* UsageRegistry.Identity
    const entries = yield* Effect.forEach(routes, ([name, url]) =>
      apiEntry(name, "private", url).pipe(
        Effect.map((entry) => {
          const bearer = name === "custom-bearer"
          const messages = bearer || name === "custom-messages" || name === "anthropic"
          const route = {
            ...entry.route,
            credential: bearer ? undefined : entry.route.credential,
            provider: {
              ...entry.route.provider!,
              package: messages
                ? "@opencode/ai/providers/anthropic-compatible"
                : "@opencode/ai/providers/openai-compatible",
              settings: bearer ? { baseURL: url, authToken: "private" } : { baseURL: url },
            },
          }
          return { route, connection: { ...entry.connection, ...identify(route) } }
        }),
      ),
    )
    expect(yield* remote.refresh(entries, true)).toBe(false)
    expect((yield* remote.cached(entries)).size).toBe(0)
    expect(calls).toEqual([])
  }).pipe(
    Effect.provide(
      usageApi((url) => {
        calls.push(url)
        return Response.error()
      }),
    ),
  )
})
