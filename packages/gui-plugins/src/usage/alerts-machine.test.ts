import { expect, test } from "bun:test"
import { UsageLimits } from "@opencode/schema/usage-limits"
import { Schema } from "effect"
import { categories, transition, type State } from "./alerts-machine"
import { rowID } from "./row"

const settings = { enabled: categories, thresholds: [20, 10, 5], minutes: 5 } as const

function monitor(enabled: (typeof settings.enabled)[number][] = [...categories]) {
  let state: State = { status: "initial", levels: new Map(), muted: new Map() }

  return (now: number, event: Parameters<typeof transition>[1]) => {
    const result = transition(state, event, { ...settings, enabled }, now)

    state = result.state

    return result.effects
  }
}

function snapshot(remaining: number, extra: Partial<UsageLimits.Measurement> = {}, now = 100) {
  const measurement = {
    resource: "quota",
    unit: "requests",
    remaining,
    source: "official",
    scope: { type: "pool", id: "shared" },
    state: "known",
    observedAt: now,
    resetsAt: 1000,
    window: { type: "period", durationMs: 1000 },
    ...extra,
  }

  const data = Schema.decodeUnknownSync(UsageLimits.Snapshot)({
    observedAt: now,
    activity: [],
    pools: [
      {
        id: "shared",
        connections: ["a", "b"],
        measurements: [extra.unit === "currency" ? measurement : { ...measurement, limit: 200 }],
      },
    ],
  })

  return { type: "snapshot" as const, snapshot: data }
}

test("a shared pool crosses thresholds once, keeps stale state and rearms after recovery and suppression", () => {
  const receive = monitor()

  expect(receive(0, snapshot(100))).toEqual([])
  expect(receive(1, snapshot(40))).toMatchObject([{ kind: "low", percent: 20 }])
  expect(receive(2, snapshot(35))).toEqual([])
  expect(receive(3, snapshot(0, { conflict: true }))).toEqual([])
  expect(receive(4, snapshot(0, { state: "stale" }))).toEqual([])
  expect(receive(5, snapshot(18))).toMatchObject([{ kind: "low", percent: 9 }])
  expect(receive(6, snapshot(0))).toMatchObject([{ kind: "limited" }])
  expect(receive(7, snapshot(120))).toMatchObject([{ kind: "restored" }])
  expect(receive(8, snapshot(29))).toEqual([])
  expect(receive(300009, snapshot(29))).toEqual([])
  expect(receive(300010, snapshot(190))).toMatchObject([{ kind: "restored" }])
  expect(receive(300011, snapshot(38))).toMatchObject([{ kind: "low" }])
  expect(receive(300012, snapshot(200, { resetsAt: 2000 }, 1000))).toMatchObject([{ kind: "reset" }])
})

test("only subscribed categories notify; balance and budget use independent meters", () => {
  const receive = monitor(["auth", "balance", "budget", "switched"])
  const balance = { resource: "balance", unit: "currency", currency: "USD" } as const
  const first = snapshot(10, balance)
  const second = snapshot(-2, balance)

  const rule = {
    scope: "total",
    period: "week",
    hard: false,
    limit: 10,
    start: 0,
    resetAt: 5000,
    samples: 1,
    unconfirmed: 0,
  } as const

  expect(receive(0, { ...first, snapshot: { ...first.snapshot, budgets: [{ ...rule, used: 1 }] } })).toEqual([])
  expect(
    receive(1, { ...second, snapshot: { ...second.snapshot, budgets: [{ ...rule, used: 10 }] } }).map(
      (item) => item.kind,
    ),
  ).toEqual(["balance", "budget"])
  expect(receive(2, snapshot(2))).toEqual([])
  expect(receive(3, snapshot(0, { error: "auth", state: "denied" }))).toMatchObject([{ kind: "auth" }])
  expect(receive(4, { type: "failure" })).toEqual([])
  expect(receive(5, { type: "switched", connection: "b" })).toMatchObject([{ kind: "switched", connection: "b" }])
  expect(receive(6, { type: "switched", connection: "b" })).toEqual([])
})

test("separate windows use the same opaque delivery id even if the response arrives later", () => {
  const first = monitor()
  const second = monitor()

  first(0, snapshot(100))
  second(100, snapshot(100))
  const issue = snapshot(0, { state: "stale", error: "timeout" })
  const alerts = first(500, issue)

  expect(alerts).toMatchObject([{ kind: "refreshFailed" }])
  expect(second(1200, issue)).toEqual(alerts)
  expect(alerts[0].id).not.toContain("shared")
  expect(first(600000, issue)).toEqual([])
})

test("hidden pool members, individual rows, 100% threshold, zero cooldown and reset windows", () => {
  const initial: State = { status: "initial", levels: new Map(), muted: new Map() }
  const options = { ...settings, hidden: ["a"], thresholds: [100], minutes: 0, windows: ["weekly"] } as const
  const first = transition(initial, snapshot(200), options, 0)
  const drop = snapshot(199)
  const row = rowID("shared", drop.snapshot.pools[0].measurements[0])

  expect(transition(first.state, drop, { ...options, hiddenRows: [row] }, 1).effects).toEqual([])
  expect(transition(first.state, drop, { ...options, hidden: ["a", "b"] }, 1).effects).toEqual([])
  const low = transition(first.state, drop, options, 1)

  expect(low.effects).toMatchObject([{ kind: "low", connection: "b" }])
  expect(low.effects[0].id).not.toContain("Infinity")
  expect(transition(first.state, drop, options, 90).effects).toEqual(low.effects)
  const restored = transition(low.state, snapshot(200, { resetsAt: 2000 }, 1000), options, 2)

  expect(restored.effects).toMatchObject([{ kind: "restored" }])
  expect(transition(restored.state, snapshot(199, {}, 1001), options, 3).effects).toMatchObject([{ kind: "low" }])
  const weekly = transition(initial, snapshot(10, { meter: "weekly" }), options, 4)

  expect(transition(weekly.state, snapshot(10, { meter: "weekly", resetsAt: 2000 }, 1000), options, 5).effects).toEqual(
    [],
  )
  expect(
    transition(weekly.state, snapshot(150, { meter: "weekly", resetsAt: 2000 }, 1000), options, 5).effects,
  ).toMatchObject([{ kind: "reset" }])
})
