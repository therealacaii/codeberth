import { batch, createEffect, createMemo, createSignal, on, onCleanup, Show, type JSX } from "solid-js"
import { produce, reconcile } from "solid-js/store"
import { Schema } from "effect"
import { Button } from "@opencode/ui/button"
import { Icon } from "@opencode/ui/icon"
import { IconButton } from "@opencode/ui/icon-button"
import { Tooltip } from "@opencode/ui/tooltip"
import { Menu } from "@opencode/ui/menu"
import { BuiltinSideQuestion } from "@opencode/plugin/gui/builtin"
import { uuid } from "@opencode/util/uuid"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { Persistence } from "@/runtime/persistence/schema"
import { Persist, persisted } from "@/runtime/persistence/storage"
import { ServerConnection, useServers } from "@/runtime/server/registry"
import { useGlobal } from "@/runtime/server/runtime"
import { usePluginHost } from "@/runtime/plugin/host"
import { PluginSlot } from "@/runtime/plugin/render"
import { useLayout } from "@/shell/state/layout"
import { useSessionSplit } from "@/shell/routes/session-split"
import { revealSession, revealTarget } from "./reveal"
import { useNavigate } from "@solidjs/router"
import { useSettings } from "@/settings/model"
import { useSettingsSurface } from "@/settings/surface"
import { createProjectSessionActions } from "@/shell/tabs/project-sessions"
import { tabKey, useTabs } from "@/shell/tabs/tabs"
import type { BuiltinSlotMap } from "@opencode/plugin/gui/builtin"
import type { InboxEntry } from "@/shell/titlebar/inbox-model"
import { usePins } from "@/shell/titlebar/pinned-area"
import { nextManualGroupColor, nextManualGroupNumber } from "@/shell/titlebar/tab-groups"
import { draftKey, navigationKey, type NavigationKey, type NavSession, type RowKey, type SessionRow } from "./model"
import { createAutoArchive, createNavigationArchive } from "./archive"
import type { NavigationGroupsStore } from "./groups"
import { NavigationList } from "./list"
import { NavigationViewMenu } from "./view-menu"
import { NavigationRowActionButtons, toggleRowAction } from "./row-actions"
import { layoutLines, shownLayout } from "./row-layout"
import { createNavigationSource } from "./source"
import { moreStep, navigationView } from "./view"
import { createChatFolders } from "./folders"

const SessionsViewSchema = Persistence.struct({
  collapsed: Persistence.record(Schema.Boolean),
  expanded: Persistence.record(Schema.Number),
})


/**
 * What New navigation shares across one window in both modes: the source, the Inbox entry of each session, the
 * announcements' live region text, and auto-archive. Create it once per window while New navigation is on.
 */
export function createNavigationWindow() {
  const global = useGlobal()
  const servers = useServers()
  const source = createNavigationSource()

  const [announcement, setAnnouncement] = createSignal("")

  // Index rows already are Inbox entries; subagents and older pins are built from the loaded session.
  const entryOf = (key: NavigationKey): InboxEntry | undefined => {
    const indexed = source.inbox.byKey().get(key)

    if (indexed) return indexed

    const item = source.sessions().find((session) => session.key === key)

    const ctx = item && global.serverCtx(item.server)

    const session = item && ctx?.data.session.get(item.id)

    const conn = item && servers.visible.find((value) => ServerConnection.key(value) === item.server)

    if (!item || !ctx || !session || !conn) return

    return { key, conn, server: item.server, ctx, session, status: "ready", since: undefined }
  }

  // The same text twice in a row is announced again.
  const announce = (text: string) => {
    setAnnouncement("")
    queueMicrotask(() => setAnnouncement(text))
  }

  createAutoArchive({ source, entryOf, announce })

  return { source, entryOf, announce, announcement }
}

export type NavigationWindow = ReturnType<typeof createNavigationWindow>

/** The window's one live region for New navigation announcements. */
export function NavigationAnnouncer(props: { navigation: NavigationWindow }) {
  return (
    <span class="sr-only" role="status" aria-atomic="true" data-slot="navigation-announcer">
      {props.navigation.announcement()}
    </span>
  )
}

/**
 * New navigation's Sessions mode: the source and view feed the list, and its actions go to the
 * existing paths (tabs, pins, the shared manual groups, the Inbox's rename and delete). Collapsed sections and Show
 * more are kept per window. Runs under the Pins provider.
 */
export function NavigationSessions(props: {
  navigation: NavigationWindow
  groups: NavigationGroupsStore
  onNewSession?: () => void
  /** The shell's own sidebar buttons, shown after New session. */
  actions?: JSX.Element
  settingsAction?: JSX.Element
}) {
  const settings = useSettings()
  const language = useLanguage()
  const tabs = useTabs()
  const pins = usePins()
  const global = useGlobal()
  const servers = useServers()
  const settingsSurface = useSettingsSurface()
  const projectActions = createProjectSessionActions()
  const plugins = usePluginHost()
  const layout = useLayout()
  const split = useSessionSplit()
  const platform = usePlatform()
  const mac = platform.platform === "desktop" && platform.os === "macos"
  const source = props.navigation.source
  const navigate = useNavigate()
  const entryOf = props.navigation.entryOf
  const [requestsOnly, setRequestsOnly] = createSignal(false)
  const [filter, setFilter] = createSignal<string>()
  const query = () => filter()?.trim().toLocaleLowerCase()
  const [expandedSubagents, setExpandedSubagents] = createSignal<ReadonlySet<NavigationKey>>(new Set())

  const projectOf = (server: ServerConnection.Key, projectID: string) =>
    global
      .serverCtx(server)
      ?.projects.list()
      .find((project) => project.id === projectID)

  const [state, setState] = persisted(Persist.window("navigation.sessions"), SessionsViewSchema, {
    collapsed: {},
    expanded: {},
  })

  createEffect(
    on(
      () => settings.navigation.get().show,
      () => setState("expanded", reconcile({})),
      { defer: true },
    ),
  )

  const projectPins = global.projectOrder.pins
  const projectOrder = global.projectOrder.positions

  const expand = (project: string, id?: string) => {
    setFilter(undefined)
    setRequestsOnly(false)
    setState("collapsed", `project:${project}`, false)

    setState("collapsed", id ? `folder:${id}` : `chats:project:${project}`, false)
  }

  const folders = createChatFolders(source, expand)

  createEffect(() => {
    const target = revealTarget()

    if (!target) return
    const key = navigationKey(target.server, target.id)
    const session = source.sessions().find((item) => item.key === key)

    if (!session && source.inbox.loading()) return
    revealSession(undefined)

    if (!session?.projectID) return
    const project = navigationKey(target.server, session.projectID)
    expand(project, global.folders.find(target.server, target.id)?.id)
  })

  const slot = (
    session: NavSession,
    surface: BuiltinSlotMap["navigation.session"]["surface"],
  ): BuiltinSlotMap["navigation.session"] => ({
    serverID: session.server,
    sessionID: session.id,
    get location() {
      return source.inbox.byKey().get(session.key)?.session.location ?? { directory: session.directory }
    },
    get query() {
      return query()
    },
    tab: tabKey({ type: "session", server: session.server, sessionId: session.id }),
    surface,
    open: () => open(session.key),
  })

  const titles = (session: NavSession) =>
    settings.navigation.get().sideChats
      ? (plugins.list(BuiltinSideQuestion)[0]?.titles(slot(session, "children")) ?? [])
      : []

  const [folded, setFolded] = createSignal<Record<string, boolean>>({})

  const groupBy = () => (query() ? "project" : settings.navigation.get().groupBy)

  const group = (value: "project" | "none") => {
    setFilter(undefined)
    settings.navigation.set({ groupBy: value })
  }

  const view = createMemo(() => {
    const text = query()
    const navigation = settings.navigation.get()
    const all = folders.list()

    const matching = new Set(
      text ? all.filter((folder) => folder.name.toLocaleLowerCase().includes(text)).map((folder) => folder.id) : [],
    )

    const sessions = !text
      ? source.sessions()
      : source.sessions().filter((session) => {
          const folder = global.folders.find(session.server, session.id)

          return (
            (folder && matching.has(folder.id)) ||
            session.title.toLocaleLowerCase().includes(text) ||
            titles(session).some((title) => title.toLocaleLowerCase().includes(text))
          )
        })

    const visible = new Set(text ? sessions.map((session) => global.folders.find(session.server, session.id)?.id) : [])

    return navigationView(
      {
        sessions,
        folders: text ? all.filter((folder) => matching.has(folder.id) || visible.has(folder.id)) : all,
        drafts: text ? [] : source.drafts(),
        pins: source.pins(),
        groups: text ? { groups: [], membership: {}, order: [] } : props.groups.state(),
        selected: source.selected(),
        open: source.open(),
        now: source.now(),
        servers: source.servers(),
        projects: source.projects(),
        projectPins: text ? undefined : projectPins(),
        projectOrder: projectOrder(),
        view: { collapsed: text ? folded() : state.collapsed, expanded: state.expanded },
        hiddenUntilReply: source.hiddenUntilReply(),
        requestsOnly: requestsOnly(),
        expandedSubagents: expandedSubagents(),
      },
      text ? { ...navigation, groupBy: "project", show: "all" } : navigation,
    )
  })

  const reorderProject = (id: string, target: string, after: boolean) => {
    if (id === target) return

    const projects = view().sections.filter(
      (item) => item.heading?.type === "project" && item.heading.projectID && !item.heading.continuation,
    )

    global.projectOrder.move(projects.map((item) => item.id), id, target, after)
  }

  // Git info is not stored on the session, so load it for every rendered row while the row layout shows a branch.
  createEffect(() => {
    const layout = shownLayout(settings.navigation.get())

    if (!layout || !layoutLines(layout).some((line) => line.includes("branch"))) return

    source.inbox.loadBranches(
      view().sections.flatMap((section) =>
        section.rows.flatMap((row) => {
          const entry = row.kind === "session" ? entryOf(row.session.key) : undefined

          return entry ? [entry] : []
        }),
      ),
    )
  })

  const refOf = (key: NavigationKey) => {
    const item = source.sessions().find((session) => session.key === key)

    return item && { server: item.server, sessionId: item.id }
  }

  const beside = (key: RowKey) => {
    const entry = entryOf(key)
    const ref = refOf(key)

    if (!ref || !split?.ready() || !split.active()) return

    if (entry && !entry.ctx.data.session.get(entry.session.id)) entry.ctx.data.session.remember(entry.session)
    split.add({ type: "session", ...ref })
  }

  const open = (key: RowKey, event?: MouseEvent) => {
    const draft = tabs.visible.find((tab) => tab.type === "draft" && draftKey(tab.draftID) === key)

    if (draft) return tabs.select(draft)

    if (
      mac &&
      event?.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      split?.ready() &&
      split.active()
    ) {
      event.preventDefault()

      return beside(key)
    }

    const entry = entryOf(key)

    if (!entry) return

    if (query() && entry.session.projectID) {
      expand(
        navigationKey(entry.server, entry.session.projectID),
        global.folders.find(entry.server, entry.session.id)?.id,
      )
    }

    source.inbox.open(entry)
  }

  const archive = createNavigationArchive({
    source,
    entryOf,
    view,
    select: (key) => open(key),
    announce: props.navigation.announce,
  })

  const titleOf = (key: NavigationKey) => source.sessions().find((session) => session.key === key)?.title ?? ""

  const pin = (key: NavigationKey, pinned: boolean) => {
    const ref = refOf(key)

    if (!ref) return

    if (pinned) pins.pin(ref)

    if (!pinned) pins.unpin(ref)
    props.navigation.announce(
      language.t(pinned ? "navigation.announce.pinned" : "navigation.announce.unpinned", { title: titleOf(key) }),
    )
  }

  const markRead = (key: NavigationKey, read: boolean) => {
    const entry = entryOf(key)

    if (!entry) return

    if (read) source.inbox.markViewed(entry)

    if (!read) entry.ctx.notification.session.markUnread(entry.session.id)
    props.navigation.announce(
      language.t(read ? "navigation.announce.markedRead" : "navigation.announce.markedUnread", {
        title: titleOf(key),
      }),
    )
  }

  const newGroup = (key: NavigationKey) => {
    const existing = props.groups.groups()

    const number = nextManualGroupNumber(existing, (value) =>
      language.t("navigation.tabGroup.unnamed", { number: value }),
    )

    props.groups.create(
      {
        id: uuid(),
        name: language.t("navigation.tabGroup.unnamed", { number }),
        color: nextManualGroupColor(existing),
      },
      [key],
    )
  }

  const rowPlugin = (row: SessionRow, surface: BuiltinSlotMap["navigation.session"]["surface"]) => (
    <PluginSlot at="navigation.session" input={slot(row.session, surface)} />
  )

  return (
    <NavigationList
      view={view()}
      filtering={!!query()}
      folderMenu={folders.menu}
      onNewFolder={(server, projectID) => folders.newFolder(navigationKey(server, projectID))}
      onNewFolderSession={folders.create}
      folderDrag={groupBy() === "project" ? folders.drag : undefined}
      folderDrop={folders.drop}
      folderReorder={folders.reorder}
      projectReorder={query() || requestsOnly() ? undefined : reorderProject}
      settings={settings.navigation.get()}
      now={source.now()}
      servers={source.servers()}
      groups={props.groups.groups()}
      loading={source.inbox.loading()}
      requestsOnly={requestsOnly()}
      actions={props.actions}
      settingsAction={props.settingsAction}
      options={props.settingsAction && <NavigationViewMenu />}
      search={
        <div class="flex flex-col gap-1">
          <div role="group" aria-label={language.t("sidebar.view.grouping")} class="flex gap-1">
            <Button
              size="small"
              class="min-w-0 flex-1 focus-visible:-outline-offset-2"
              variant={groupBy() === "project" ? "neutral" : "ghost-muted"}
              aria-pressed={groupBy() === "project"}
              onClick={() => group("project")}
            >
              <span class="truncate">{language.t("home.projects")}</span>
            </Button>
            <Button
              size="small"
              class="min-w-0 flex-1 focus-visible:-outline-offset-2"
              variant={groupBy() === "none" ? "neutral" : "ghost-muted"}
              aria-pressed={groupBy() === "none"}
              onClick={() => group("none")}
            >
              <span class="truncate">{language.t("sidebar.inbox.section.recent")}</span>
            </Button>
          </div>
          <div class="flex items-center gap-1">
            <Show
              when={filter() === undefined}
              fallback={
                <input
                  type="search"
                  class="h-7 min-w-0 flex-1 rounded-md bg-v2-overlay-simple-overlay-hover px-2 text-13-regular"
                  aria-label={language.t("folders.search")}
                  placeholder={language.t("folders.search")}
                  ref={(el) => queueMicrotask(() => el.focus())}
                  value={filter() ?? ""}
                  onInput={(event) => {
                    setFolded({})
                    setFilter(event.currentTarget.value)
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== "Escape") return
                    event.preventDefault()
                    event.stopPropagation()
                    setFilter(undefined)
                  }}
                />
              }
            >
              <Button
                size="small"
                class="me-auto min-w-0"
                variant={requestsOnly() ? "neutral" : "ghost-muted"}
                aria-pressed={requestsOnly()}
                onClick={() => setRequestsOnly((value) => !value)}
              >
                <span class="truncate">{language.t("navigation.requests.filter")}</span>
              </Button>
            </Show>
            <Tooltip value={language.t(filter() === undefined ? "folders.search" : "common.close")}>
              <IconButton
                variant="ghost-muted"
                size="small"
                aria-label={language.t(filter() === undefined ? "folders.search" : "common.close")}
                icon={<Icon name={filter() === undefined ? "magnifying-glass" : "close"} />}
                onClick={() => {
                  setRequestsOnly(false)
                  setFilter((value) => (value === undefined ? "" : undefined))
                }}
              />
            </Tooltip>
            <Show when={!props.settingsAction}>
              <NavigationViewMenu />
            </Show>
          </div>
        </div>
      }
      onOpen={open}
      onToggleSubagents={(key) =>
        setExpandedSubagents((current) =>
          current.has(key) ? new Set([...current].filter((item) => item !== key)) : new Set([...current, key]),
        )
      }
      onToggleSection={(id) => {
        const section = view().sections.find((item) => item.id === id)

        if (!section) return

        if (query()) return void setFolded((value) => ({ ...value, [id]: !section.collapsed }))

        batch(() => {
          setState("collapsed", id, !section.collapsed)

          if (!section.collapsed && section.heading?.type === "project" && state.expanded[id]) {
            setState(
              "expanded",
              produce((expanded) => delete expanded[id]),
            )
          }
        })
      }}
      onShowMore={(id) => {
        const section = view().sections.find((item) => item.id === id)

        if (!section) return
        const key = section.heading?.type === "project" ? (section.heading.continuation ?? id) : id

        setState("expanded", key, (state.expanded[key] ?? 0) + moreStep(settings.navigation.get().show))
      }}
      onNewSession={props.onNewSession}
      onPin={pin}
      rowActions={(row) => (
        <NavigationRowActionButtons
          row={row}
          // Pinned rows show no pin icon, so they always offer Unpin.
          actions={(row.pinned
            ? toggleRowAction(settings.navigation.get().rowActions, "pin", true)
            : settings.navigation.get().rowActions
          ).filter((action) => action !== "archive" || canArchive(row))}
          onArchive={(key, archived) => void (archived ? archive.archiveSession(key) : archive.restoreSession(key))}
          onPin={pin}
          onMarkRead={markRead}
          onHide={archive.hideSession}
        />
      )}
      rowIndicator={(row) => {
        const count = createMemo(() => titles(row.session).length)

        return (
          <>
            <Show when={count() > 0}>
              <Tooltip value={language.t("navigation.setting.sideChats.title")}>
                <span
                  class="flex h-6 items-center gap-0.5 px-1 text-12-regular text-v2-text-text-muted"
                  role="img"
                  data-side-count
                  aria-label={language.t("navigation.sideCount", { total: count() })}
                >
                  <Icon name="comment" size="small" />
                  {count()}
                </span>
              </Tooltip>
            </Show>
            {rowPlugin(row, "action")}
          </>
        )
      }}
      rowMenu={(row, item) => {
        if (item === "plugin")
          return (
            <>
              <Show when={groupBy() === "project"}>{folders.moveMenu(row)}</Show>
              {rowPlugin(row, "menu")}
            </>
          )

        if (item === "beside")
          return (
            <Show when={split?.ready() && split.active() && !row.selected}>
              <Menu.Item onSelect={() => beside(row.key)}>
                {language.t("session.split.openBeside")}
                <Show when={mac}>
                  <span dir="ltr" class="ms-auto ps-3 text-12-regular text-v2-text-text-muted">
                    {language.t("session.split.optionClick")}
                  </span>
                </Show>
              </Menu.Item>
            </Show>
          )

        if (item === "sideQuestion")
          return (
            <Show when={plugins.list(BuiltinSideQuestion)[0]}>
              <Menu.Item
                onSelect={() => {
                  layout.session.sideQuestion.request({
                    type: "session",
                    server: row.session.server,
                    sessionId: row.session.id,
                  })
                  open(row.key)
                }}
              >
                {language.t("session.startSideChat")}
              </Menu.Item>
            </Show>
          )

        if (item === "archive")
          return (
            <Show when={canArchive(row)}>
              <Menu.Item
                onSelect={() => void (away(row) ? archive.restoreSession(row.key) : archive.archiveSession(row.key))}
              >
                {language.t(away(row) ? "navigation.rowAction.undo.archive" : "navigation.rowAction.archive")}
              </Menu.Item>
            </Show>
          )

        return (
          <Show when={!away(row) && !row.surfaced}>
            <Menu.Item onSelect={() => archive.hideSession(row.key)}>
              {language.t("navigation.rowAction.hideUntilReply")}
            </Menu.Item>
          </Show>
        )
      }}
      rowChildren={(row) => <Show when={settings.navigation.get().sideChats}>{rowPlugin(row, "children")}</Show>}
      onRenameGroup={(id, name) => props.groups.rename(id, name)}
      onRecolorGroup={(id, color) => props.groups.recolor(id, color)}
      onUngroup={(id) => props.groups.ungroup(id)}
      onNewProjectSession={(server, projectID) => {
        const project = projectOf(server, projectID)
        const connection = servers.visible.find((item) => ServerConnection.key(item) === server)

        if (!project || !connection) return
        expand(navigationKey(server, projectID))
        projectActions.openProjectNewSession(connection, project.worktree)
      }}
      onPinProject={(server, projectID, pinned) => {
        const key = navigationKey(server, projectID)

        global.projectOrder.pin(key, pinned)
      }}
      onProjectArchive={(server, projectID) =>
        navigate(`/?library=archive&project=${encodeURIComponent(navigationKey(server, projectID))}`)
      }
      onEditProject={(server, projectID) => {
        const project = projectOf(server, projectID)

        if (project) settingsSurface.openProject({ server, project: project.worktree })
      }}
      onCloseProject={(server, projectID) => {
        const project = projectOf(server, projectID)

        if (project) projectActions.closeProject(server, project)
      }}
      onAssignGroup={(key, group) => props.groups.assign(key, group)}
      onNewGroup={newGroup}
      onRename={(key, title) => {
        const entry = entryOf(key)

        if (entry) void source.inbox.rename(entry, title)
      }}
      onDelete={(key) => {
        const entry = entryOf(key)

        if (entry) void source.inbox.remove(entry)
      }}
      onCloseDraft={(key) => {
        const index = tabs.store.findIndex((tab) => tab.type === "draft" && draftKey(tab.draftID) === key)

        if (index !== -1) tabs.closeTab(index)
      }}
    />
  )
}

// Archived, or hidden in the Archived section: its archive action restores.
function away(row: SessionRow) {
  return row.session.archived || row.archived
}

// Only roots archive; a hidden subagent in Archived still restores.
function canArchive(row: SessionRow) {
  return row.session.parentID === undefined || (row.archived && !row.session.archived)
}

/** Drops deleted sessions from the manual groups: on `session.deleted`, and for sessions a server reports missing. */
export function createNavigationGroupsPrune(groups: NavigationGroupsStore) {
  const global = useGlobal()
  const servers = useServers()
  const settings = useSettings()

  createEffect(() => {
    if (!settings.general.newNavigation()) return

    servers.visible.forEach((conn) => {
      const server = ServerConnection.key(conn)

      const data = global.serverCtx(server)?.data

      if (!data) return
      onCleanup(
        data.on("session.deleted", (event) => {
          const deleted = navigationKey(server, event.data.sessionID)

          groups.prune((key) => key !== deleted)
        }),
      )
    })
  })

  createEffect(() => {
    if (!settings.general.newNavigation() || !groups.ready()) return

    groups.prune((key) => {
      const parts = key.split("\0")

      return !global.serverCtx(ServerConnection.Key.make(parts[0] ?? ""))?.data.session.missing(parts[1] ?? "")
    })
  })
}
