type ResumeTarget = { sessionID: string; failureID: string }

export type ResumeState = { type: "idle" } | { type: "pending"; target: ResumeTarget }

export type ResumeEvent = { type: "request" | "settled"; target: ResumeTarget }

const idle: ResumeState = { type: "idle" }

export function transitionResume(state: ResumeState, event: ResumeEvent): ResumeState {
  if (event.type === "request") return state.type === "idle" ? { type: "pending", target: event.target } : state

  return state.type === "pending" && state.target === event.target ? idle : state
}
