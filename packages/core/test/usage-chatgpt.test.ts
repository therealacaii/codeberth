import { expect } from "bun:test"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Credential } from "@opencode/schema/credential"
import { Location } from "@opencode/core/location"
import { AbsolutePath } from "@opencode/core/schema"
import { Integration } from "@opencode/core/integration"
import { Provider } from "@opencode/core/provider"
import { Model } from "@opencode/schema/model"
import { UsageTransport } from "@opencode/core/usage/transport"
import { ChatGPTUsage } from "@opencode/core/usage/chatgpt"
import { UsageMeasure } from "@opencode/core/usage/measure"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { UsageRemote } from "@opencode/core/usage/remote"
import { UsageSource } from "@opencode/core/usage/source"
import { UsageSubscriptions } from "@opencode/core/usage/subscriptions"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { LayerNodePlatform } from "@opencode/util/effect/app-node-platform"
import { Deferred, Effect, Fiber, Layer } from "effect"
import { TestClock } from "effect/testing"
import { HttpClient, HttpClientResponse } from "effect/http"
import { it } from "./lib/effect"

const integrationID = Integration.ID.make("openai")
const provider = {
  ...Provider.Info.empty(Provider.ID.openai),
  package: "@opencode/ai/providers/openai/responses",
  settings: { baseURL: "https://chatgpt.com/backend-api/codex" },
  headers: { "chatgpt-account-id": "private-active" },
}

function login(name: string, method = "chatgpt-browser"): UsageRegistry.Entry {
  return {
    connection: {
      id: name,
      name: "OpenAI",
      integrationID,
      providerID: provider.id,
      method: "oauth",
      active: false,
      needsAuth: false,
    },
    route: {
      integrationID,
      provider,
      credential: {
        type: "oauth",
        methodID: Integration.MethodID.make(method),
        expires: 0,
        access: `token-${name}`,
        refresh: "private-refresh",
        metadata: { accountID: `private-${name}` },
      },
    },
  }
}

it.effect("Codex reset dates belong to the requested login, with an independent retry deadline", () =>
  Effect.gen(function* () {
    let count = 3
    const calls: string[] = []
    const http = HttpClient.make((request) => {
      expect(request.headers.authorization).toBe("Bearer token-secondary")
      expect(request.headers["chatgpt-account-id"]).toBe("private-secondary")
      const reply = (response: Response) => Effect.succeed(HttpClientResponse.fromWeb(request, response))
      if (request.url.endsWith("/usage"))
        return reply(
          Response.json({
            plan_type: "plus",
            rate_limit: { primary_window: { used_percent: 36, limit_window_seconds: 18000 } },
            rate_limit_reset_credits: { available_count: count },
          }),
        )
      calls.push(request.url)
      if (calls.length === 2) return reply(new Response(null, { status: 429, headers: { "retry-after": "9" } }))
      if (calls.length === 3)
        return reply(Response.json({ account_id: "other", credits: [{ status: "available", expires_at: null }] }))
      return reply(
        Response.json({
          credits: [
            { status: "available", expires_at: "invalid" },
            { status: "redeemed", expires_at: null },
            { status: "available", expires_at: null, id: "private-token" },
            { status: "available", expires_at: "1970-01-01T00:01:00Z", title: "private-title" },
            { status: "available", expires_at: "1970-01-01T00:00:00Z" },
          ],
        }),
      )
    })
    const layer = AppNodeBuilder.build(LayerNode.group([UsageRemote.node, UsageRegistry.identity]), [
      Location.node.replace(Location.boundNode({ directory: AbsolutePath.make("/fixture") })),
      LayerNodePlatform.httpClient.replace(Layer.succeed(HttpClient.HttpClient, http)),
    ])
    yield* Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const identify = yield* UsageRegistry.Identity
      const entry = login("secondary")
      const route: UsageRegistry.Route = {
        ...entry.route,
        connection: { type: "credential", id: Credential.ID.make("private-id"), label: "Secondary", method: "oauth" },
      }
      const connection = { ...entry.connection, ...identify(route) }
      const targets = [{ route, connection }]
      const refresh = Effect.gen(function* () {
        yield* remote.refresh(targets, true)
        const measurements = (yield* remote.cached(targets)).get(connection.id)!
        expect(JSON.stringify(measurements)).not.toContain("private")
        return UsageSubscriptions.list(
          UsageMeasure.snapshot([{ connection, requests: [], measurements }], 0),
          targets,
        )[0]
      })
      const card = yield* refresh
      expect(card).toMatchObject({
        planLabel: "Plus",
        stale: false,
        windows: [{ remainingPercent: 64, window: "five_hour" }],
        banked: { count, credits: [{ expiresAt: 60000 }, { expiresAt: null }, {}] },
      })
      expect(card.cardID).toBe("openai:9e605cba49862d047550b059147d866fc460fa883a2165c1f23f5bd3cf60128a")
      expect(yield* refresh).toMatchObject({ stale: false, banked: { count, credits: [] } })
      expect((yield* refresh).windows[0].remainingPercent).toBe(64)
      expect(calls).toEqual(Array(2).fill("https://chatgpt.com/backend-api/wham/rate-limit-reset-credits"))
      yield* TestClock.adjust(9000)
      expect((yield* refresh).banked?.credits).toEqual([])
      count = 0
      expect((yield* refresh).banked).toEqual({ count, credits: [] })
      expect(calls).toHaveLength(3)
    }).pipe(Effect.provide(layer))
  }),
)

it.effect("ChatGPT refresh keeps the last successful balance through errors, then replaces it", () =>
  Effect.gen(function* () {
    let calls = 0
    const stalled = yield* Deferred.make<void>()
    const http = HttpClient.make((request) => {
      const reply = (response: Response) => Effect.succeed(HttpClientResponse.fromWeb(request, response))
      switch (++calls) {
        case 1:
          return reply(Response.json({ credits: { balance: "8" } }))
        case 2:
          return reply(new Response(null, { status: 429, headers: { "retry-after": "5" } }))
        case 3:
          return reply(new Response(null, { status: 401 }))
        case 4:
          return reply(Response.json({ unexpected: "private-body" }))
        case 5:
          return Deferred.succeed(stalled, undefined).pipe(Effect.andThen(Effect.never))
        default:
          return reply(Response.json({ credits: { balance: "0" } }))
      }
    })
    const layer = AppNodeBuilder.build(LayerNode.group([UsageRemote.node, UsageRegistry.identity]), [
      Location.node.replace(Location.boundNode({ directory: AbsolutePath.make("/fixture") })),
      LayerNodePlatform.httpClient.replace(Layer.succeed(HttpClient.HttpClient, http)),
    ])
    yield* Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const identify = yield* UsageRegistry.Identity
      const entry = login("secondary")
      const connection = { ...entry.connection, ...identify(entry.route) }
      const targets = [{ ...entry, connection }]
      const refresh = remote.refresh(targets, true)
      const rows = remote.cached(targets).pipe(Effect.map((result) => result.get(connection.id)))
      yield* refresh
      expect(yield* remote.refresh(targets, false)).toBe(false)
      yield* TestClock.adjust(1000)
      for (const error of ["limited", "auth", "invalid", "timeout"]) {
        const fiber = yield* refresh.pipe(Effect.forkChild({ startImmediately: true }))
        if (error === "timeout") {
          yield* Deferred.await(stalled)
          yield* TestClock.adjust("10 seconds")
        }
        expect(yield* Fiber.join(fiber)).toBe(true)
        const result = yield* rows
        expect(result).toHaveLength(2)
        expect(result?.find((item) => item.resource === "balance")).toMatchObject({
          error,
          remaining: 8,
          state: "stale",
          successfulAt: 0,
        })
        if (error === "limited") {
          expect(yield* refresh).toBe(false)
          yield* TestClock.adjust("5 seconds")
        }
      }
      yield* refresh
      expect(yield* rows).toMatchObject([{ resource: "balance", state: "known", remaining: 0 }])
      yield* remote.refresh([{ ...entry, connection: { ...connection, needsAuth: true } }], true)
      expect((yield* rows)?.[0]).toMatchObject({ state: "denied", error: "auth" })
      expect(calls).toBe(6)
    }).pipe(Effect.provide(layer))
  }),
)

// Synthetic payloads based on openai/codex c618b100, app-server/tests/suite/v2/rate_limits.rs.
function read(body: unknown) {
  const http = HttpClient.make((request) => Effect.succeed(HttpClientResponse.fromWeb(request, Response.json(body))))
  return UsageSource.read(http, login("one"), ChatGPTUsage.source)
}

it.effect("OpenAI API project headers isolate readings without implying a shared pool for two keys", () =>
  Effect.gen(function* () {
    const identify = yield* UsageRegistry.Identity
    const route = (key: string, headers: Record<string, string>, settings = {}) =>
      identify({
        integrationID,
        credential: { type: "key", key },
        provider: { ...provider, settings: { baseURL: ChatGPTUsage.apiBase, ...settings }, headers },
      })
    const headers = { "OpenAI-Project": "private-project" }
    const first = route("private-key", headers)
    const second = route("other-key", headers)
    expect(first).toEqual(route("private-key", { "openai-project": "private-project" }))
    const ids = [
      first,
      second,
      route("private-key", { "OpenAI-Project": "other" }),
      route("private-key", { ...headers, "OpenAI-Organization": "other" }),
      route("private-key", {}, { project: "one" }),
      route("private-key", {}, { project: "two" }),
    ]
    expect(new Set(ids.map((entry) => entry.id)).size).toBe(ids.length)
    const rows = [first, second].map(({ id }, index) => ({
      connection: { ...login(id).connection, method: "key" as const },
      requests: [],
      measurements: UsageTransport.response(
        { id, modelID: Model.ID.make("demo") },
        200,
        { "x-ratelimit-remaining-project-tokens": String(index) },
        0,
      ),
    }))
    const snapshot = UsageMeasure.snapshot(rows, 1)
    expect(snapshot.pools).toEqual([])
    expect(snapshot.activity.map((row) => row.measurements[0].remaining)).toEqual([0, 1])
    expect(JSON.stringify(snapshot)).not.toContain("private-")
  }).pipe(
    Effect.provide(
      AppNodeBuilder.build(UsageRegistry.identity, [
        Location.node.replace(Location.boundNode({ directory: AbsolutePath.make("/fixture") })),
      ]),
    ),
  ),
)

it.effect("only the chosen ChatGPT account can supply its usage, even when the active provider changes", () =>
  Effect.gen(function* () {
    const identify = yield* UsageRegistry.Identity.pipe(
      Effect.provide(
        AppNodeBuilder.build(UsageRegistry.identity, [
          Location.node.replace(Location.boundNode({ directory: AbsolutePath.make("/fixture") })),
        ]),
      ),
    )
    const one = login("one")
    const two = login("two", "chatgpt-headless")
    const api = { ...one.route, credential: { type: "key" as const, key: "private-key" } }
    const overlay = (route: UsageRegistry.Route, baseURL: string) => ({
      ...route,
      provider: { ...provider, settings: { baseURL }, headers: {} },
    })
    for (const route of [one.route, two.route, api]) {
      expect(identify(overlay(route, "https://api.openai.com/v1"))).toEqual(identify(route))
      expect(identify(overlay(route, "https://proxy.invalid/v1")).id).not.toBe(identify(route).id)
    }
    expect(identify(one.route).accountID).not.toBe(identify(two.route).accountID)
    expect(identify({ ...api, credential: { type: "key", key: "replaced" } }).id).not.toBe(identify(api).id)
    const sent: string[] = []
    const http = HttpClient.make((request) => {
      sent.push(`${request.url} ${request.headers.authorization} ${request.headers["chatgpt-account-id"]}`)
      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          Response.json({
            account_id: "private-one",
            credits: { balance: "8" },
          }),
        ),
      )
    })
    const check = (entry: UsageRegistry.Entry) => UsageSource.read(http, entry, ChatGPTUsage.source)
    expect(yield* check(one)).toMatchObject([{ remaining: 8, scope: { type: "connection", id: "one" } }])
    expect(yield* check(two)).toMatchObject([{ error: "invalid", scope: { id: "two" } }])
    expect(yield* check({ ...one, route: api })).toEqual([])
    expect(yield* check({ ...two, route: overlay(two.route, "https://proxy.invalid/v1") })).toEqual([])
    expect(sent).toEqual(
      ["one", "two"].map((id) => `https://chatgpt.com/backend-api/wham/usage Bearer token-${id} private-${id}`),
    )
  }),
)

it.effect("separate plan windows, metered features, credit balance, resets and personal budget", () =>
  Effect.gen(function* () {
    const primary_window = { used_percent: 100, reset_at: 20, limit_window_seconds: 18000 }
    const rows = yield* read({
      account_id: "private-one",
      user_id: "private-user",
      plan_type: "team",
      rate_limit: {
        allowed: false,
        primary_window,
        secondary_window: { used_percent: 0, reset_after_seconds: 3600, limit_window_seconds: 604800 },
      },
      additional_rate_limits: [
        { metered_feature: "private-meter", rate_limit: { primary_window: { ...primary_window, used_percent: 11 } } },
        { metered_feature: "other", rate_limit: { primary_window: { ...primary_window, used_percent: 29 } } },
      ],
      credits: { balance: "0", has_credits: false, unlimited: false },
      rate_limit_reset_credits: { available_count: 2 },
      spend_control: {
        reached: false,
        individual_limit: { unit: "usd", limit: "25", used: "8.75", remaining: "16.25" },
      },
    })
    const values = UsageMeasure.reconcile(rows, 19999)
    expect(values.filter((row) => row.resource === "quota").map((row) => row.remaining)).toEqual([0, 100, 89, 71])
    expect(values[0]).toMatchObject({
      state: "known",
      plan: "Business",
      resetsAt: 20000,
      window: { durationMs: 18000000 },
    })
    expect(values[1]).toMatchObject({ resetsAt: 3600000, window: { durationMs: 604800000 } })
    expect(values.find((row) => row.resource === "balance")).toMatchObject({ unit: "credits", remaining: 0 })
    expect(values.find((row) => row.resource === "resets")).toMatchObject({ remaining: 2 })
    expect(values.find((row) => row.resource === "access")).toMatchObject({ blocked: true })
    expect(values.find((row) => row.resource === "budget")).toMatchObject({
      currency: "USD",
      limit: 25,
      used: 8.75,
      remaining: 16.25,
    })
    expect(UsageMeasure.reconcile(rows, 20000)[0].state).toBe("stale")
    expect(JSON.stringify(values)).not.toContain("private-")
  }),
)

it.effect("unavailable fields never imply zero, a fixed plan capacity or a known currency", () =>
  Effect.gen(function* () {
    const rows = yield* read({
      plan_type: "private-unknown",
      rate_limit: {
        primary_window: { used_percent: -1 },
        secondary_window: { used_percent: 12.5 },
      },
      additional_rate_limits: [null, 1, { metered_feature: 5 }],
      credits: { unlimited: true, balance: "0" },
      spend_control: { individual_limit: { unit: "future", limit: "100" } },
    })
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ slot: "secondary", remaining: 87.5, window: { type: "unknown" } })
    expect(rows[0].plan).toBeUndefined()
    expect(rows[0].resetsAt).toBeUndefined()
    expect(rows[1].state).toBe("unlimited")
    expect(rows[1].remaining).toBeUndefined()
    expect(yield* read({ credits: { has_credits: true } })).toMatchObject([{ state: "unknown" }])
    expect(yield* read({ rate_limit: { primary_window: { used_percent: 105 } } })).toMatchObject([{ error: "invalid" }])
    expect(yield* read({ plan_type: "pro", future: "private" })).toMatchObject([{ error: "invalid" }])
  }),
)
