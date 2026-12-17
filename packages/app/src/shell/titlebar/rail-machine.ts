export type State = { type: "idle" } | { type: "dragging"; from: string; over: string }

type Event = { type: "start" | "over"; id: string } | { type: "end" }

export function transition(state: State, event: Event): State {
  if (event.type === "start") return { type: "dragging", from: event.id, over: event.id }

  if (state.type === "idle") return state

  if (event.type === "end") return { type: "idle" }

  return state.over === event.id ? state : { ...state, over: event.id }
}

export function view(state: State) {
  return state.type === "idle" ? {} : { from: state.from, over: state.over }
}
