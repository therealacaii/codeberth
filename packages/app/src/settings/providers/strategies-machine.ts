import type { ExperimentalUsageStrategiesInput, UsageLimitsStrategySetting } from "@opencode/client/promise"

export type Scope = ExperimentalUsageStrategiesInput["scope"]

type Change = NonNullable<ExperimentalUsageStrategiesInput["change"]>

type Rows = UsageLimitsStrategySetting[]

export type State =
  | { type: "idle" }
  | { type: "disposed" }
  | { type: "loading"; scope: Scope; attempt: number }
  | { type: "saving"; scope: Scope; attempt: number; rows: Rows; change: Change }
  | { type: "ready"; scope: Scope; attempt: number; rows: Rows }
  | { type: "failed"; scope: Scope; attempt: number }

export type Event =
  | { type: "load"; scope: Scope }
  | { type: "change"; change: Change }
  | { type: "result"; rows: Rows | null; attempt: number }
  | { type: "disposed" }

export function transition(state: State, event: Event): State {
  if (state.type === "disposed") return state

  if (event.type === "disposed") return { type: "disposed" }

  if (state.type === "loading" || state.type === "saving") {
    if (event.type !== "result" || event.attempt !== state.attempt) return state

    return event.rows
      ? { type: "ready", rows: event.rows, scope: state.scope, attempt: state.attempt }
      : { type: "failed", scope: state.scope, attempt: state.attempt }
  }

  if (event.type === "load")
    return { type: "loading", scope: event.scope, attempt: state.type === "idle" ? 1 : state.attempt + 1 }

  if (state.type !== "ready" || event.type !== "change") return state

  return { ...state, type: "saving", attempt: state.attempt + 1, change: event.change }
}

export function view(state: State) {
  return {
    scope: "scope" in state ? state.scope : "global",
    busy: state.type === "saving" || state.type === "loading",
    failed: state.type === "failed",
    rows: "rows" in state ? state.rows : [],
  } as const
}
