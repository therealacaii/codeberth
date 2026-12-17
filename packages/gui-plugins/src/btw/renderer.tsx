import { createMemo, createSignal, lazy, onCleanup, Show, Suspense } from "solid-js"
import { Icon } from "@opencode/ui/icon"
import {
  Command,
  createKeyed,
  MenuItem,
  usePanel,
  type PanelTab,
  type Plugin,
  type SessionRef,
} from "@opencode/plugin/gui"
import {
  BuiltinPanel,
  BuiltinSideQuestion,
  BuiltinSlot,
  type BuiltinSlotMap,
  onIdle,
} from "@opencode/plugin/gui/builtin"
import type Btw from "./index"
import type { BtwTabView } from "./machine"
import { createBtw } from "./model"

const setup: Plugin.Setup<typeof Btw> = (ctx) => {
  const SessionBtwPanel = lazy(() => import("./panel"))
  const NavigationChats = lazy(() => import("./navigation-chats"))
  onCleanup(onIdle(() => void SessionBtwPanel.preload()))
  const sessions = ctx.sessions

  const openSessions = createMemo(() => {
    const keys = new Set(sessions.list().map((session) => session.key))
    const current = sessions.current()

    if (current) keys.add(current.key)

    return keys
  })

  const btw = createBtw(ctx)
  const [sidebarChat, setSidebarChat] = createSignal<{ key: string; id: string }>()

  ctx.add(Command, (): Command | undefined => {
    const current = sessions.current()

    if (!current?.id) return
    const origin = btw.origin(current.server.id, current.id)

    if (!origin) return
    const parent = sessions.list().find((item) => item.id === origin.parent && item.server.id === current.server.id)

    if (!parent || !btw.stored(parent, origin.id)) return

    return {
      id: "return",
      title: ctx.t("session.child.backToParent"),
      hidden: true,
      bind: "escape",
      editable: true,
      enabled: current.server.data.session.status(current.id) !== "running",
      run: () => {
        setSidebarChat({ key: parent.key, id: origin.id })
        ctx.tabs.open({ server: current.server.id, id: origin.parent }, { focus: true })
      },
    }
  })

  createKeyed(
    () => {
      const request = sidebarChat()
      const session = sessions.current()

      if (request && session?.key === request.key && !session.pending) return { session, id: request.id }
    },
    (input) => {
      setSidebarChat(undefined)
      btw.open(input.session, input.id)
    },
  )

  const reference = (input: BuiltinSlotMap["navigation.session"]): SessionRef | undefined => {
    const server = ctx.servers.get(input.serverID)
    const id = input.sessionID

    if (!server) return

    return {
      key: `${server.id}\n${id}`,
      id,
      tab: input.tab,
      server,
      get pending() {
        return server.data.session.creating(id)
      },
      get location() {
        return server.data.session.get(id)?.location ?? input.location
      },
    }
  }

  const conversations = (session?: SessionRef) => {
    if (!session) return []
    const order = ctx.layout.stored(session)

    // Don't load every unopened session's store when searching the sidebar.
    if (!order.length && !openSessions().has(session.key)) return []
    const store = ctx.stores.chats(session)

    if (!store.ready()) return []
    const saved = new Map(store.value?.chats.map((chat) => [chat.id, chat.question]))
    const ids = new Set([...order, ...saved.keys()])

    return [...ids].flatMap((id) => {
      const title = saved.get(id)

      return title ? [{ id, title }] : []
    })
  }

  ctx.add(BuiltinSlot, {
    at: "navigation.session",
    render(input) {
      if (input.surface !== "children") return
      const ref = createMemo(() => reference(input))
      const ids = createMemo(() => conversations(ref()).map((chat) => chat.id))

      return (
        <Show when={ids().length > 0 && ref()}>
          {(session) => (
            <Suspense>
              <NavigationChats
                session={session()}
                ids={ids()}
                query={input.query}
                btw={btw}
                open={(id) => {
                  setSidebarChat({ key: session().key, id })
                  input.open()
                }}
              />
            </Suspense>
          )}
        </Show>
      )
    },
  })

  // Changes when a session mounts or unmounts, not on every switch between sessions.
  const mounted = createMemo(() => !!sessions.current()?.id)

  const prompt = async (quote?: string, source?: { revealID: string; partID: string }) => {
    const session = sessions.current()

    if (!session?.id || ctx.signal.aborted) return

    const chats = quote ? conversations(session) : []

    if (quote && chats.length) {
      const target = await ctx.dialogs.select({
        title: ctx.t("session.quote.add"),
        options: [
          ...chats.map((chat) => ({ title: chat.title, value: chat.id })),
          { title: ctx.t("session.sideQuestion"), value: "" },
        ],
      })

      if (target === undefined || ctx.signal.aborted || sessions.current()?.visit !== session.visit) return

      if (target) {
        if (!btw.stored(session, target)) return void ctx.toast.show({ title: ctx.t("common.requestFailed") })
        btw.quote(session, target, quote, source)
        btw.open(session, target)

        return
      }
    }

    const preview = quote && (quote.length > 200 ? `${quote.slice(0, 200)}…` : quote)

    const question = (
      await ctx.dialogs.prompt({
        title: ctx.t("session.sideQuestion"),
        description: preview ? ctx.t("command.quoteDescription", { quote: preview }) : ctx.t("command.description"),
      })
    )?.trim()

    if (!question || ctx.signal.aborted || sessions.current()?.visit !== session.visit) return

    btw.ask(question, quote, source)
  }

  ctx.add(BuiltinSideQuestion, {
    prompt,
    reveal(session, anchor, text) {
      const [id, part] = anchor.split("/")

      if (!id || !part || !btw.stored(session, id)) return false
      btw.setReveal({ key: session.key, id, part, text })
      btw.open(session, id)

      return true
    },
    titles: (input) => conversations(reference(input)).map((chat) => chat.title),
  })

  ctx.add(
    Command,
    (): Command => ({
      id: "prompt",
      title: ctx.t("session.sideQuestion"),
      description: ctx.t("command.description"),
      group: ctx.t("command.category.session"),
      section: "session",
      bind: "mod+alt+q, mod+alt+;",
      editable: true,
      enabled: mounted(),
      run: () => prompt(),
    }),
  )

  ctx.add(MenuItem, (): MenuItem | undefined =>
    mounted()
      ? {
          menu: "session.panel",
          id: "prompt",
          title: ctx.t("session.sideQuestion"),
          keybind: `${ctx.id}.prompt`,
          run: () => void prompt(),
        }
      : undefined,
  )

  // Tab objects per session, reused so strip updates and session switches do not rebuild a trigger.
  const tabs = new Map<string, Map<string, PanelTab>>()
  const title = (view: BtwTabView) => (view.status === "ready" ? view.question : ctx.t("tab.title"))

  // Drops the tab objects and chats of sessions whose shell tab closed.
  createKeyed(
    () => [...openSessions()].join("\u0000"),
    () => {
      const keep = openSessions()

      tabs.forEach((_cache, key) => {
        if (!keep.has(key)) tabs.delete(key)
      })
      btw.prune(keep)
    },
  )

  ctx.add(
    Command,
    (): Command => ({
      id: "ask",
      title: ctx.t("session.sideQuestion"),
      description: ctx.t("command.description"),
      group: ctx.t("command.category.session"),
      section: "session",
      slash: { name: "btw", arguments: true },
      hidden: true,
      enabled: mounted(),
      run: (input) => btw.ask(input),
    }),
  )

  ctx.add(BuiltinPanel, {
    id: "main",
    region: "side",
    mobile: {
      get title() {
        return ctx.t("session.sideQuestion")
      },
      order: 65,
      kind: "menu",
      icon: "outline-quote",
    },
    transient: true,
    // Layouts saved before plugins store the tab as "btw"; as a panel key it leaves like any unlisted transient tab.
    legacy: { btw: "main" },
    // One tab per question. A restored tab stays listed but hidden until the session's store loads so restore keeps
    // it; afterwards a tab without a stored question leaves the strip. A question asked here shows at once.
    list: (input) => {
      if (input.open.length === 0) return []

      const session = input.session
      const cache = tabs.get(session.key) ?? new Map<string, PanelTab>()
      tabs.set(session.key, cache)

      return input.open.flatMap((id) => {
        if (btw.tab(session, id).status === "missing") return []

        const existing = cache.get(id)

        if (existing) return [existing]

        const tab: PanelTab = {
          id,
          get title() {
            return title(btw.tab(session, id))
          },
          get hidden() {
            return btw.tab(session, id).status === "loading"
          },
          label: (state) => (
            <div class="flex min-w-0 items-center gap-1.5">
              <Icon name="comment" class="shrink-0" />
              <span class="truncate">{title(btw.tab(state.session, id))}</span>
              <Show when={btw.unread(state.session, id)}>
                <span
                  role="img"
                  aria-label={ctx.t("tab.unread")}
                  class="size-1.5 shrink-0 rounded-full bg-v2-state-fg-info"
                />
              </Show>
            </div>
          ),
        }

        cache.set(id, tab)

        return [tab]
      })
    },
    render: (props) => {
      const panel = usePanel()

      // Mobile mounts the panel's "main" tab, not the individual question's tab.
      const chat = createMemo(() => {
        if (panel.placement() !== "mobile") return props.tab.id
        const ids = panel.open()

        const selected = ids.find((id) => {
          const state = ctx.layout.state(`${ctx.id}:${id}`, props.session)

          return state === "visible" || state === "active"
        })

        return selected ?? ids.at(-1)
      })

      createKeyed(
        () => {
          const id = chat()

          return panel.visible() && id && btw.unread(props.session, id) && id
        },
        (id) => btw.seen(props.session, id),
      )

      return (
        <Suspense>
          <Show when={chat()} keyed>
            {(id) => <SessionBtwPanel btw={btw} session={props.session} id={id} composer={props.screen.composer} />}
          </Show>
        </Suspense>
      )
    },
    close: (input) => {
      btw.remove(input.session, input.tab.id)
      tabs.get(input.session.key)?.delete(input.tab.id)
    },
  })
}

export default setup
