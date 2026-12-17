import { UsageLimits } from "@opencode/schema/usage-limits"

export function compatible(snapshot: UsageLimits.Snapshot) {
  return snapshot.contractVersion === undefined || snapshot.contractVersion === UsageLimits.contractVersion
}

export type Request = { ids: readonly string[]; manual: boolean }

export type State =
  | { status: "idle"; failed: boolean; attempt: number }
  | { status: "loading"; attempt: number; active: Request; pending?: Request }
  | { status: "disposed" }

export type Event =
  | { type: "refresh"; request: Request }
  | { type: "settled"; attempt: number; failed: boolean }
  | { type: "pause" }
  | { type: "dispose" }

export function transition(state: State, event: Event): State {
  if (state.status === "disposed") return state

  if (event.type === "dispose") return { status: "disposed" }

  if (event.type === "pause") {
    if (state.status !== "loading" || !state.pending || state.pending.manual) return state

    return { ...state, pending: undefined }
  }

  if (event.type === "settled") {
    if (state.status !== "loading" || event.attempt !== state.attempt) return state

    if (state.pending) return { status: "loading", attempt: state.attempt + 1, active: state.pending }

    return { status: "idle", failed: event.failed, attempt: state.attempt }
  }

  if (state.status === "idle") return { status: "loading", active: event.request, attempt: state.attempt + 1 }

  // An empty list means "all". A scheduled read must never acquire a manual TTL override.
  const pending = state.pending

  if (!pending || event.request.manual) return { ...state, pending: event.request }

  if (pending.manual || !pending.ids.length) return state

  const ids = event.request.ids.length ? [...new Set([...pending.ids, ...event.request.ids])] : []

  return { ...state, pending: { manual: false, ids } }
}

export function allowed(settings: UsageLimits.Privacy | undefined, connection: UsageLimits.Connection) {
  const providers = settings?.polling?.providers

  return (
    settings?.remote !== false && (!providers || providers.includes(connection.providerID ?? connection.integrationID))
  )
}

export function plan(snapshot: UsageLimits.Snapshot, checked: ReadonlyMap<string, number>, scheduled = false) {
  if (!compatible(snapshot)) return

  const due = new Map<string, number>()

  for (const row of snapshot.activity) {
    if (row.connection.needsAuth || !allowed(snapshot.privacy, row.connection)) continue

    const id = row.connection.id
    const last = checked.get(id)
    const available = row.refreshAt

    if (scheduled && available !== undefined) {
      if (last === undefined || available > last) due.set(id, available)

      continue
    }

    const values = [
      ...row.measurements,
      ...snapshot.pools.filter((pool) => pool.connections[0] === id).flatMap((pool) => pool.measurements),
    ]

    const remote = values.filter((item) => item.source === "official" || item.source === "custom")

    if (available !== undefined && last === undefined && available <= snapshot.observedAt) {
      due.set(id, available)
      continue
    }

    // A cached value can become stale before its actual reset. Only a new
    // provider observation can confirm the balance after that deadline.
    const times = remote.flatMap((item) => {
      const reset = item.resetsAt ?? (item.window.type === "fixed" ? item.window.end : undefined)

      if (item.error && available !== undefined) return [available]

      if (reset === undefined || reset <= (last ?? -Infinity)) return []

      return [Math.max(reset, item.retryAt ?? 0, available ?? 0)]
    })

    const at = Math.min(...times.filter((time) => time > (last ?? -Infinity)))

    if (Number.isFinite(at)) due.set(id, at)
  }

  const at = Math.min(...due.values())

  if (!Number.isFinite(at)) return

  const time = Math.max(snapshot.observedAt, at)
  const ids = [...due].flatMap(([id, deadline]) => (deadline <= time ? [id] : []))

  return { time, ids }
}
