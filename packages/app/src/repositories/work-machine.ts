import { createSignal, onCleanup } from "solid-js"

type State = { status: "ready" | "failed" | "disposed" } | { status: "running"; id: symbol }

type Event = { type: "start"; id: symbol } | { type: "done" | "fail"; id: symbol } | { type: "dispose" }

export function transition(state: State, event: Event): State {
  if (state.status === "disposed") return state

  if (event.type === "dispose") return { status: "disposed" }

  if (event.type === "start") return state.status === "running" ? state : { status: "running", id: event.id }

  if (state.status !== "running" || state.id !== event.id) return state

  return { status: event.type === "done" ? "ready" : "failed" }
}

export function createOperation() {
  const [state, set] = createSignal<State>({ status: "ready" })
  const controller = new AbortController()
  onCleanup(() => {
    set((current) => transition(current, { type: "dispose" }))
    controller.abort()
  })

  return {
    pending: () => state().status === "running",
    failed: () => state().status === "failed",
    run<T>(task: (signal: AbortSignal) => Promise<T>, apply: (result: T) => void) {
      const current = state()
      const next = transition(current, { type: "start", id: Symbol() })

      if (next === current || next.status !== "running") return
      set(next)
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(60000)])
      const fail = () => set((value) => transition(value, { type: "fail", id: next.id }))
      signal.addEventListener("abort", fail, { once: true })
      void task(signal)
        .then((result) => {
          if (state() !== next || signal.aborted) return
          apply(result)
          set((value) => transition(value, { type: "done", id: next.id }))
        })
        .catch(fail)
        .finally(() => signal.removeEventListener("abort", fail))
    },
  }
}
