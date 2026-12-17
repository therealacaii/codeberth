import type { UsageLimits } from "@opencode/schema/usage-limits"

export type Action = UsageLimits.PrivacyInput | "export"

export type State =
  | { status: "idle" | "failed" | "saved" | "disposed" }
  | { status: "confirm"; action: { clear: true } | { days: UsageLimits.Privacy["days"] } }
  | { status: "working"; action: Action }

export type Event =
  | { type: "choose"; action: Action; days: number }
  | { type: "confirm" | "cancel" | "dispose" }
  | { type: "finish"; result: "saved" | "failed" | "idle" }

export function transition(state: State, event: Event): State {
  if (state.status === "disposed") return state

  if (event.type === "dispose") return { status: "disposed" }

  if (state.status === "working") return event.type === "finish" ? { status: event.result } : state

  if (state.status === "confirm") {
    if (event.type === "confirm") return { status: "working", action: state.action }

    return event.type === "cancel" ? { status: "idle" } : state
  }

  if (event.type !== "choose") return state

  const action = event.action

  if (action !== "export" && ("clear" in action || ("days" in action && action.days < event.days)))
    return { status: "confirm", action }

  return { status: "working", action }
}

export function intervals(now: number, days: number) {
  const day = 86_400_000
  const today = Math.floor(now / day) * day
  const start = Math.max(0, now - days * day)
  const count = Math.ceil((today - start) / day)

  return [start, ...Array.from({ length: count }, (_, i) => today - (count - i - 1) * day), now + 1]
}

// Account labels, provider data, filters, paths and exact request times must
// never reach the file, including fields added to the API by a newer server.
export function dailyReport(boundaries: readonly number[], data: UsageLimits.Analysis) {
  if (data.more || data.rows.length !== boundaries.length - 1) return

  const fields = [
    "attempts",
    "steps",
    "messages",
    "retries",
    "failures",
    "limited",
    "input",
    "output",
    "total",
    "reasoning",
    "read",
    "write",
    "cacheShare",
    "reported",
    "estimate",
    "equivalent",
    "planRequests",
    "freeRequests",
    "historical",
    "unpriced",
    "ttft",
    "latency",
    "speed",
  ] as const

  const rows = data.rows.map((row, i) => ({
    date: new Date(boundaries[i]).toISOString().slice(0, 10),
    ...Object.fromEntries(fields.map((field) => [field, Number.isFinite(row[field]) ? row[field] : null])),
  }))

  return JSON.stringify({ version: 1, timezone: "UTC", currency: "USD", rows }, null, 2)
}
