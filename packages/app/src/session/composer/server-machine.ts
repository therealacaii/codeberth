export type Server = { id: string; url: string; command: string; cwd: string; callID: string }

export type ServerState =
  | { type: "ready"; items: Server[] }
  | { type: "managing"; items: Server[]; item: Server }
  | { type: "disposed"; items: Server[] }

type Event =
  | { type: "scan"; found: Server[] }
  | { type: "manage"; item: Server }
  | { type: "settled"; item: Server }
  | { type: "disposed" }

export function transitionServers(state: ServerState, event: Event): ServerState {
  if (state.type === "disposed") return state

  if (event.type === "disposed") return { type: "disposed", items: [] }

  if (event.type === "manage")
    return state.type === "ready" && state.items.includes(event.item)
      ? { type: "managing", items: state.items, item: event.item }
      : state

  if (event.type === "settled")
    return state.type === "managing" && event.item === state.item ? { type: "ready", items: state.items } : state

  // Each scan covers every live shell. Preserve row identity while a menu is open.
  const items = [...new Map(event.found.map((item) => [item.url, item])).values()].map(
    (item) =>
      state.items.find((old) => old.url === item.url && old.id === item.id && old.callID === item.callID) ?? item,
  )

  if (items.length === state.items.length && items.every((item, index) => item === state.items[index])) return state

  return { ...state, items }
}

// A compound shell script may also migrate data or change files. Only replay a direct server invocation.
export function restartable(command: string) {
  return (
    !/[;&|`$<>\n\r()]/.test(command) &&
    /^(?:[\w./-]+\/)?(?:(?:bun|npm|pnpm|yarn)(?: run)? (?:dev|start|serve|preview)|python3? -m http\.server|vite|next dev|astro dev|uvicorn|flask run|rails server|http-server|serve)(?: |$)/.test(
      command.trim(),
    )
  )
}
