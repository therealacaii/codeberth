import { expect, test } from "bun:test"
import { Schema } from "effect"
import { UsageLimits } from "@opencode/schema/usage-limits"
import { plan, transition, type Event, type State } from "./refresh-machine"

test("a cold source reads once, retains its reset beyond TTL and honors a later backoff", () => {
  const connection = { id: "a", name: "A", integrationID: "fixture", method: "key", active: true, needsAuth: false }

  const reading = {
    scope: { type: "connection", id: "a" },
    resource: "quota",
    unit: "percent",
    source: "official",
    window: { type: "period", durationMs: 6000 },
    observedAt: 100,
    freshUntil: 500,
    resetsAt: 6000,
    remaining: 50,
  }

  const decode = Schema.decodeUnknownSync(UsageLimits.Snapshot)

  const snapshot = (now: number, refreshAt: number, measurements: readonly object[]) =>
    decode({
      observedAt: now,
      pools: [],
      activity: [
        { connection, requests: [], measurements, refreshAt },
        { connection: { ...connection, id: "local" }, requests: [], measurements: [] },
        { connection: { ...connection, id: "missing", needsAuth: true }, requests: [], measurements, refreshAt: 0 },
      ],
    })

  const checked = new Map([["a", 100]])

  expect(plan(snapshot(100, 0, []), new Map())).toEqual({ time: 100, ids: ["a"] })
  expect(plan(snapshot(200, 0, []), checked)).toBeUndefined()
  const cached = snapshot(200, 500, [{ ...reading, state: "known" }])

  expect(plan(cached, checked, true)).toEqual({ time: 500, ids: ["a"] })
  expect(plan({ ...cached, contractVersion: 999 }, checked, true)).toBeUndefined()
  expect(
    plan({ ...cached, contractVersion: UsageLimits.contractVersion, serverVersion: "another" }, checked, true),
  ).toEqual({ time: 500, ids: ["a"] })
  expect(plan(cached, new Map([["a", 500]]), true)).toBeUndefined()
  const privacy = { remote: true, analytics: true, days: 90, polling: { providers: [] } } as const

  expect(plan({ ...cached, privacy }, checked, true)).toBeUndefined()
  expect(plan({ ...cached, privacy }, checked)).toBeUndefined()
  expect(plan(snapshot(500, 500, [{ ...reading, state: "stale" }]), checked)).toEqual({ time: 6000, ids: ["a"] })
  expect(
    plan(snapshot(6000, 9000, [{ ...reading, state: "stale", error: "limited", retryAt: 8500 }]), checked),
  ).toEqual({ time: 9000, ids: ["a"] })
  expect(
    plan(snapshot(9001, 9000, [{ ...reading, state: "stale", error: "limited" }]), new Map([["a", 9000]])),
  ).toBeUndefined()
})

test("a reset during a manual read stays automatic; offline and disposal discard remaining work", () => {
  const initial: State = { status: "idle", attempt: 0, failed: false }
  const request = (id: string, manual = false): Event => ({ type: "refresh", request: { ids: [id], manual } })
  const active = transition(initial, request("a", true))
  const waiting = transition(transition(active, request("b")), request("c"))
  const finish = { type: "settled", attempt: 1, failed: false } as const
  const second = transition(waiting, finish)

  expect(second).toEqual({ status: "loading", active: { ids: ["b", "c"], manual: false }, attempt: 2 })
  expect(transition(second, finish)).toBe(second)
  expect(transition(second, { ...finish, attempt: 2, failed: true })).toEqual({
    status: "idle",
    attempt: 2,
    failed: true,
  })
  expect(transition(transition(waiting, { type: "pause" }), finish)).toEqual({
    status: "idle",
    attempt: 1,
    failed: false,
  })
  const closed = transition(waiting, { type: "dispose" })

  expect(transition(closed, finish)).toBe(closed)
  expect(transition(closed, request("a"))).toBe(closed)
})
