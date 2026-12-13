import type { ExperimentalUsageResetInput, UsageLimitsResetStatus } from "@opencode/client/promise"

type Action = ExperimentalUsageResetInput["action"]

export type ResetState =
  | { type: "idle" }
  | { type: "waiting"; action: Action; attempt: number; confirmation?: string }
  | { type: "result"; data: UsageLimitsResetStatus; attempt: number }
  | { type: "switched" }
  | { type: "disposed" }

export type ResetEvent =
  | { type: "review" | "confirm" | "reconcile" | "switched" | "disposed" }
  | { type: "received"; data: UsageLimitsResetStatus; attempt: number }
  | { type: "failed"; attempt: number }

export function transitionReset(state: ResetState, event: ResetEvent): ResetState {
  if (state.type === "disposed") return state

  if (event.type === "disposed") return { type: "disposed" }

  if (state.type === "switched") return state

  if (event.type === "switched") return { type: "switched" }

  if (state.type === "waiting") {
    if (event.type !== "received" && event.type !== "failed") return state

    if (event.attempt !== state.attempt) return state

    if (event.type === "received") return { type: "result", data: event.data, attempt: state.attempt }

    return {
      type: "result",
      attempt: state.attempt,
      data: { status: state.action === "review" ? "unavailable" : "uncertain", history: [] },
    }
  }

  if (state.type === "idle") return event.type === "review" ? { type: "waiting", action: "review", attempt: 1 } : state
  const action = resetAction(state.data)

  if (!action || event.type !== action) return state

  return {
    type: "waiting",
    action,
    attempt: state.attempt + 1,
    confirmation: event.type === "confirm" ? state.data.confirmation : undefined,
  }
}

export function resetAction(data: UsageLimitsResetStatus): Action | undefined {
  if (data.status === "ready" && data.confirmation) return "confirm"

  if (data.status === "uncertain" || data.status === "pending") return "reconcile"

  if (data.status === "reset" || data.status === "restored") return

  return "review"
}
