import { expect, test } from "bun:test"
import { Agent } from "@opencode/core/agent"
import { Location } from "@opencode/core/location"
import { Plugin } from "@opencode/core/plugin"
import { PluginHost } from "@opencode/core/plugin/host"
import { Quota } from "@opencode/core/quota"
import { Strategies } from "@opencode/core/quota/strategies"
import { Session } from "@opencode/core/session"
import { SessionMessage } from "@opencode/core/session/message"
import { Tool } from "@opencode/core/tool"
import { QuotaTool } from "@opencode/core/tool/plugin/quota"
import { Effect } from "effect"
import { testEffect } from "./lib/effect"
import { PluginTestLayer } from "./plugin/fixture"

const it = testEffect(PluginTestLayer)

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
    const manual = yield* quota.strategies({ ...project, change: { profile: "manual" } })
    expect(Strategies.enabled(manual, "autoReset")).toBe(false)
    expect(yield* Strategies.retry(Effect.succeed(manual), 1000)).toBeUndefined()
    const restored = yield* quota.strategies({ ...project, change: { profile: null } })
    expect(Strategies.policy(restored)).toMatchObject({ profile: "custom", source: "global", order })
    expect(Strategies.enabled(restored, "autoReset")).toBe(true)
    expect(yield* Strategies.retry(Effect.succeed(restored), 1000, Effect.die("unexpected debit"))).toBe(1000)
    const continuous = yield* quota.strategies({ ...project, change: { profile: "continuous" } })
    expect(yield* Strategies.retry(Effect.succeed(continuous), 1000, Effect.succeed("reset"))).toBe(0)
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

it.live("the registered tools enforce their own switches even through a captured snapshot", () =>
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
    const call = (name: string) =>
      snapshot.execute({
        sessionID: session.id,
        agent: Agent.ID.make("build"),
        messageID: SessionMessage.ID.create(),
        call: { type: "tool-call", id: "fixture", name, input: "{}" },
      })
    expect(yield* call("quota_reset")).toMatchObject({ output: "disabled" })
    yield* quota.strategies({ scope: "global", change: { strategy: "status", enabled: true } })
    expect(yield* call("quota_status")).toMatchObject({ output: "unavailable" })
    expect(yield* call("quota_alternatives")).toMatchObject({ output: "disabled" })
  }),
)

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

test("dashboard errors without a cooldown and metered connections cannot become alternatives", () => {
  const rows = [{ rowId: "week", resultType: "quota", percentRemaining: 80 }]
  const cards = Quota.subscriptions({
    stale: false,
    providers: {
      cards: [
        { providerId: "subq", cardId: "paid", rows, errors: [] },
        { providerId: "openai", cardId: "failed", rows, errors: [{ message: "offline" }] },
        { providerId: "copilot", cardId: "current", rows, errors: [] },
      ],
    },
  })
  expect(cards).toHaveLength(3)
  expect(Strategies.alternatives(cards ?? [], "github-copilot")).toEqual([])
})
