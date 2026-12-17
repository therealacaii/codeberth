import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Hash, Schema } from "effect"
import { resetWindow, rowID, windows } from "./row"

export const categories = [
  "low",
  "limited",
  "restored",
  "reset",
  "balance",
  "budget",
  "auth",
  "refreshFailed",
  "switched",
] as const

export const Preferences = Schema.Struct({
  enabled: Schema.Array(Schema.Literals(categories)),
  thresholds: Schema.Array(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 }))),
  minutes: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  windows: Schema.optional(Schema.Array(Schema.Literals(windows))),
})

type Settings = typeof Preferences.Type & { hidden?: readonly string[]; hiddenRows?: readonly string[] }

type Kind = (typeof categories)[number]

type Level = { threshold?: number; reset?: number; remaining?: number }

type Alert = { kind: Kind; connection?: string; percent?: number; id: string }

type Event =
  | { type: "snapshot"; snapshot: UsageLimits.Snapshot }
  | { type: "failure" }
  | { type: "switched"; connection: string }

export type State = {
  levels: ReadonlyMap<string, Level>
  muted: ReadonlyMap<string, number>
  status: "initial" | "ready" | "failed"
}

export function transition(state: State, event: Event, settings: Settings, now: number) {
  const effects: Alert[] = []
  const muted = new Map([...state.muted].filter(([, until]) => until > now))

  function emit(kind: Kind, key: string, connection?: string, threshold?: number, percent?: number, at = now) {
    if (!settings.enabled.includes(kind) || (connection && settings.hidden?.includes(connection))) return

    const quiet = settings.minutes * 60_000
    const identity = `${kind}:${Hash.string(key)}:${threshold ?? ""}`

    if (muted.has(identity)) return

    if (quiet) muted.set(identity, now + quiet)

    // The host coordinates delivery across windows. Never put paths, labels or account data into its storage.
    effects.push({ kind, connection, percent, id: `${identity}:${quiet ? Math.floor(now / quiet) : at}` })
  }

  if (event.type === "switched") {
    emit("switched", event.connection, event.connection)

    return { state: { ...state, muted }, effects }
  }

  if (event.type === "failure") {
    if (state.status !== "failed") emit("refreshFailed", "feed")

    return { state: { ...state, muted, status: "failed" as const }, effects }
  }

  const snapshot = event.snapshot
  const levels = new Map<string, Level>()
  const initialized = state.status !== "initial"

  if (state.status === "failed") emit("restored", "feed")

  function level(
    key: string,
    category: "low" | "budget" | "balance",
    connection: string | undefined,
    remaining: number,
    limit?: number,
    reset?: number,
    window?: (typeof windows)[number],
    at?: number,
  ) {
    const before = state.levels.get(key)
    const percent = limit && limit > 0 ? (remaining / limit) * 100 : undefined
    const crossed = settings.thresholds.filter((value) => percent !== undefined && percent < 100 && percent <= value)
    const threshold = remaining <= 0 ? 0 : crossed.length ? Math.min(...crossed) : undefined

    levels.set(key, { threshold, reset, remaining })

    if (!initialized || !before) return

    if (
      before.reset &&
      snapshot.observedAt >= before.reset &&
      snapshot.observedAt - before.reset <= 86_400_000 &&
      before.remaining !== undefined &&
      remaining > before.remaining &&
      reset &&
      reset > before.reset &&
      (!settings.windows || (window && settings.windows.includes(window)))
    ) {
      emit("reset", key, connection, undefined, undefined, reset)

      return
    }

    if (threshold !== undefined && threshold < (before?.threshold ?? Infinity)) {
      const kind = category === "low" && threshold === 0 ? "limited" : category

      emit(kind, key, connection, threshold, percent === undefined ? undefined : Math.max(0, percent), at)
    }

    if (before?.threshold !== undefined && (threshold === undefined || (before.threshold === 0 && remaining > 0)))
      emit("restored", key, connection, undefined, undefined, at)
  }

  function readings(
    id: string,
    connection: string | undefined,
    measurements: readonly UsageLimits.Measurement[],
    auth: boolean,
  ) {
    const values = measurements.filter((item) => !settings.hiddenRows?.includes(rowID(id, item)))
    const denied = auth || values.some((item) => item.error === "auth")

    const failed = values.some(
      (item) =>
        (item.source === "official" || item.source === "custom") &&
        item.error &&
        item.error !== "auth" &&
        item.error !== "limited",
    )

    const blocked = values.some(
      (item) => item.resource === "access" && item.state !== "stale" && (item.error === "limited" || item.blocked),
    )

    for (const kind of ["auth", "refreshFailed", "limited"] as const) {
      const key = `${kind}:${id}`
      const problem = { auth: denied, refreshFailed: failed, limited: blocked }[kind]

      if (problem) {
        levels.set(key, {})

        if (initialized && !state.levels.has(key)) emit(kind, key, connection)
        continue
      }

      if (state.levels.has(key) && !denied && !failed && !blocked) emit("restored", key, connection)
    }

    for (const item of values) {
      if (
        item.source === "local" ||
        item.source === "forecast" ||
        item.source === "estimate" ||
        item.resource === "access"
      )
        continue

      const period = item.window

      const key = rowID(id, item)

      if (item.error || item.state !== "known" || item.conflict || item.remaining === undefined) {
        const previous = state.levels.get(key)

        if (previous && !levels.has(key)) levels.set(key, previous)
        continue
      }

      const kind = item.resource === "balance" || item.resource === "budget" ? item.resource : "low"

      level(
        key,
        kind,
        connection,
        item.remaining,
        item.unit === "percent" ? 100 : item.limit,
        item.resetsAt ?? (period.type === "fixed" ? period.end : undefined),
        resetWindow(item),
        item.observedAt,
      )
    }
  }

  for (const row of snapshot.activity)
    readings(row.connection.id, row.connection.id, row.measurements, row.connection.needsAuth)

  for (const pool of snapshot.pools) {
    const visible = pool.connections.find((id) => !settings.hidden?.includes(id))

    if (visible) readings(pool.id, visible, pool.measurements, false)
  }

  for (const rule of snapshot.budgets ?? []) {
    const key = JSON.stringify([rule.scope, rule.connectionID, rule.period])

    level(
      key,
      "budget",
      rule.connectionID,
      rule.limit - rule.used,
      rule.limit,
      rule.resetAt,
      ({ day: "daily", week: "weekly", month: "monthly" } as const)[rule.period],
    )
  }

  return { state: { status: "ready" as const, levels, muted }, effects }
}
