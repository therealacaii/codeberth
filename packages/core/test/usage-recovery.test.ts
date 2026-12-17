import { expect, test } from "bun:test"
import { RecoveryWindows } from "@opencode/core/usage/recovery-windows"
import type { UsageLimits } from "@opencode/schema/usage-limits"

const first: UsageLimits.Measurement = {
  source: "official",
  resource: "quota",
  unit: "percent",
  slot: "primary",
  state: "known",
  remaining: 0,
  observedAt: 0,
  successfulAt: 0,
  scope: { type: "connection", id: "account" },
  window: { type: "period", durationMs: 18_000_000 },
  resetsAt: 100_000,
}
const second = { ...first, slot: "secondary" as const, resetsAt: 200_000 }
const check = (items: readonly UsageLimits.Measurement[], now = 0) =>
  RecoveryWindows.observe(items, "claude-sonnet-4-6", now)

test("the last exhausted window controls waiting, not an unrelated family, balance or untrusted reading", () => {
  const result = check([
    first,
    second,
    { ...first, scope: { type: "group", id: "extra", family: "Fable" }, resetsAt: 800_000 },
    { ...first, scope: { type: "group", id: "review" }, resetsAt: 810_000 },
    { ...first, resource: "balance", resetsAt: 900_000 },
    { ...first, source: "custom", resetsAt: 910_000 },
    { ...first, roundedRemaining: true, resetsAt: 920_000 },
    { ...first, state: "stale", resetsAt: 930_000 },
    { ...first, conflict: true, resetsAt: 940_000 },
  ])
  expect(result.empty.size).toBe(2)
  expect(RecoveryWindows.delay(result, 0)).toBe(260_000)
  expect(RecoveryWindows.delay(check([first, { ...second, resetsAt: undefined }]), 0)).toBeUndefined()
  expect(RecoveryWindows.delay(check([{ ...first, resetsAt: 40_000_000 }]), 0)).toBe(18_060_000)
  expect(RecoveryWindows.delay(check([first, { ...first, resource: "access", retryAt: 30_000_000 }]), 0)).toBe(
    30_000_000,
  )
})

test("a new reset boundary and a fresh official success are required on every original window", () => {
  const baseline = check([first, second]).empty
  const restored = { ...first, remaining: 20, observedAt: 210_000, successfulAt: 210_000, resetsAt: 400_000 }
  const other = { ...restored, slot: "secondary" as const }
  const recovered = (...items: UsageLimits.Measurement[]) =>
    RecoveryWindows.recovered(baseline, check(items, 210_000), 210_000)
  expect(recovered(restored)).toBe(false)
  expect(recovered(restored, { ...other, source: "header" })).toBe(false)
  expect(recovered(restored, { ...other, scope: { type: "connection", id: "sibling" } })).toBe(false)
  expect(recovered(restored, { ...other, resetsAt: second.resetsAt })).toBe(false)
  expect(recovered(restored, { ...other, successfulAt: 199_999 })).toBe(false)
  expect(recovered(restored, { ...other, freshUntil: 210_000 })).toBe(false)
  expect(recovered(restored, other, { ...other, resource: "access", blocked: true })).toBe(false)
  expect(recovered(restored, other)).toBe(true)
  expect(recovered(restored, { ...other, remaining: 0 })).toBe(false)
  expect(recovered(restored, other)).toBe(false)
})

test("a header-only Copilot window may inform a bounded wait but cannot arm automatic resumption", () => {
  const weekly = check([{ ...first, meter: "weekly", source: "header" }])
  expect(RecoveryWindows.delay(weekly, 0)).toBe(160_000)
  expect(weekly.confirmable).toBe(false)
  expect(check([first, { ...second, resetsAt: undefined }]).confirmable).toBe(false)
})
