import { Schema } from "effect"
import { createMemo, createSignal } from "solid-js"
import type { Target } from "./work"
import { reconcile } from "solid-js/store"
import { Persistence } from "@/runtime/persistence/schema"
import { Persist, persisted } from "@/runtime/persistence/storage"

export function createRepositories() {
  // Keep navigation local to this window. Never persist forms or replay a publish action.
  const [history, update] = createSignal<{ pages: (Target | undefined)[]; index: number }>({
    pages: [undefined],
    index: 0,
  })

  function visit(target?: Target) {
    update(({ pages, index }) => {
      const next = [...pages.slice(0, index + 1), target].slice(-100)

      return { pages: next, index: next.length - 1 }
    })
  }

  function move(delta: number) {
    update((value) => {
      const index = value.index + delta

      return index < 0 || index >= value.pages.length ? value : { ...value, index }
    })
  }

  const [state, set, , persistence] = persisted(
    { ...Persist.global("repositories.github"), sync: true },
    Persistence.struct({
      enabled: Schema.Boolean,
      excluded: Persistence.record(Schema.Boolean),
      favorites: Persistence.optional(Persistence.record(Schema.Boolean)),
      pinned: Persistence.optional(Persistence.record(Schema.Boolean)),
      pinOrder: Persistence.optional(Persistence.record(Persistence.array(Schema.String))),
      viewed: Persistence.optional(Persistence.record(Schema.String)),
      links: Persistence.record(Schema.String),
      pulls: Persistence.optional(Persistence.record(Schema.String)),
      bindings: Persistence.optional(Persistence.record(Schema.String)),
      account: Persistence.optional(Schema.String),
      accounts: Persistence.optional(Persistence.record(Schema.String)),
      disconnected: Persistence.optional(Persistence.record(Schema.Boolean)),
      project: Schema.String,
      search: Schema.String,
    }),
    { enabled: false, excluded: {}, links: {}, project: "", search: "" },
  )

  function targets(key: string, checkout?: { preferred?: string; repositories: readonly string[] }) {
    const name = state.bindings?.[key] || checkout?.preferred

    return name ? [name] : (checkout?.repositories ?? [])
  }

  function bind(key: string, name: string) {
    const next = { ...state.bindings }

    if (name) next[key] = name
    else delete next[key]
    set("bindings", reconcile(next))
    persistence.flush?.()
  }

  const group = () => `group:${state.project}`

  const pins = createMemo(() => {
    const saved = state.pinOrder?.[group()]

    if (saved) return saved

    // Older versions shared one list. Keep it in My repositories until the first edit.
    return state.project ? [] : Object.keys(state.pinned ?? {}).filter((key) => state.pinned?.[key]).reverse()
  })

  const ranks = createMemo(() => new Map(pins().map((name, index) => [name, index])))

  function toggle(field: "pinned" | "favorites", name: string) {
    const key = name.toLowerCase()

    if (field === "pinned") {
      const order = ranks().has(key) ? pins().filter((item) => item !== key) : [key, ...pins()]

      set("pinOrder", { ...state.pinOrder, [group()]: order })
      persistence.flush?.()

      return
    }

    const next = { ...state[field] }

    if (next[key]) delete next[key]
    else next[key] = true
    set(field, reconcile(next))
    persistence.flush?.()
  }

  function assign(repository: string, login: string) {
    const next = { ...state.accounts }
    const key = repository.toLowerCase()

    if (login) next[key] = login
    else delete next[key]
    set("accounts", reconcile(next))
    persistence.flush?.()
  }

  function connect(login: string, enabled: boolean) {
    set("disconnected", { ...state.disconnected, [login]: !enabled })

    if (enabled) set("account", login)

    if (!enabled && state.account === login) set("account", "")

    persistence.flush?.()
  }

  function link(kind: "issues" | "changes", key: string, number: string) {
    if (kind === "issues") set("links", key, number)

    if (kind === "changes") set("pulls", { ...state.pulls, [key]: number })
    persistence.flush?.()
  }

  return {
    target: () => history().pages[history().index],
    markViewed(key: string, version?: string) {
      const next = { ...state.viewed }

      if (version) next[key] = version
      else delete next[key]
      set("viewed", reconcile(next))
      persistence.flush?.()
    },
    visit,
    move,
    toggle,
    pinRank: (name: string) => ranks().get(name.toLowerCase()),
    state,
    set,
    targets,
    bind,
    assign,
    connect,
    link,
    active: (key: string) => state.enabled && !state.excluded[key],
  }
}
