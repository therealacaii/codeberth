import { expect, test } from "bun:test"
import { Schema } from "effect"
import { UsageLimits } from "../src/usage-limits.js"

test("custom recovery order must contain all four actions exactly once", () => {
  const valid = Schema.is(UsageLimits.StrategyInput)
  const input = (order: unknown) => ({ scope: "project", change: { order } })
  expect(valid(input(["wait", "reset", "subscription", "free"]))).toBe(true)
  expect(valid(input(null))).toBe(true)
  expect(valid(input(["wait", "reset", "subscription"]))).toBe(false)
  expect(valid(input(["wait", "reset", "subscription", "reset"]))).toBe(false)
  expect(valid(input(["wait", "reset", "subscription", "purchase"]))).toBe(false)
})

test("profile changes and scoped reset writes reject unknown profiles", () => {
  const valid = Schema.is(UsageLimits.StrategyInput)
  const input = (change: unknown) => ({ scope: "global", change })
  expect(valid(input({ profile: "continuous" }))).toBe(true)
  expect(valid(input({ profile: "autoReset" }))).toBe(false)
  expect(valid(input({ strategy: "autoReset", enabled: true, forProfile: "other" }))).toBe(false)
})
