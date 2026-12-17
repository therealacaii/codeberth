import { displayableUsage } from "@opencode/client/solid"
import type { UsageLimits } from "@opencode/schema/usage-limits"

// Keep the identity when a rolling window advances or a fresh value arrives.
export function rowID(owner: string, item: UsageLimits.Measurement) {
  const period = item.window

  return JSON.stringify([
    owner,
    item.scope.type,
    item.scope.id,
    item.scope.family,
    item.scope.modelID,
    item.resource,
    item.unit,
    item.currency,
    item.slot,
    item.meter,
    item.manualKind,
    item.custom?.name,
    item.tier,
    item.source === "manual",
    period.type,
    "durationMs" in period
      ? period.durationMs
      : period.type === "fixed" && !item.manualKind
        ? period.end - period.start
        : undefined,
  ])
}

export const windows = ["hourly", "fiveHour", "daily", "weekly", "monthly", "yearly"] as const

export function remainingShare(item: UsageLimits.Measurement) {
  if (!displayableUsage(item) || item.custom?.display) return

  const limit = item.unit === "percent" ? 100 : item.limit

  if (!limit || limit <= 0) return

  const left = item.remaining ?? (item.used === undefined ? undefined : limit - item.used)

  if (left !== undefined) return Math.max(0, Math.min(1, left / limit))
}

export function quotaColor(left: number) {
  return left <= 0.05 ? "#f2827f" : left <= 0.2 ? "#f4d585" : "#72d78c"
}

export function resetWindow(item: UsageLimits.Measurement) {
  if (item.meter === "weekly" || item.meter === "monthly") return item.meter

  const window = item.window
  const ms = "durationMs" in window ? window.durationMs : window.type === "fixed" ? window.end - window.start : 0
  const hours = ms / 3600000

  if (hours === 1) return "hourly"

  if (hours === 5) return "fiveHour"

  if (hours === 24) return "daily"

  if (hours === 168) return "weekly"

  if (hours >= 28 * 24 && hours <= 31 * 24) return "monthly"

  if (hours === 365 * 24 || hours === 366 * 24) return "yearly"
}
