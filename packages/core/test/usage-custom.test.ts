import { expect, test } from "bun:test"
import { Usage } from "@opencode/ai/effect"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Flag } from "@opencode/core/flag"
import { Provider } from "@opencode/core/provider"
import { AbsolutePath } from "@opencode/core/schema"
import { UsageMonitor } from "@opencode/core/usage/service"
import { UsagePricing } from "@opencode/core/usage/pricing"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { UsageTransport } from "@opencode/core/usage/transport"
import { Money } from "@opencode/schema/money"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { Global } from "@opencode/util/global"
import { CustomMapping } from "@opencode/core/usage/custom-mapping"
import { UsageRemote } from "@opencode/core/usage/remote"
import { UsageSource } from "@opencode/core/usage/source"
import { CustomUsage } from "@opencode/core/usage/custom"
import { UsageHistory } from "@opencode/core/usage/history"
import { Location } from "@opencode/core/location"
import { Model } from "@opencode/core/model"
import { TestClock } from "effect/testing"
import { Effect } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { apiEntry, usageApi } from "./fixture/usage-api"
import { it } from "./lib/effect"

const config = `${import.meta.dir}/fixture/custom-usage`
it.effect("declared custom quota APIs use the bound model credential, including Messages bearer tokens", () =>
  Effect.gen(function* () {
    const calls: string[] = []
    const http = HttpClient.make((request) => {
      calls.push(request.url)
      expect(request.headers.authorization).toBe("Bearer bound-token")
      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          Response.json({
            version: "quota-v1",
            entries: [{ name: "Monthly", kind: "percent", resultType: "quota", percentRemaining: 37 }],
          }),
        ),
      )
    })
    for (const name of ["custom-chat", "custom-messages", "custom-bearer", "gateway", "late-plugin"]) {
      const messages = name === "custom-messages" || name === "custom-bearer"
      const baseURL = `https://${name}.invalid/v1`
      const row = yield* apiEntry(name, "unused", baseURL, messages ? "anthropic-compatible" : "openai-compatible")
      const settings =
        name === "custom-bearer" ? { baseURL, authToken: "bound-token" } : { baseURL, apiKey: "bound-token" }
      const entry = { ...row, route: { ...row.route, credential: undefined, model: { settings } } }
      const url = `https://${name}.invalid/quota`
      const definition = { id: name, providerId: name, label: "Plan", mode: "remote-api", format: "quota-v1", url }
      const rows = CustomUsage.validate([{ ...definition, apiKeyEnv: "BOUND" }])
      const env = { BOUND: "bound-token" }
      expect(CustomUsage.adapters(CustomUsage.validate([definition]), entry, "scope", env)).toEqual([])
      expect(CustomUsage.adapters(rows, entry, "scope", { BOUND: "different" })).toEqual([])
      const sources = CustomUsage.adapters(rows, entry, "scope", env)
      expect(sources).toHaveLength(1)
      expect(yield* UsageSource.read(http, entry, sources[0])).toMatchObject([{ source: "custom", remaining: 37 }])
      expect(calls.pop()).toBe(url)
      if (name !== "custom-bearer") continue
      const conflicting = {
        ...entry,
        route: { ...entry.route, model: { settings: { ...settings, apiKey: "another" } } },
      }
      expect(CustomUsage.adapters(rows, conflicting, "scope", env)).toEqual([])
      expect(UsageSource.accepts({ ...sources[0], custom: undefined }, entry.route)).toBe(false)
    }
  }).pipe(Effect.provide(usageApi(() => Response.error()))),
)

for (const name of ["atlas", "mapped", "router"]) {
  it.effect(`${name} custom sources respect retry-after even on manual refresh`, () => {
    const responses = [
      new Response(null, { status: 401 }),
      new Response(null, { status: 429, headers: { "retry-after": "3" } }),
      new Response(null, { status: 503 }),
    ]
    return Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const entry = yield* apiEntry(name, "demo", `https://${name}.invalid/v1`)
      const refresh = remote.refresh([entry], true)
      const read = remote.cached([entry]).pipe(Effect.map((cache) => cache.get(entry.connection.id)?.[0]))
      yield* refresh
      expect((yield* read)?.error).toBe("auth")
      yield* refresh
      expect(yield* read).toMatchObject({ error: "limited", retryAt: 3000 })
      expect(yield* refresh).toBe(false)
      expect(responses).toHaveLength(1)
      yield* TestClock.adjust("3 seconds")
      expect(yield* refresh).toBe(true)
      expect(responses).toHaveLength(0)
    }).pipe(Effect.provide(usageApi(() => responses.shift()!, config)))
  })
}
test("custom timestamps require valid calendar dates and an explicit time zone", () => {
  expect(CustomMapping.iso("2026-12-01T04:30:00.005+04:30")).toBe(Date.UTC(2026, 11, 1, 0, 0, 0, 5))
  for (const date of [
    "2026-02-29T00:00:00Z",
    "2026-11-31T12:00:00Z",
    "2026-12-01T01:00:00",
    "2026-12-01T00:00:00+14:30",
  ])
    expect(CustomMapping.iso(date)).toBeUndefined()
})

test("json-v1 paths are bounded own keys, without expressions, indexes or inherited properties", () => {
  const definition = {
    id: "mapped",
    label: "G",
    providerId: "mapped",
    mode: "remote-api",
    format: "json-v1",
    url: "https://mapped.invalid/quota",
  }
  const parse = (path: string[]) =>
    CustomUsage.definitions(
      JSON.stringify({
        quotaProviders: [
          {
            ...definition,
            adapter: {
              mappings: [
                { name: "Count", resultType: "usage", metric: { type: "value", valueType: "used", value: { path } } },
              ],
            },
          },
        ],
      }),
    )
  for (const path of [["__proto__"], ["prototype"], ["constructor"], ["0"], Array(9).fill("a")])
    expect(parse(path)).toHaveLength(0)
  const row = parse(["a.b"])[0]
  if (row.mode !== "remote-api" || !row.adapter) throw new Error("Missing adapter")
  expect(CustomMapping.read(row.adapter, { "a.b": "2", a: { b: 5 } }, "G", "secret")).toMatchObject([{ used: 2 }])
  expect(CustomMapping.read(row.adapter, Object.create({ "a.b": 3 }), "G", "secret")).toEqual([])
  expect(CustomMapping.read(row.adapter, Array(101).fill({ "a.b": 1 }), "G", "secret")).toEqual([])
})
it.effect("a mapped fallback tariff prices only the selected model and reaches the local USD windows", () =>
  Effect.gen(function* () {
    const monitor = yield* UsageMonitor.Service
    const remote = yield* UsageRemote.Service
    const catalog = yield* UsagePricing.Catalog
    const entry = yield* apiEntry("local", "fixture", "http://localhost")
    const source = (provider: string, model: string, price: number) => ({
      info: Provider.Info.empty(Provider.ID.make(provider)),
      models: [],
      environment: [],
      tariffs: { [model]: { cost: { text: { output: { price: Money.USDPerMillionTokens.make(price) } } } } },
    })
    const mapped = source("acme", "model/id", 5)
    catalog.replace([mapped])
    const send = (model: string, route = entry.route) =>
      Effect.gen(function* () {
        const observer = yield* UsageTransport.Current
        if (!observer) throw new Error("Missing SDK observer")
        yield* observer.opened()
        return { usage: Usage.make({ outputTokens: 100_000, totalTokens: 100_000 }) }
      }).pipe(UsageMonitor.observe({ usageObserver: monitor.bind(route, Model.ID.make(model), []) }))
    yield* TestClock.setTime(60_000)
    yield* send("selected")
    yield* TestClock.adjust(1)
    yield* send("other")
    catalog.replace([mapped, source("local", "selected", 10)])
    yield* TestClock.adjust(1)
    yield* send("selected")
    const rows = yield* monitor.recent()
    expect(rows).toHaveLength(3)
    expect(rows.map((row) => row.spend?.usd).sort()).toEqual([0.5, 1, undefined])
    expect(rows.find((row) => row.modelID === "other")?.spend?.usd).toBeUndefined()
    expect(rows.find((row) => row.started === 60_000)?.spend).toMatchObject({ pricing: "estimate", usd: 0.5 })
    const values = (yield* remote.cached([entry])).get(entry.connection.id)
    expect(values?.filter((item) => item.resource === "budget")).toMatchObject([
      { state: "known", used: 1.5, remaining: 3.5 },
      { state: "known", used: 1.5, remaining: 0.5 },
    ])
    yield* monitor.budget({ scope: "total", period: "day", change: { limit: 1, hard: true } })
    const before = (yield* monitor.snapshot())?.budgets
    expect(before).toMatchObject([{ used: 0, unconfirmed: 3 }])
    const local = yield* apiEntry("local", "fixture", "http://127.0.0.1:18359/v1", "openai-compatible")
    yield* TestClock.adjust(1)
    yield* send("selected", local.route)
    expect((yield* monitor.recent()).at(-1)?.spend?.usd).toBe(1)
    expect((yield* monitor.snapshot())?.budgets).toEqual(before)
  }).pipe(
    Effect.provide(
      AppNodeBuilder.build(
        LayerNode.group([UsageMonitor.node, UsageRemote.node, UsagePricing.node, UsageRegistry.identity]),
        [
          Location.node.replace(Location.boundNode({ directory: AbsolutePath.make("/fixture") })),
          Global.node.replace(Global.layerWith({ config })),
          Flag.node.replace(Flag.testLayer([], { overrides: "native_usage" })),
        ],
      ),
    ),
  ),
)

it.effect("local-estimate reads only selected models inside rolling and UTC boundaries without polling", () => {
  const calls: string[] = []
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const history = yield* UsageHistory.Service
    const location = yield* Location.Service
    const entry = yield* apiEntry("local", "fixture", "http://localhost")
    expect(remote.priceKey("local", "selected")).toBe("acme/model/id")
    expect(remote.priceKey("local", "other")).toBeUndefined()
    expect(remote.priceKey("other", "selected")).toBeUndefined()
    yield* TestClock.setTime(120000)
    for (const [i, started] of [60000, 60001, 90000, 120000].entries()) {
      const item = {
        id: `local-${i}`,
        projectID: location.project.id,
        modelID: Model.ID.make(i === 2 ? "other" : "selected"),
        stepID: `step-${i}`,
        number: 1,
        connectionID: entry.connection.id,
        operation: "chat" as const,
        started,
        ended: started,
        outcome: "completed" as const,
        spend: i ? { usd: 0.5 } : undefined,
      }
      yield* history.start(item)
      yield* history.finish(item)
    }
    yield* remote.refresh([entry], true)
    const read = remote.cached([entry]).pipe(Effect.map((cache) => cache.get(entry.connection.id)!))
    expect(yield* read).toMatchObject([
      { used: 3, remaining: 1, resetsAt: 86400000 },
      { state: "unknown", limit: 5 },
      { used: 2, remaining: 1, freshUntil: 120001 },
      { used: 1, remaining: 1 },
    ])
    yield* TestClock.adjust("1 millis")
    expect((yield* read)[2].used).toBe(1)
    expect(calls).toEqual([])
  }).pipe(
    Effect.provide(
      usageApi((url) => {
        calls.push(url)
        return Response.json({})
      }, config),
    ),
  )
})

it.effect("json-v1 applies literal paths and keeps valid fields while openrouter-key-v1 stays on its own host", () => {
  const calls: string[] = []
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const mapped = yield* apiEntry("mapped", "fixture", "https://mapped.invalid/v1")
    const router = yield* apiEntry("router", "demo", "https://router.invalid/v1")
    yield* remote.refresh([mapped, router], true)
    expect(calls.sort()).toEqual(["https://mapped.invalid/quota", "https://router.invalid/key"])
    const cache = yield* remote.cached([mapped, router])
    const values = cache.get(mapped.connection.id)!
    expect(values.slice(0, 4)).toMatchObject([
      { remaining: 0, limit: 100, unit: "requests" },
      { used: 1.25, limit: 12, currency: "USD" },
      { remaining: 70, unit: "percent", resetsAt: 1800000000000 },
      { custom: { display: "Pro" } },
    ])
    expect(values.slice(4).map((row) => row.error)).toEqual(Array(4).fill("invalid"))
    expect(JSON.stringify(values)).not.toContain("12 USD")
    expect(cache.get(router.connection.id)).toMatchObject([
      { state: "unlimited", source: "custom" },
      { resource: "spend", used: 2.5 },
    ])
  }).pipe(
    Effect.provide(
      usageApi((url) => {
        calls.push(url)
        return Response.json(
          url.endsWith("/key")
            ? { data: { limit: null, usage: 2.5 } }
            : {
                quotas: [
                  { available: "0", cents: 125, percent: 30, reset: 1800000000, plan: "Pro" },
                  { available: "1e3", cents: "12 USD" },
                ],
              },
        )
      }, config),
    ),
  )
})
const atlas = (key: string, base = "https://atlas.invalid/v1") => apiEntry("atlas", key, base, "openai-compatible")
const data = {
  version: "quota-v1",
  entries: [
    { kind: "percent", name: "Daily", resultType: "quota", percentRemaining: 0, resetTimeIso: "2027-01-01T00:00:00Z" },
    { kind: "value", name: "Spend", resultType: "spend", value: "$12.50" },
    { kind: "value", name: "Echo", resultType: "status", value: "Bearer fixture-key" },
    { kind: "percent", name: "Invalid", resultType: "quota", percentRemaining: 120 },
  ],
}

it.effect(
  "custom quota-v1 keeps display data scoped to its connection and preserves zero through failed refreshes",
  () => {
    const calls: string[] = []
    const replies = [
      Response.json(data),
      new Response(null, { status: 403 }),
      Response.json({ version: "quota-v1", entries: Array(101).fill(data.entries[0]) }),
      Response.json({ ...data, padding: "x".repeat(262144) }),
      Response.json({ ...data, entries: [] }),
      Response.json(data),
    ]
    return Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const entry = yield* atlas("fixture-key")
      const read = remote.refresh([entry], true).pipe(
        Effect.andThen(remote.cached([entry])),
        Effect.map((cache) => cache.get(entry.connection.id)!),
      )
      const rows = yield* read
      expect(calls).toEqual(["GET https://atlas.invalid/limits Bearer fixture-key"])
      expect(rows).toMatchObject([
        { source: "custom", unit: "percent", remaining: 0, resetsAt: Date.UTC(2027, 0, 1) },
        { source: "custom", custom: { name: "Atlas · Spend", display: "$12.50" } },
      ])
      expect(JSON.stringify(rows)).not.toContain("fixture-key")
      expect((yield* remote.cached([yield* atlas("replacement")])).size).toBe(0)
      for (const error of ["permission", "invalid", "invalid", "invalid"]) {
        expect(yield* read).toMatchObject([{ error }, { state: "stale", remaining: 0 }, { state: "stale" }])
      }
      expect(yield* read).toEqual(rows)
    }).pipe(
      Effect.provide(
        usageApi((url, auth, _, method) => {
          calls.push(`${method} ${url} ${auth}`)
          return replies.shift()!
        }, config),
      ),
    )
  },
)

it.effect("custom destinations reject unbound origins, redirects, invalid URLs and ambiguous definitions", () =>
  Effect.gen(function* () {
    const entry = yield* atlas("fixture-key")
    const row = {
      id: "atlas",
      label: "Atlas",
      providerId: "atlas",
      mode: "remote-api",
      format: "quota-v1",
      url: "https://other.invalid/quota",
    }
    const parse = (...quotaProviders: unknown[]) => CustomUsage.definitions(JSON.stringify({ quotaProviders }))
    const targets = (url: string) =>
      CustomUsage.adapters(parse({ ...row, url, apiKeyEnv: "ATLAS" }), entry, "scope", { ATLAS: "fixture-key" })
    expect(parse(row, row)).toEqual([])
    expect(CustomUsage.adapters(parse(row), entry, "scope")).toEqual([])
    expect(targets(row.url)).toHaveLength(1)
    const bound = parse({ ...row, apiKeyEnv: "ATLAS", modelIds: ["premium"] })
    expect(CustomUsage.adapters(bound, yield* atlas("rotated"), "scope", { ATLAS: "fixture-key" })).toEqual([])
    expect(
      CustomUsage.adapters(
        bound,
        { ...entry, connection: { ...entry.connection, modelIDs: [Model.ID.make("other")] } },
        "scope",
        { ATLAS: "fixture-key" },
      ),
    ).toEqual([])
    expect(CustomUsage.adapters(bound, entry, "scope", {})).toEqual([])
    const personal = parse({ ...row, url: "https://atlas.invalid/quota" })
    const settings = { ...entry.route.provider!, settings: { baseURL: "https://atlas.invalid", apiKey: "project-key" } }
    expect(
      CustomUsage.adapters(
        personal,
        { ...entry, route: { ...entry.route, credential: undefined, provider: settings } },
        "scope",
      ),
    ).toEqual([])
    for (const url of [
      "https://a:b@other.invalid",
      "https://other.invalid?q=1",
      "https://other.invalid/#x",
      "http://other.invalid",
      "file:///tmp/file",
      "https://bad\\path",
    ])
      expect(targets(url)).toEqual([])
    const remote = yield* UsageRemote.Service
    expect(yield* remote.refresh([yield* atlas("fixture-key", "https://other.invalid")], true)).toBe(false)
    const local = yield* apiEntry("loop", "local-key", "http://127.0.0.1:8080/v1")
    yield* remote.refresh([local], true)
    expect((yield* remote.cached([local])).get(local.connection.id)?.[0].state).toBe("unavailable")
  }).pipe(Effect.provide(usageApi(() => Response.redirect("https://other.invalid"), config))),
)
