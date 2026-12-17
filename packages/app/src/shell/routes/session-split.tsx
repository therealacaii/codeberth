import { Key } from "@solid-primitives/keyed"
import { createResizeObserver } from "@solid-primitives/resize-observer"
import {
  batch,
  createContext,
  createComputed,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  on,
  onCleanup,
  startTransition,
  Show,
  useContext,
  type JSX,
  type ParentProps,
} from "solid-js"
import { Schema } from "effect"
import { base64Encode } from "@opencode/util/encode"
import { Button } from "@opencode/ui/button"
import { Icon } from "@opencode/ui/icon"
import { IconButton } from "@opencode/ui/icon-button"
import { ResizeHandle } from "@opencode/ui/resize-handle"
import { useLanguage } from "@/runtime/i18n/language"
import { useCommand } from "@/shell/commands/command"
import { IS_MAC } from "@/shell/commands/keymap"
import { Persistence } from "@/runtime/persistence/schema"
import { Persist, persisted } from "@/runtime/persistence/storage"
import { useGlobal } from "@/runtime/server/runtime"
import { SessionLoading } from "@/session/session-frame"
import { SessionPaneContext } from "@/session/pane-context"
import { ProjectIcon } from "@/shell/layout/project-icon"
import { useCurrentRoute, type LayoutRoute } from "@/shell/state/layout"
import { CollapsedSidebarToggleSpace } from "@/shell/sidebar-toggle"
import { tabKey, useTabs, type SessionTab } from "@/shell/tabs/tabs"

const Split = Persistence.struct({
  panes: Persistence.array(
    Persistence.struct({
      key: Schema.String,
      share: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
    }),
  ),
})

const SplitContext = createContext<ReturnType<typeof createSplit>>()

export function useSessionSplit() {
  return useContext(SplitContext)
}

export function SessionSplitProvider(props: ParentProps) {
  const split = createSplit()

  return <SplitContext.Provider value={split}>{props.children}</SplitContext.Provider>
}

function createSplit() {
  const route = useCurrentRoute()
  const tabs = useTabs()

  const active = createMemo(() => {
    const current = route()

    return current.type === "session" ? current : undefined
  })

  const [header, setHeader] = createSignal<HTMLDivElement>()
  const [saved, setSaved, , loaded] = persisted(Persist.window("tabs.split"), Split, { panes: [] })
  const restored = () => loaded() && tabs.restoreReady()
  const ready = () => loaded() && (saved.panes.length === 0 || restored())

  const openTabs = createMemo(
    () => new Map(tabs.visible.flatMap((tab) => (tab.type === "session" ? [[tabKey(tab), tab]] : []))),
  )

  const entries = createMemo(() => {
    if (!restored()) return []

    return saved.panes.flatMap((entry) => {
      const tab = openTabs().get(entry.key)

      return tab ? [{ tab, share: entry.share }] : []
    })
  })

  const panes = createMemo(() => entries().map((entry) => entry.tab))
  const shares = createMemo(() => entries().map((entry) => entry.share))

  const activeTab = createMemo(() => {
    const current = active()

    if (!current) return

    const tab = tabs.sessionTab(current.server, current.sessionId)

    return tab?.type === "session" ? tab : sessionTab(current)
  })

  const activeKey = () => {
    const tab = activeTab()

    return tab ? tabKey(tab) : undefined
  }

  const showing = () => panes().length > 1

  createComputed(() => tabs.setSplitSide(!!active() && showing()))
  onCleanup(() => tabs.setSplitSide(false))

  // Resolve saved keys only after the window's tabs have loaded. Closing a shell tab removes its split slot too.
  createEffect(
    on(
      () => restored() && openTabs(),
      (open) => {
        if (!open) return

        const unique = new Set<string>()

        const remaining = saved.panes.filter((pane) => {
          if (!open.has(pane.key) || unique.has(pane.key)) return false

          unique.add(pane.key)

          return true
        })

        if (remaining.length !== saved.panes.length) setSaved("panes", remaining.length > 1 ? remaining : [])
      },
    ),
  )

  // Selecting a different session replaces the previously active slot, keeping that slot's width.
  let previous: string | undefined
  createEffect(
    on(
      () => restored() && activeKey(),
      (key) => {
        if (!key || previous === key) return

        const before = previous
        previous = key

        if (!before || !openTabs().has(before) || saved.panes.some((pane) => pane.key === key)) return

        const tab = activeTab()

        if (!tab || !saved.panes.some((pane) => pane.key === before)) return

        void startTransition(() => {
          tabs.addSessionTab(tab)
          setSaved("panes", (panes) => panes.map((pane) => (pane.key === before ? { ...pane, key } : pane)))
        })
      },
    ),
  )

  return {
    header,
    setHeader,
    active,
    activeKey,
    panes,
    ready,
    showing,
    shares,
    setShares(shares: number[]) {
      const widths = new Map(panes().map((tab, index) => [tabKey(tab), shares[index]]))

      setSaved("panes", (panes) => panes.map((pane) => ({ ...pane, share: widths.get(pane.key) ?? pane.share })))
    },
    add(tab: SessionTab) {
      const current = activeTab()

      if (!current || !ready() || tabKey(current) === tabKey(tab)) return

      batch(() => {
        tabs.addSessionTab(current)
        const added = tabs.addSessionTab(tab)
        const open = showing() ? saved.panes : [{ key: tabKey(current), share: 1 }]

        if (!showing()) tabs.rememberSide(current)

        if (!open.some((pane) => pane.key === tabKey(added)))
          setSaved("panes", [...open, { key: tabKey(added), share: 1 }])
      })
    },
    select(tab: SessionTab) {
      if (activeKey() === tabKey(tab)) return

      tabs.select(tabs.addSessionTab(tab))
    },
    remove(tab: SessionTab) {
      const current = panes()
      const key = tabKey(tab)
      const index = current.findIndex((item) => tabKey(item) === key)

      if (index < 0) return

      const neighbor = current[index + 1] ?? current[index - 1]

      batch(() => {
        setSaved("panes", current.length <= 2 ? [] : saved.panes.filter((pane) => pane.key !== key))

        if (neighbor && activeKey() === key) tabs.select(tabs.addSessionTab(neighbor))
      })
    },
  }
}

function sessionTab(route: Extract<LayoutRoute, { type: "session" }>): SessionTab {
  return { type: "session", server: route.server, sessionId: route.sessionId }
}

const paneSize = { minWidth: 300, preferredWidth: 360, gap: 8 }

export function SessionSplitView(props: { render: (tab?: SessionTab) => JSX.Element }) {
  const split = useSessionSplit()

  if (!split) return props.render()

  const language = useLanguage()
  const global = useGlobal()
  const tabs = useTabs()
  const [container, setContainer] = createSignal<HTMLDivElement>()
  const [width, setWidth] = createSignal(0)
  createResizeObserver(container, (size) => setWidth(size.width))

  const name = (tab: SessionTab) =>
    global.serverCtx(tab.server)?.data.session.get(id(tab))?.title || language.t("session.tab.session")

  const id = (tab: SessionTab) => {
    const route = split.active()

    if (route && isActive(tab)) return route.sessionId

    const stored = tabs.sessionTab(tab.server, tab.sessionId)

    return stored?.type === "session" ? (stored.routeSessionId ?? tab.sessionId) : tab.sessionId
  }

  const isActive = (tab: SessionTab) => tabKey(tab) === split.activeKey()
  const showing = split.showing
  const command = useCommand()
  command.register("session-split", () =>
    (["previous", "next"] as const).map((direction) => ({
      id: `session.split.${direction}`,
      title: `${language.t("session.split.sessions")}: ${language.t(`command.session.${direction}`)}`,
      category: language.t("command.category.session"),
      // macOS translates Fn + arrows to Home/End and PageUp/PageDown.
      keybind: direction === "previous"
        ? IS_MAC ? "mod+alt+arrowup,ctrl+home,ctrl+pageup" : "mod+alt+arrowup"
        : IS_MAC ? "mod+alt+arrowdown,ctrl+end,ctrl+pagedown" : "mod+alt+arrowdown",
      editable: true,
      disabled: !showing(),
      onSelect: () => {
        const panes = split.panes()
        const index = panes.findIndex(isActive)
        const target = panes[(index + (direction === "next" ? 1 : -1) + panes.length) % panes.length]

        if (target) split.select(target)
      },
    })),
  )

  const columns = createMemo(() =>
    Math.min(
      split.panes().length,
      Math.max(1, Math.floor((width() + paneSize.gap) / (paneSize.preferredWidth + paneSize.gap))),
    ),
  )

  const beside = () => showing() && columns() > 1

  // Keep the entire row the same length during a drag. Only the space above each pane's minimum is shared.
  const [preview, setPreview] = createSignal<number[]>()

  const shares = createMemo(() => {
    const transient = preview()

    if (transient) return transient

    const values = split.panes().map((_, index) => split.shares()[index] ?? 1)

    return values.some((value) => value > 0) ? values : values.map(() => 1)
  })

  const pixelsPerShare = createMemo(() => {
    const available = (width() + paneSize.gap) / columns() - paneSize.gap

    return (
      (Math.max(0, available - paneSize.minWidth) * shares().length) /
      (shares().reduce((sum, share) => sum + share, 0) || 1)
    )
  })

  const paneWidth = (index: number) => paneSize.minWidth + (shares()[index] ?? 0) * pixelsPerShare()

  const resizedShares = (index: number, size: number) => {
    const unit = pixelsPerShare()
    const current = shares()
    const pair = (current[index] ?? 0) + (current[index + 1] ?? 0)

    if (unit <= 0 || pair <= 0) return

    const share = Math.min(pair, Math.max(0, (size - paneSize.minWidth) / unit))

    return current.map((value, position) => {
      if (position === index) return share

      if (position === index + 1) return pair - share

      return value
    })
  }

  const finishDrag = () => {
    const pending = preview()
    batch(() => {
      if (pending && pending.length === split.panes().length) split.setShares(pending)
      setPreview(undefined)
    })
  }

  return (
    <Show when={split.ready()} fallback={<SessionLoading />}>
      <Show when={showing()}>
        <div class="mx-2 mb-1 flex shrink-0 items-start">
          {/* The first 24px tab (plus border and padding) shares the floating toggle’s 32px center line. */}
          <CollapsedSidebarToggleSpace start={8} class="[&~div]:mt-[calc(var(--shell-top-inset,8px)+7px)]" />
          <div
            role="group"
            aria-label={language.t("session.split.sessions")}
            data-split-tabs
            data-focus-scope
            data-scrollable
            class="flex max-h-24 min-w-0 flex-1 flex-wrap gap-1 overflow-y-auto rounded-[8px] border border-v2-border-border-muted bg-v2-background-bg-base p-1"
          >
            <Key each={split.panes()} by={tabKey}>
              {(tab) => {
                const project = createMemo(() => {
                  const ctx = global.serverCtx(tab().server)
                  const session = ctx?.data.session.get(id(tab())) ?? ctx?.data.session.get(tab().sessionId)

                  return session && ctx?.projects.forSession(session)
                })

                return (
                  <div class="flex max-w-full min-w-0 items-center gap-0.5">
                    <Button
                      size="small"
                      variant={isActive(tab()) ? "neutral" : "ghost-muted"}
                      aria-pressed={isActive(tab())}
                      class="max-w-56 min-w-0"
                      onClick={() => split.select(tab())}
                    >
                      <Show when={project()}>
                        {(value) => <ProjectIcon project={value()} class="size-4 shrink-0" aria-hidden="true" />}
                      </Show>
                      <span dir="auto" class="truncate">
                        {name(tab())}
                      </span>
                    </Button>
                    <IconButton
                      variant="ghost-muted"
                      size="small"
                      icon={<Icon name="close" />}
                      aria-label={language.t("session.split.remove", { title: name(tab()) })}
                      onClick={() => split.remove(tab())}
                    />
                  </div>
                )
              }}
            </Key>
          </div>
          <div
            ref={split.setHeader}
            data-slot="split-header-actions"
            class="ms-1 flex shrink-0 items-center empty:hidden has-[>div:empty]:hidden"
          />
        </div>
      </Show>
      <div
        ref={setContainer}
        data-slot="session-split"
        data-beside={beside() ? "" : undefined}
        data-scrollable={beside() ? "" : undefined}
        data-focus-scope
        class="flex min-h-0 min-w-0 flex-1"
        classList={{ "overflow-x-auto": beside() }}
      >
        <Show when={showing()} fallback={<div class="flex min-h-0 min-w-0 flex-1 flex-col">{props.render()}</div>}>
          <Key each={split.panes()} by={tabKey}>
            {(tab, index) => {
              const active = () => isActive(tab())
              const paneID = createUniqueId()
              const size = () => paneWidth(index())
              const max = () => size() + paneWidth(index() + 1) - paneSize.minWidth
              let pane: HTMLElement | undefined

              createEffect(() => {
                if (!beside() || !active()) return

                pane?.scrollIntoView({ block: "nearest", inline: "nearest" })
              })

              return (
                <>
                  <Show when={beside() || active()}>
                    <section
                      ref={(element) => (pane = element)}
                      id={paneID}
                      data-session-split-pane
                      aria-label={name(tab())}
                      data-active={active() ? "" : undefined}
                      data-focus-scope
                      class="flex min-h-0 min-w-0 flex-col"
                      classList={{ "shrink-0": beside(), "flex-1": !beside() }}
                      style={{
                        "flex-basis": beside() ? `${size()}px` : undefined,
                      }}
                      onFocusIn={() => split.select(tab())}
                      onPointerDown={() => split.select(tab())}
                    >
                      <SessionPaneContext.Provider
                        value={{
                          params: {
                            get id() {
                              return id(tab())
                            },
                            get serverKey() {
                              return base64Encode(tab().server)
                            },
                          },
                          active,
                          contains: (target) => target instanceof Node && !!pane?.contains(target),
                        }}
                      >
                        {props.render(tab())}
                      </SessionPaneContext.Provider>
                    </section>
                  </Show>
                  <Show when={beside() && index() + 1 < split.panes().length}>
                    <div class="relative shrink-0" style={{ width: `${paneSize.gap}px` }}>
                      <ResizeHandle
                        direction="horizontal"
                        size={size()}
                        min={paneSize.minWidth}
                        max={max()}
                        onResize={(value) => setPreview(resizedShares(index(), value))}
                        onDraggingChange={(dragging) => {
                          if (!dragging) finishDrag()
                        }}
                        class="group touch-none [-webkit-app-region:no-drag] focus-visible:-outline-offset-2"
                        style={{ "inset-inline-end": "50%" }}
                        role="separator"
                        tabIndex={0}
                        aria-orientation="vertical"
                        aria-controls={paneID}
                        aria-label={language.t("session.split.resize", { title: name(tab()) })}
                        aria-valuemin={paneSize.minWidth}
                        aria-valuemax={Math.round(max())}
                        aria-valuenow={Math.round(size())}
                        onKeyDown={(event) => {
                          const sign = getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1
                          const step = event.shiftKey ? 48 : 16

                          const target = {
                            ArrowLeft: size() - sign * step,
                            ArrowRight: size() + sign * step,
                            Home: paneSize.minWidth,
                            End: max(),
                          }

                          if (event.altKey || event.ctrlKey || event.metaKey) return

                          const key = event.key

                          if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return

                          event.preventDefault()
                          const values = resizedShares(index(), target[key])

                          if (values) split.setShares(values)
                        }}
                      >
                        <span
                          aria-hidden="true"
                          class="pointer-events-none absolute start-1/2 top-1/2 h-8 w-0.5 -translate-y-1/2 rounded-full bg-v2-border-border-strong [margin-inline-start:-1px] group-hover:bg-v2-icon-icon-muted group-data-[dragging]:bg-v2-icon-icon-accent"
                        />
                      </ResizeHandle>
                    </div>
                  </Show>
                </>
              )
            }}
          </Key>
        </Show>
      </div>
    </Show>
  )
}
