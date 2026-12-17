import { UsageSubscriptions } from "@opencode/core/usage/subscriptions"
import { expect, test } from "bun:test"
import { Agent } from "@opencode/core/agent"
import { Flag } from "@opencode/core/flag"
import { Provider } from "@opencode/schema/provider"
import { Model } from "@opencode/schema/model"
import { Integration } from "@opencode/schema/integration"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Location } from "@opencode/core/location"
import { Plugin } from "@opencode/core/plugin"
import { PluginHost } from "@opencode/core/plugin/host"
import { Quota } from "@opencode/core/quota"
import { Strategies } from "@opencode/core/quota/strategies"
import { Session } from "@opencode/core/session"
import { SessionMessage } from "@opencode/core/session/message"
import { Tool } from "@opencode/core/tool"
import { QuotaTool } from "@opencode/core/tool/plugin/quota"
import { UsageMonitor } from "@opencode/core/usage/service"
import { Effect } from "effect"
import { testEffect } from "./lib/effect"
import { PluginTestLayer, makePluginTestLayer } from "./plugin/fixture"

const it = testEffect(PluginTestLayer)

test("provider priorities outrank remaining share but never revive a stale subscription", () => {
  const id = Model.ID.make("demo")
  const current = { providerID: Provider.ID.make("other"), id }
  const providers = ["openai", "google-ai-plan"]
  const models = providers.map((provider) => Model.Info.default(Provider.ID.make(provider), id))
  const cards = providers.map((providerID, index) => ({
    providerID,
    cardID: providerID === "openai" ? "openai:demo" : undefined,
    stale: false,
    windows: [{ rowID: "week", kind: "quota" as const, remainingPercent: index ? 95 : 20 }],
  }))
  const first = () => Strategies.candidates(models, current, cards, 100, "text", providers)[0]?.ref.providerID
  expect(first()).toBe(Provider.ID.openai)
  providers.reverse()
  expect(first()).toBe(Provider.ID.make("google-ai-plan"))
  cards[1].stale = true
  expect(first()).toBe(Provider.ID.openai)
  cards[0].cardID = undefined
  expect(first()).toBeUndefined()
})

it.live("five persisted profiles choose different first actions with the same resources", () =>
  Effect.gen(function* () {
    const quota = yield* Quota.Service
    const scope = "global"
    const cases = [
      ["economy", false, "free"],
      ["balanced", true, "subscription"],
      ["continuous", true, "reset"],
      ["manual", false, "ask"],
      ["custom", true, "wait"],
    ] as const
    for (const [profile, enabled] of cases) {
      const initial = yield* quota.strategies({ scope, change: { profile } })
      expect(Strategies.enabled(initial, "autoReset")).toBe(false)
      yield* quota.strategies({ scope, change: { strategy: "autoReset", forProfile: profile, enabled } })
    }
    yield* quota.strategies({ scope, change: { order: ["wait", "free", "subscription", "reset"] } })
    for (const [profile, enabled, expected] of cases) {
      const settings = yield* quota.strategies({ scope, change: { profile } })
      expect(Strategies.enabled(settings, "autoReset")).toBe(enabled)
      const actions: string[] = []
      const choose = (choice?: string) =>
        Strategies.retry(
          Effect.succeed(settings),
          2000,
          Effect.sync(() => {
            actions.push("reset")
            return "reset"
          }),
          (action) => {
            actions.push(action)
            return true
          },
          choice,
        )
      const delay = yield* choose()
      expect(delay).toBe(expected === "ask" ? undefined : expected === "wait" ? 2000 : 0)
      expect(actions).toEqual(expected === "ask" || expected === "wait" ? [] : [expected])
      if (profile !== "manual") continue
      expect(yield* choose("reset")).toBeUndefined()
      expect(yield* choose("free")).toBe(0)
      expect(actions).toEqual(["free"])
    }
  }),
)

it.live("profiles retain independent reset permissions and a custom order across project overrides", () =>
  Effect.gen(function* () {
    const quota = yield* Quota.Service
    const global = { scope: "global" } as const
    expect(Strategies.policy(yield* quota.strategies(global))?.profile).toBe("balanced")
    for (const profile of ["economy", "balanced", "continuous", "manual", "custom"] as const) {
      const settings = yield* quota.strategies({ ...global, change: { profile } })
      expect(Strategies.enabled(settings, "autoReset")).toBe(false)
      if (profile !== "economy" && profile !== "manual")
        yield* quota.strategies({ ...global, change: { strategy: "autoReset", enabled: true, forProfile: profile } })
    }
    const order = ["wait", "reset", "free", "subscription"] as const
    yield* quota.strategies({ ...global, change: { order } })
    const project = { scope: "project" } as const
    const providers = [Provider.ID.make("zai-coding-plan"), Provider.ID.make("google-ai-plan")]
    yield* quota.strategies({ ...global, change: { providers } })
    yield* quota.strategies({ ...global, change: { strategiesEnabled: false } })
    const disabled = yield* quota.strategies(project)
    expect(Strategies.policy(disabled)).toBeUndefined()
    expect(Strategies.enabled(disabled, "wait")).toBe(false)
    expect(yield* quota.strategies({ ...project, change: { strategiesEnabled: true } })).toBeNull()
    yield* quota.strategies({ ...global, change: { strategiesEnabled: true } })
    expect(Strategies.policy(yield* quota.strategies(project))).toMatchObject({ providers, providersSource: "global" })
    yield* quota.strategies({ ...project, change: { providers: providers.toReversed() } })
    expect(Strategies.policy(yield* quota.strategies(project))?.providers).toEqual(providers.toReversed())
    yield* quota.strategies({ ...project, change: { providers: null } })
    expect(Strategies.policy(yield* quota.strategies(project))?.providers).toEqual(providers)
    yield* quota.strategies({ ...global, change: { providers: null } })
    const manual = yield* quota.strategies({ ...project, change: { profile: "manual" } })
    expect(Strategies.enabled(manual, "autoReset")).toBe(false)
    expect(yield* Strategies.retry(Effect.succeed(manual), 1000)).toBeUndefined()
    const restored = yield* quota.strategies({ ...project, change: { profile: null } })
    expect(Strategies.policy(restored)).toMatchObject({ profile: "custom", source: "global", order })
    expect(Strategies.enabled(restored, "autoReset")).toBe(true)
    expect(yield* Strategies.retry(Effect.succeed(restored), 1000, Effect.die("unexpected debit"))).toBe(1000)
    const continuous = yield* quota.strategies({ ...project, change: { profile: "continuous" } })
    expect(yield* Strategies.retry(Effect.succeed(continuous), 1000, Effect.succeed("reset"))).toBe(0)
    expect(yield* Strategies.retry(Effect.succeed(continuous), 1000, Effect.succeed("uncertain"))).toBe("stop")
    expect(
      yield* quota.strategies({
        ...project,
        change: { strategy: "autoReset", enabled: false, forProfile: "balanced" },
      }),
    ).toBeNull()
  }),
)

it.live("explicit false overrides project and global switches, and subagents inherit the parent live", () =>
  Effect.gen(function* () {
    const quota = yield* Quota.Service
    const sessions = yield* Session.Service
    const location = yield* Location.Service
    const parent = yield* sessions.create({ location: { directory: location.directory } })
    const child = yield* sessions.create({ parentID: parent.id })
    const scope = { scope: "session", sessionID: parent.id } as const
    const inherited = quota.strategies({ ...scope, sessionID: child.id })
    expect((yield* inherited)?.map((item) => item.enabled)).toEqual([false, false, true, false, true, false])
    yield* quota.strategies({ scope: "global", change: { strategy: "autoReset", enabled: true } })
    yield* quota.strategies({ scope: "project", change: { strategy: "autoReset", enabled: false } })
    yield* quota.strategies({ scope: "project", change: { strategy: "status", enabled: true } })
    expect(Strategies.enabled(yield* inherited, "autoReset")).toBe(false)
    yield* quota.strategies({ ...scope, change: { strategy: "autoReset", enabled: true } })
    expect(yield* inherited).toContainEqual({ strategy: "autoReset", enabled: true, inherited: true })
    expect(yield* quota.recover(child.id, "toolReset", "fake", "test")).toBe("denied")
    yield* quota.strategies({ ...scope, change: { strategy: "autoReset", enabled: null } })
    expect(Strategies.enabled(yield* inherited, "autoReset")).toBe(false)
    expect(Strategies.enabled(yield* inherited, "status")).toBe(true)
    yield* quota.strategies({ scope: "global", change: { minutes: 45 } })
    yield* quota.strategies({ scope: "project", change: { strategy: "wait", enabled: true } })
    expect(Strategies.wait(yield* inherited, 2_700_000)).toBe(2_700_000)
    yield* quota.strategies({ ...scope, change: { minutes: 2 } })
    expect(Strategies.wait(yield* inherited, 120_001)).toBeUndefined()
    expect(Strategies.wait(yield* inherited, 60_000)).toBe(60_000)
    yield* quota.strategies({ ...scope, change: { minutes: null } })
    expect(Strategies.wait(yield* inherited, 120_001)).toBe(120_001)
    expect(Strategies.wait(yield* inherited)).toBeUndefined()
    expect(
      yield* quota.strategies({
        scope: "session",
        sessionID: Session.ID.create(),
        change: { strategy: "wait", enabled: true },
      }),
    ).toBeNull()
  }),
)

const native = testEffect(
  makePluginTestLayer(undefined, undefined, [Flag.node.replace(Flag.testLayer([], { overrides: "native_usage" }))]),
)

native.live("the registered tools enforce their own switches even through a captured snapshot", () =>
  Effect.gen(function* () {
    const quota = yield* Quota.Service
    const plugins = yield* Plugin.Service
    const registry = yield* Tool.Service
    const sessions = yield* Session.Service
    const location = yield* Location.Service
    const session = yield* sessions.create({ location: { directory: location.directory } })
    const host = yield* PluginHost.make(plugins, "test")
    yield* QuotaTool.Plugin.effect(host)
    const snapshot = yield* registry.snapshot(undefined, {
      tools: { direct: new Set(["quota_status", "quota_alternatives", "quota_reset"]), hidden: new Set() },
    })
    const call = (name: string, input: Record<string, string | number> = {}) =>
      snapshot.execute({
        sessionID: session.id,
        agent: Agent.ID.make("build"),
        messageID: SessionMessage.ID.create(),
        call: { type: "tool-call", id: "fixture", name, input },
      })
    expect(yield* call("quota_reset")).toMatchObject({ output: "disabled" })
    expect(yield* call("quota_status")).toMatchObject({ output: "disabled" })
    yield* quota.strategies({ scope: "global", change: { strategy: "status", enabled: true } })
    expect(yield* call("quota_status")).toMatchObject({ output: expect.stringContaining('"subscriptions":') })
    expect(yield* call("quota_status", { start: 10, end: 10 })).toMatchObject({ output: "invalid period" })
    const result = yield* call("quota_status", { providerID: "absent", start: 10, end: 100 })
    expect(result.output).toContain('"connections":[]')
    expect(result.output).toContain('"period":{"start":10,"end":100')
    expect(yield* call("quota_alternatives")).toMatchObject({ output: "disabled" })
    const monitor = yield* UsageMonitor.Service
    yield* monitor.privacy({ polling: { providers: ["private-route"] } })
    yield* monitor.privacy({ analytics: false })
    const limited = yield* call("quota_status", { providerID: "absent", start: 10, end: 100 })
    expect(limited.output).toContain('"analytics":false')
    expect(limited.output).toContain('"subscriptions":[]')
    expect(limited.output).not.toMatch(/requestsLast60s|"period"|private-route/)
  }),
)

test("status isolates model routes and pool members and omits private labels and raw IDs", () => {
  const providerID = Provider.ID.make("atlas")
  const id = Model.ID.make("pro")
  const connection = {
    providerID,
    integrationID: Integration.ID.make("atlas"),
    name: "secret label",
    accountID: "secret owner",
    method: "key",
    active: true,
    needsAuth: false,
  } as const
  const quota: UsageLimits.Measurement = {
    scope: { type: "pool", id: "secret pool" },
    resource: "quota",
    unit: "percent",
    source: "official",
    state: "known",
    observedAt: 15,
    remaining: 70,
    window: { type: "unknown" },
    custom: { name: "secret custom" },
  }
  const result = QuotaTool.status(
    {
      observedAt: 15,
      activity: [
        { connection: { ...connection, id: "secret default" }, requests: [10], measurements: [] },
        { connection: { ...connection, id: "secret pro", modelIDs: [id] }, requests: [], measurements: [] },
      ],
      pools: [
        {
          id: "secret pool",
          connections: ["secret pro", "secret default"],
          measurements: [quota, { ...quota, scope: { ...quota.scope, modelID: Model.ID.make("other") } }],
        },
      ],
    },
    { providerID, modelID: id },
    [{ providerID, id }],
  )
  expect(result.connections).toMatchObject([{ requestsLast60s: 0, active: true }])
  expect(result.pools).toMatchObject([{ connections: [1], measurements: [{ remaining: 70 }] }])
  expect(result.subscriptions).toMatchObject([{ providerID, windows: [{ remainingPercent: 70 }] }])
  expect(JSON.stringify(result)).not.toContain("secret")
})

test("quota_status follows the selected account without exposing history when analytics is off", () => {
  const providerID = Provider.ID.make("atlas")
  const id = Model.ID.make("pro")
  const snapshot = (selected: number): UsageLimits.Snapshot => ({
    observedAt: 100,
    privacy: { analytics: false, remote: true, days: 31 },
    activity: [1, 2].map((ordinal) => ({
      connection: {
        id: `internal-${ordinal}`,
        ordinal,
        providerID,
        integrationID: Integration.ID.make("atlas"),
        name: "private",
        method: "key",
        active: selected === ordinal,
        needsAuth: false,
      },
      requests: [30, 60],
      measurements: [],
    })),
    pools: [],
  })
  const read = (selected: number, modelID: string) =>
    QuotaTool.status(snapshot(selected), { providerID, modelID }, [{ providerID, id }]).connections
  expect(read(1, id).filter((row) => row.active)).toMatchObject([{ ordinal: 1 }])
  const after = read(2, id)
  expect(after.filter((row) => row.active)).toMatchObject([{ ordinal: 2 }])
  expect(JSON.stringify(after)).not.toMatch(/requestsLast60s|internal-|private/)
  expect(read(2, "unknown")).toEqual([])
})

test("legacy cards retain reset credits, named windows and retry deadlines without inventing allowance", () => {
  const metric: UsageLimits.Measurement = {
    resource: "quota",
    scope: { type: "connection", id: "private" },
    window: { type: "rolling", durationMs: 18000000 },
    state: "known",
    unit: "requests",
    limit: 20,
    remaining: 5,
    source: "official",
    observedAt: 100,
  }
  const result = QuotaTool.status(
    {
      observedAt: 100,
      pools: [],
      activity: ["opencode-go", "openai", "subq"].map((id) => ({
        connection: {
          id,
          name: id,
          method: "key",
          providerID: Provider.ID.make(id),
          integrationID: Integration.ID.make(id),
          active: true,
          needsAuth: false,
        },
        requests: [],
        measurements:
          id === "subq"
            ? []
            : id === "openai"
              ? [
                  { ...metric, resource: "resets", unit: "credits", remaining: 0 },
                  { ...metric, resource: "access", unit: "status", retryAt: 110 },
                  { ...metric, resource: "access", unit: "status", retryAt: 130 },
                ]
              : [metric, { ...metric, meter: "weekly", conflict: true }],
      })),
    },
    {},
    [],
  )
  expect(result.subscriptions[0].billing).toBe("subscription")
  expect(result.subscriptions[0].windows[0]).toMatchObject({
    kind: "quota",
    rowID: "rolling",
    window: "five_hour",
    remainingPercent: 25,
  })
  expect(result.subscriptions[0].windows[1].remainingPercent).toBeUndefined()
  expect(result.subscriptions[1]).toMatchObject({ banked: { count: 0, credits: [] }, retryAt: 130 })
  expect(result.subscriptions[2]).toMatchObject({ billing: "metered", windows: [], stale: true })
})

test("a failed refresh without cooldown and a metered source cannot become alternatives", () => {
  const metric: UsageLimits.Measurement = {
    resource: "quota",
    unit: "percent",
    remaining: 80,
    state: "known",
    source: "official",
    observedAt: 1,
    scope: { type: "connection", id: "private" },
    window: { type: "rolling", durationMs: 604800000 },
  }
  const cards = [
    UsageSubscriptions.card("subq", [metric], false),
    UsageSubscriptions.card("openai", [{ ...metric, error: "offline" }], false),
    UsageSubscriptions.card("github-copilot", [metric], false),
  ]
  expect(Strategies.alternatives(cards, "github-copilot")).toEqual([])
})

test("alternatives exclude unknown, stale, current, metered and exhausted windows", () => {
  const card = {
    providerID: "test",
    cardID: "x",
    stale: false,
    windows: [{ rowID: "5h", kind: "quota" as const, remainingPercent: 70 }],
  }
  expect(
    Strategies.alternatives(
      [
        { ...card, providerID: "openai" },
        { ...card, stale: true },
        { ...card, billing: "metered" },
        { ...card, windows: [] },
        { ...card, windows: [...card.windows, { rowID: "week", kind: "quota" }] },
        { ...card, windows: [...card.windows, { rowID: "week", kind: "quota", remainingPercent: 0 }] },
        { ...card, windows: [...card.windows, { rowID: "rpm", kind: "rate_limit", remainingPercent: 0 }] },
        { ...card, windows: [...card.windows, { rowID: "rpm", kind: "rate_limit" }] },
        { ...card, providerID: "copilot" },
      ],
      "openai",
    ),
  ).toEqual([{ provider: "github-copilot", remainingPercent: 70 }])
})
