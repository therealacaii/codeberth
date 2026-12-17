export * as RecoveryWindows from "./recovery-windows.js"

import type { UsageLimits } from "@opencode/schema/usage-limits"

type Reading = UsageLimits.Measurement

function applicable(item: Reading, model: string) {
  if (item.custom || !["official", "sdk", "header"].includes(item.source)) return false
  if (item.scope.modelID && item.scope.modelID !== model) return false
  if (item.scope.type !== "group") return true
  const family = item.scope.family
  return (
    !!family &&
    model
      .toLowerCase()
      .split(/[^a-z]+/)
      .includes(family.toLowerCase())
  )
}

// Keep a window's identity across a reset. Do not equate equal durations on different plans or meters.
function key(row: Reading) {
  const window = row.window
  return JSON.stringify([
    row.scope.type,
    row.scope.id,
    row.scope.modelID,
    row.scope.family,
    row.resource,
    row.unit,
    row.meter,
    row.slot,
    row.tier,
    window.type,
    "durationMs" in window ? window.durationMs : window.type === "fixed" ? window.end - window.start : undefined,
  ])
}

export function observe(items: readonly Reading[], model: string, now: number) {
  const empty = new Map<string, number>()
  const available = new Map<string, Reading>()
  let incomplete = false
  let confirmable = true
  let retryAt = 0
  for (const row of items) {
    if (!applicable(row, model) || row.state === "stale" || (row.freshUntil ?? Infinity) <= now) continue
    if (row.resource === "access") {
      retryAt = Math.max(retryAt, row.retryAt ?? 0)
      if (row.blocked || row.error || row.conflict) incomplete = true
      continue
    }
    if (row.resource !== "quota" && !(row.resource === "requests" && row.source === "official")) continue
    if (
      row.meter === "searchRequests" ||
      row.meter === "completions" ||
      row.meter === "modelShare" ||
      row.state === "unlimited"
    )
      continue
    if (row.state !== "known" || row.remaining === undefined || row.conflict || row.roundedRemaining || row.error) {
      incomplete = true
      continue
    }
    const id = key(row)
    if (row.remaining === 0 || row.blocked) {
      const end = row.resetsAt && row.resetsAt > now ? row.resetsAt : 0
      // Copilot's session and weekly headers have no equivalent in its read-only quota endpoint.
      if (!end || (row.source === "header" && (row.meter === "session" || row.meter === "weekly"))) confirmable = false
      empty.set(id, Math.max(empty.get(id) ?? 0, end))
      continue
    }
    if (row.source === "official" && row.successfulAt !== undefined) available.set(id, row)
  }
  const times = [...empty.values()]
  const reset = times.length && !times.includes(0) ? Math.max(...times) : undefined
  return { empty, available, reset, retryAt, incomplete, confirmable }
}

export function delay(current: ReturnType<typeof observe>, now: number) {
  if (!current.reset || current.reset <= now) return
  // The legacy waiting ceiling applies before the one-minute reset margin, never to Retry-After.
  return Math.max(current.retryAt - now, Math.min(18_000_000, current.reset - now) + 60_000)
}

/** Recovery needs a transition on every exhausted meter, not just a positive account total. */
export function recovered(baseline: Map<string, number>, current: ReturnType<typeof observe>, now: number) {
  for (const [id, reset] of current.empty) baseline.set(id, Math.max(baseline.get(id) ?? 0, reset))
  if (!baseline.size || current.incomplete || current.empty.size || current.retryAt > now) return false
  return [...baseline].every(([id, reset]) => {
    const row = current.available.get(id)
    return (
      reset > 0 &&
      reset <= now &&
      row?.successfulAt !== undefined &&
      row.successfulAt >= reset &&
      row.successfulAt <= now &&
      row.resetsAt !== undefined &&
      row.resetsAt > now
    )
  })
}
