export type NextPromptState =
  | { type: "idle" }
  | { type: "loading"; key: string; attempt: symbol }
  | { type: "offered"; key: string; text: string }
  | { type: "dismissed"; key: string }

export type NextPromptEvent =
  | { type: "sync"; key: string | undefined; eligible: boolean; attempt: symbol }
  | { type: "settled"; attempt: symbol; text: string | undefined }
  | { type: "dismissed" }
  | { type: "disposed" }

export const INITIAL_NEXT_PROMPT: NextPromptState = { type: "idle" }

export function transitionNextPrompt(state: NextPromptState, event: NextPromptEvent): NextPromptState {
  if (event.type === "disposed") return INITIAL_NEXT_PROMPT

  if (event.type === "settled") {
    if (state.type !== "loading" || state.attempt !== event.attempt) return state

    return event.text ? { type: "offered", key: state.key, text: event.text } : { type: "dismissed", key: state.key }
  }

  if (event.type === "dismissed") {
    if (state.type !== "loading" && state.type !== "offered") return state

    return { type: "dismissed", key: state.key }
  }

  if (!event.key) return INITIAL_NEXT_PROMPT

  if (state.type !== "idle" && state.key === event.key) {
    return !event.eligible && state.type === "loading" ? { type: "dismissed", key: state.key } : state
  }

  if (!event.eligible) return INITIAL_NEXT_PROMPT

  return { type: "loading", key: event.key, attempt: event.attempt }
}
