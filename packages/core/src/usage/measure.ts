export * as UsageMeasure from "./measure.js"

import { UsageLimits } from "@opencode/schema/usage-limits"
import type { Model } from "@opencode/schema/model"
import { Schema } from "effect"

type Reading = UsageLimits.Measurement

export const Input = UsageLimits.Measurement.check(
  Schema.makeFilter(
    (value) =>
      (value.window.type !== "fixed" || value.window.start < value.window.end) &&
      (value.unit === "currency") === (value.currency !== undefined) &&
      ((value.remaining ?? 0) >= 0 ||
        (value.unit === "currency" && (value.resource === "balance" || value.resource === "budget"))) &&
      (value.state !== "unlimited" || (value.limit === undefined && value.remaining === undefined)) &&
      (value.unit !== "percent" ||
        [value.used, value.remaining, value.limit].every((n) => n === undefined || n <= 100)),
    { expected: "consistent usage units and bounds" },
  ),
)

export function minute(id: string, count: number, now: number): Reading {
  return {
    scope: { type: "connection", id },
    resource: "requests",
    unit: "requests",
    window: { type: "rolling", durationMs: 60_000 },
    source: "local",
    observedAt: now,
    successfulAt: now,
    state: "known",
    used: count,
  }
}

export function activity(
  id: string,
  rows: readonly {
    modelID: Model.ID | null
    last: number
    today: number
    reported?: number | null
    estimate?: number | null
    equivalent?: number | null
    planRequests?: number
    freeRequests?: number
    unpriced?: number
    tokens: number | null
    minute: number | null
  }[],
  now: number,
  midnight: number,
): Reading[] {
  if (!rows.length) return []
  const base = minute(id, 0, now)
  const daily: Reading = {
    ...base,
    window: { type: "fixed", start: midnight, end: midnight + 86_400_000 },
    freshUntil: midnight + 86_400_000,
    used: rows.reduce((sum, row) => sum + row.today, 0),
  }
  const values: Reading[] = [daily]
  for (const field of ["reported", "estimate", "equivalent"] as const) {
    const dollars = rows.flatMap((row) => row[field] ?? [])
    if (!dollars.length) continue
    values.push({
      ...daily,
      resource: "spend",
      source: field === "reported" ? "local" : "estimate",
      meter: field === "equivalent" ? field : undefined,
      unit: "currency",
      currency: "USD",
      used: dollars.reduce((a, b) => a + b, 0),
    })
  }
  for (const meter of ["planRequests", "freeRequests"] as const) {
    const used = rows.reduce((n, row) => n + (row[meter] ?? 0), 0)
    if (used) values.push({ ...daily, resource: "spend", unit: "requests", meter, used })
  }
  const missing = rows.reduce((n, row) => n + (row.unpriced ?? 0), 0)
  if (missing) values.push({ ...daily, resource: "spend", unit: "requests", used: missing })
  for (const field of ["minute", "tokens"] as const) {
    const counts = rows.flatMap((row) => row[field] ?? [])
    if (!counts.length) continue
    values.push({
      ...(field === "minute" ? base : daily),
      unit: "tokens",
      resource: "tokens",
      used: counts.reduce((sum, count) => sum + count, 0),
    })
  }
  for (const row of rows) {
    if (!row.modelID || !row.today) continue
    values.push({
      ...daily,
      scope: { type: "model", id, modelID: row.modelID },
      used: row.today,
      successfulAt: row.last,
    })
  }
  return values
}

function key(value: Reading) {
  const period = value.window
  // A local count, a user cap and a provider reading can all be valid at once.
  const channel = value.source === "header" || value.source === "sdk" ? "official" : value.source
  return JSON.stringify([
    value.resource,
    value.unit,
    value.currency,
    value.scope.type,
    value.scope.id,
    value.scope.modelID,
    value.slot,
    value.tier,
    value.meter,
    value.custom?.name,
    value.resource === "access" ? value.plan : undefined,
    period.type,
    "durationMs" in period ? period.durationMs : undefined,
    period.type === "fixed" ? period.start : undefined,
    period.type === "fixed" ? period.end : undefined,
    channel,
    period.type === "unknown" && !value.meter ? value.source : undefined,
  ])
}

function current(value: Reading, now: number): Reading {
  if (value.state === "stale") return value
  const end = value.window.type === "fixed" ? value.window.end : Infinity
  return Math.min(end, value.freshUntil ?? Infinity, value.resetsAt ?? Infinity) <= now
    ? { ...value, state: "stale" }
    : value
}

/** Do not splice a limit from one response onto a remaining amount from another. */
export function reconcile(values: readonly Reading[], now: number): Reading[] {
  return Array.from(Map.groupBy(values, key).values(), (group) => {
    const readings = group.map((item) => current(item, now)).sort((a, b) => b.observedAt - a.observedAt)
    const latest = readings[0]
    const usable = readings.filter((item) => item.state === "known" || item.state === "unlimited")
    const last = usable[0] ?? readings.find((item) => item.state === "stale")
    if (!last) return latest
    if (latest.error && latest.observedAt > last.observedAt)
      return {
        ...last,
        state: "stale",
        error: latest.error,
        observedAt: latest.observedAt,
        successfulAt: last.successfulAt ?? last.observedAt,
        retryAt: latest.retryAt,
      }
    const preferred = usable.find((item) => item.source === "official") ?? last
    const conflict = usable.some(
      (item) =>
        item.source !== preferred.source &&
        (item.state !== preferred.state ||
          (["limit", "used", "remaining"] as const).some(
            (field) => item[field] !== undefined && preferred[field] !== undefined && item[field] !== preferred[field],
          )),
    )
    return conflict ? { ...preferred, conflict } : preferred
  })
}

/** One confirmed budget may be visible through multiple keys. Membership alone never adds a balance. */
export function snapshot(activity: readonly UsageLimits.Activity[], observedAt: number): UsageLimits.Snapshot {
  const pools = new Map<string, { connections: Set<string>; measurements: Reading[] }>()
  const rows = activity.map((item) => {
    const own: Reading[] = []
    for (const reading of item.measurements) {
      if (
        reading.resource === "resets" &&
        (item.connection.providerID === "claude-agent" || item.connection.providerID === "anthropic")
      )
        continue
      if (reading.scope.type !== "pool") {
        own.push(reading)
        continue
      }
      const id = reading.scope.id
      const pool = pools.get(id) ?? { connections: new Set<string>(), measurements: [] as Reading[] }
      pool.connections.add(item.connection.id)
      pool.measurements.push(reading)
      pools.set(id, pool)
    }
    return { ...item, measurements: reconcile(own, observedAt) }
  })
  return {
    observedAt,
    activity: rows,
    pools: Array.from(pools, ([id, pool]) => ({
      id,
      connections: [...pool.connections],
      measurements: reconcile(pool.measurements, observedAt),
    })),
  }
}
