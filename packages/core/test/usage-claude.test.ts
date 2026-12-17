import { expect, test } from "bun:test"
import { ClaudeUsage } from "@opencode/core/usage/claude"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Integration } from "@opencode/core/integration"
import { Location } from "@opencode/core/location"
import { Provider } from "@opencode/core/provider"
import { AbsolutePath } from "@opencode/core/schema"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { UsageRemote } from "@opencode/core/usage/remote"
import { UsagePrivacy } from "@opencode/core/usage/privacy"
import { UsageSubscriptions } from "@opencode/core/usage/subscriptions"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { it } from "./lib/effect"
import { FakeClaude } from "./plugin/provider/claude-agent/lib/fake-claude"
import { FakeIO } from "./plugin/provider/claude-agent/lib/fake-io"

const startup = () =>
  FakeClaude.expectStartup({
    account: { tokenSource: "claude.ai", apiProvider: "firstParty", subscriptionType: "max" },
  })

test("Claude overage uses minor units only for a known currency", () => {
  const budget = (currency?: string, limit = 1000) =>
    ClaudeUsage.control(
      "demo",
      {
        rate_limits_available: true,
        rate_limits: {
          extra_usage: { is_enabled: true, monthly_limit: limit, used_credits: 325, currency, utilization: 0.325 },
        },
      },
      0,
    )[0]
  expect(budget("usd")).toMatchObject({ unit: "currency", currency: "USD", used: 3.25, remaining: 6.75, limit: 10 })
  expect(budget("JPY")).toMatchObject({ used: 325, remaining: 675 })
  expect(budget("USD", 0)).toMatchObject({ limit: 0, remaining: 0, used: 3.25 })
  expect(budget("invalid")).toMatchObject({ unit: "percent", used: 32.5 })
  expect(budget()).toMatchObject({ unit: "percent", remaining: 67.5 })
})

function usage(response: unknown): FakeClaude.Step {
  return {
    type: "exchange",
    input: { type: "control_request", request_id: "usage", request: { subtype: "get_usage" } },
    replies: [{ type: "control_response", response: { subtype: "success", request_id: "usage", response } }],
    started: Promise.withResolvers<void>(),
    done: Promise.withResolvers<void>(),
  }
}

function layer(claude: FakeClaude.Fake) {
  return AppNodeBuilder.build(LayerNode.group([UsageRemote.node, UsageRegistry.identity, UsagePrivacy.node]), [
    Location.node.replace(Location.boundNode({ directory: AbsolutePath.make("/fixture") })),
    UsageRemote.node.replace(UsageRemote.configured([], FakeIO.make({ claude }))),
  ])
}

const entry = Effect.fn("test.claude")(function* (configDir: string) {
  const identify = yield* UsageRegistry.Identity
  const integrationID = Integration.ID.make("claude-agent")
  const route: UsageRegistry.Route = {
    integrationID,
    provider: {
      ...Provider.Info.empty(Provider.ID.claudeAgent),
      package: Provider.aisdk("@opencode/claude-agent"),
      settings: { configDir },
    },
    credential: { type: "external", methodID: Integration.MethodID.make("claude-login") },
  }
  return {
    route,
    connection: {
      ...identify(route),
      integrationID,
      providerID: Provider.ID.claudeAgent,
      name: "Claude Agent",
      method: "external",
      active: true,
      needsAuth: false,
    },
  } satisfies UsageRegistry.Entry
})

it.effect("Claude usage closes a stalled CLI before reporting the timeout", () =>
  Effect.gen(function* () {
    const stall = FakeClaude.expectStartup({ hold: new Promise<void>(() => {}) })
    const claude = FakeClaude.make([stall])
    yield* Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const one = yield* entry("/stalled")
      const pending = yield* remote.refresh([one], true).pipe(Effect.forkChild({ startImmediately: true }))
      yield* Effect.promise(() => stall.started.promise)
      yield* TestClock.adjust("10 seconds")
      expect(yield* Fiber.join(pending)).toBe(true)
      yield* Effect.promise(() => claude.runs[0].closed)
      expect((yield* remote.cached([one])).get(one.connection.id)).toMatchObject([{ error: "timeout" }])
      expect(claude.runs[0].received.map((message) => message.request?.subtype)).toEqual(["initialize"])
    }).pipe(Effect.provide(layer(claude)))
  }),
)

it.effect("Claude login changes cannot carry a former subscription through errors or logout", () =>
  Effect.gen(function* () {
    const limits = usage({ rate_limits_available: true, rate_limits: { five_hour: { utilization: 45 } } })
    const claude = FakeClaude.make([
      startup(),
      limits,
      FakeClaude.expectStartup({ account: { tokenSource: "none" } }),
      FakeClaude.expectStartup({ account: { apiProvider: "bedrock" } }),
      startup(),
      usage({ unexpected: true }),
      startup(),
      usage({ rate_limits_available: false, rate_limits: null }),
      FakeClaude.expectStartup({ account: { tokenSource: "claude.ai", subscriptionType: "pro" } }),
      usage({ rate_limits_available: true, rate_limits: { seven_day: { utilization: 9 } } }),
    ])
    yield* Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const one = yield* entry("/shared-folder")
      const read = Effect.gen(function* () {
        yield* remote.refresh([one], true)
        return (yield* remote.cached([one])).get(one.connection.id)
      })
      expect(yield* read).toMatchObject([{ plan: "Max", remaining: 55 }])
      for (const error of ["auth", "permission", "invalid", "permission"]) {
        expect(yield* read).toMatchObject([{ error, resource: "access" }])
        expect(yield* remote.refresh([one], false)).toBe(false)
      }
      expect(yield* read).toMatchObject([{ plan: "Pro", remaining: 91 }])
      expect(claude.runs.slice(1, 3).map((run) => run.received.length)).toEqual([1, 1])
      claude.check()
    }).pipe(Effect.provide(layer(claude)))
  }),
)

it.effect("Claude Max usage reads only valid plan windows and caches them without reading chat history", () =>
  Effect.gen(function* () {
    const claude = FakeClaude.make([
      startup(),
      usage({
        rate_limits_available: true,
        rate_limits: {
          five_hour: { utilization: 0, resets_at: "1970-01-01T05:00:00Z" },
          seven_day: { utilization: 101, resets_at: null },
          seven_day_sonnet: { utilization: 100, resets_at: null },
          model_scoped: [
            { display_name: "Fable", utilization: 25, resets_at: null },
            { display_name: "Sonnet", utilization: 70, resets_at: null },
          ],
          extra_usage: { is_enabled: true, utilization: null, monthly_limit: 1000, used_credits: 300 },
        },
        behaviors: "private-behaviors",
      }),
    ])
    yield* Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const one = yield* entry("/private-config")
      const two = yield* entry("/other-config")
      const privacy = yield* UsagePrivacy.Service
      yield* privacy.change({ polling: { intervalMs: 70_000, claudeIntervalMs: 123_000 } }, Effect.void, () => {})
      expect(yield* remote.refresh([one], false)).toBe(true)
      expect(yield* remote.refresh([one], false)).toBe(false)
      const schedule = new Map<string, number>()
      const cached = yield* remote.cached([one, two], schedule)
      expect(schedule.get(one.connection.id)).toBe(123_000)
      expect(schedule.get(two.connection.id)).toBe(0)
      expect(cached.has(two.connection.id)).toBe(false)
      expect(cached.get(one.connection.id)).toMatchObject([
        { plan: "Max", source: "official", remaining: 100, resetsAt: 18_000_000, window: { type: "fixed", start: 0 } },
        { plan: "Max", scope: { type: "group" }, remaining: 0, window: { type: "period", durationMs: 604_800_000 } },
        { scope: { family: "Fable" }, remaining: 75 },
        { resource: "budget", meter: "monthly", remaining: 70 },
      ])
      const card = UsageSubscriptions.card("claude-agent", cached.get(one.connection.id)!, false)
      expect(card.windows.map((w) => w.window)).toEqual(["five_hour", "week", "week", "month"])
      expect(card.banked).toBeUndefined()
      expect(cached.get(one.connection.id)?.some((row) => row.resource === "resets")).toBe(false)
      expect(JSON.stringify([...cached])).not.toContain("private")
      expect(claude.runs).toHaveLength(1)
      expect(claude.runs[0].env.CLAUDE_CONFIG_DIR).toBe("/private-config")
      expect(claude.runs[0].received.map((message) => message.request?.subtype)).toEqual(["initialize", "get_usage"])
      claude.check()
    }).pipe(Effect.provide(layer(claude)))
  }),
)
