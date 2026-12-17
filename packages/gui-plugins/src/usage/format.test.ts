import { expect, test } from "bun:test"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { countdown, runway, tightest } from "./format"

const hour = 3_600_000

const sample: UsageLimits.Measurement = {
  state: "known",
  source: "official",
  scope: { type: "connection", id: "profile" },
  resource: "quota",
  unit: "percent",
  remaining: 40,
  observedAt: 2 * hour,
  window: { type: "fixed", start: 0, end: 5 * hour },
  resetsAt: 5 * hour,
}

test("the exhaustion estimate is anchored to the last success and never extends past the reset", () => {
  expect(runway(sample, 2 * hour)).toBe(12_000_000)
  expect(runway(sample, 3 * hour)).toBe(12_000_000)
  expect(runway({ ...sample, remaining: 60 }, 2 * hour)).toBe("enough")
  expect(runway({ ...sample, remaining: 100 }, 2 * hour)).toBe("enough")
  expect(runway({ ...sample, state: "stale" }, 2 * hour)).toBeUndefined()
  expect(runway({ ...sample, resetsAt: 6 * hour }, 2 * hour)).toBeUndefined()
  expect(runway({ ...sample, window: { type: "rolling", durationMs: 5 * hour } }, 2 * hour)).toBeUndefined()
  expect(runway(sample, 4 * hour)).toBeUndefined()
})

test("a single window keeps exceptions and independent scopes visible", () => {
  const weekly: UsageLimits.Measurement = { ...sample, remaining: 18, meter: "weekly" }
  const family: UsageLimits.Measurement = { ...sample, remaining: 55, scope: { type: "group", id: "separate" } }
  const stale: UsageLimits.Measurement = { ...sample, remaining: 1, state: "stale" }

  expect(tightest([{ ...sample, remaining: 72 }, weekly, family, stale])).toEqual([weekly, family, stale])
})

test("countdowns round to the selected precision and keep short intervals visible", () => {
  const values = [-1, 0, 1, 2, 4].map((decimals) => countdown(1.75 * hour, "en", { decimals, spaced: true }))

  expect(values).toEqual(["1 hr 45 min", "2 hr", "1.8 hr", "1.75 hr", "1.7500 hr"])
  expect(countdown(1.75 * hour, "en", { decimals: -1, spaced: false })).toBe("1h45m")
  expect(countdown(12_000, "en", { decimals: 0, spaced: true })).toBe("12 sec")
  expect(countdown(61_000, "en", { decimals: 0, spaced: true })).toBe("2 min")
  expect(countdown(0, "en", { decimals: 0, spaced: false })).toBe("")
})
