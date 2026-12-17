import type { SessionInfo } from "@opencode/client/promise"
import { Button } from "@opencode/ui/button"
import { StatusMark } from "@/shell/navigation/status-mark"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogBody, DialogFooter, DialogTitle } from "@opencode/ui/dialog"
import { Icon } from "@opencode/ui/icon"
import { Menu } from "@opencode/ui/menu"
import { displayName } from "@opencode/ui/project-avatar"
import { SearchHighlight, SearchList } from "@opencode/ui/search-list"
import { useQuery } from "@tanstack/solid-query"
import { createEffect, createMemo, on, onCleanup, Show } from "solid-js"
import { createStore } from "solid-js/store"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { useSessionSplit } from "@/shell/routes/session-split"
import { canUseServer } from "@/runtime/server/health-machine"
import { ServerConnection, useServers } from "@/runtime/server/registry"
import { useGlobal, useServerCtx } from "@/runtime/server/runtime"
import { sessionLabel } from "@/session/title"
import { compareSessionTime } from "@/shell/layout/helpers"
import { SessionTabAvatarView } from "@/shell/layout/session-tab-avatar"
import { useSessionTabAvatarState } from "@/shell/layout/project-avatar-state"
import type { LocalProject } from "@/shell/state/layout"
import { createProjectSessionActions } from "@/shell/tabs/project-sessions"
import { pathKey } from "@/workspaces/path-key"
import { formatKeybindParts, matchKeybind, parseKeybind, useCommand } from "@/shell/commands/command"
import { Keybind } from "@opencode/ui/keybind"
import { HOME_SESSION_LIMIT, mergeHomeSessionIndex } from "../sessions/index"
import { projectSessionDirectories, projectSessionsQuery } from "../sessions/queries"
import type { ProjectBrowserTarget } from "./browse"
import { projectShortcuts } from "./shortcuts"
import "@/shell/commands/dialog.css"
import "@/shell/palette-menu.css"

function useProjectShortcuts() {
  const platform = usePlatform()
  const mac = platform.platform === "desktop" && platform.os === "macos"
  const command = useCommand()
  const language = useLanguage()
  const create = parseKeybind(projectShortcuts.create)
  const beside = parseKeybind(projectShortcuts.beside)

  return {
    mac,
    create: (event: KeyboardEvent) => (mac ? matchKeybind(create, event) : command.matches("session.new", event)),
    beside: (event: KeyboardEvent) => mac && matchKeybind(beside, event),
    createKeys: () => (mac ? formatKeybindParts(projectShortcuts.create, language.t) : command.keybindParts("session.new")),
  }
}

export default function ProjectBrowserView(props: { initial?: ProjectBrowserTarget }) {
  const language = useLanguage()
  const shortcuts = useProjectShortcuts()
  const dialog = useDialog()
  const actions = createProjectSessionActions()

  const servers = useServers()

  const global = useGlobal()

  const [state, setState] = createStore({ selected: props.initial, query: "" })

  const projects = createMemo(() => {
    const match = state.query.trim().toLowerCase()

    return servers.visible.flatMap((conn) => {
      const server = ServerConnection.key(conn)

      const label = servers.label(conn)

      return (global.serverCtx(server)?.projects.used() ?? [])
        .filter((project) =>
          [label, displayName(project), project.worktree].some((value) => value.toLowerCase().includes(match)),
        )
        .map((project) => ({ server, label, project, directory: project.worktree }))
    })
  })

  let body: HTMLDivElement | undefined

  createEffect(
    on(
      () => state.selected,
      () => body?.querySelector("input")?.focus({ preventScroll: true }),
      { defer: true },
    ),
  )

  return (
    <Dialog class="command-palette command-palette-compact" size="large" fit>
      <div class="sr-only">
        <DialogTitle>{language.t("project.browse.title")}</DialogTitle>
      </div>
      <DialogBody class="command-palette-body">
        <div ref={body} class="flex min-h-0 flex-1 flex-col">
          <Show
            when={state.selected}
            keyed
            fallback={
              <SearchList
                query={state.query}
                onQuery={(query) => setState("query", query)}
                placeholder={language.t("session.new.project.search")}
                items={projects()}
                key={(item) => `${item.server}\0${item.directory}`}
                section={(item) => item.server}
                header={(item) => (
                  <bdi class="truncate">
                    <SearchHighlight text={item.label} />
                  </bdi>
                )}
                empty={language.t("settings.projects.empty")}
                onKeyDown={(event, item) => {
                  if (event.isComposing || event.keyCode === 229 || !shortcuts.create(event)) return
                  event.preventDefault()

                  if (event.repeat || !item || dialog.closing) return
                  const conn = servers.visible.find((entry) => ServerConnection.key(entry) === item.server)

                  if (!conn) return
                  dialog.close()
                  actions.openProjectNewSession(conn, item.directory)
                }}
                onSelect={(item) => setState("selected", { server: item.server, directory: item.directory })}
              >
                {(item, row) => (
                  <button type="button" class="command-palette-row" data-size="compact" {...row}>
                    <SessionTabAvatarView project={item().project} directory={item().directory} unread={false} />
                    <ResultLabel title={displayName(item().project)} directory={item().directory} />
                    <Icon name="chevron-right" class="shrink-0 text-v2-icon-icon-muted rtl:rotate-180" />
                  </button>
                )}
              </SearchList>
            }
          >
            {(target) => <ProjectSessions target={target} back={() => setState("selected", undefined)} />}
          </Show>
        </div>
      </DialogBody>
    </Dialog>
  )
}

function ProjectSessions(props: { target: ProjectBrowserTarget; back: () => void }) {
  const shortcuts = useProjectShortcuts()
  const language = useLanguage()

  const dialog = useDialog()

  const global = useGlobal()

  const servers = useServers()

  const actions = createProjectSessionActions()
  const split = useSessionSplit()

  const canSplit = (session: SessionInfo) => {
    const active = split?.active()

    return (
      active &&
      split?.ready() &&
      !unavailable() &&
      (active.server !== props.target.server || active.sessionId !== session.id)
    )
  }

  function beside(session: SessionInfo) {
    const ctx = context()

    if (!ctx || dialog.closing || !canSplit(session)) return
    ctx.data.session.remember(ctx.data.session.get(session.id) ?? session)
    const existing = split?.panes().find((tab) => tab.server === props.target.server && tab.sessionId === session.id)

    if (existing) split?.select(existing)

    if (!existing) split?.add({ type: "session", server: props.target.server, sessionId: session.id })
    dialog.close()
  }

  const connection = createMemo(() =>
    servers.visible.find((conn) => ServerConnection.key(conn) === props.target.server),
  )

  const context = useServerCtx(connection)

  const project = createMemo<LocalProject>(
    () => context()?.projects.forDirectory(props.target.directory) ?? { worktree: props.target.directory },
  )

  const directories = createMemo(() => projectSessionDirectories(project()))

  const unavailable = () => !context() || !canUseServer(global.servers.health[props.target.server])

  // Listing worktrees updates the project object, so subscribe to its ID.
  const projectID = createMemo(() => project().id)

  createEffect(
    on([context, () => context()?.sdk.connection.status(), projectID], ([ctx, status, id]) => {
      if (ctx && id && status === "connected")
        void ctx.sync.worktrees.list(id).then(() => ctx.sync.worktrees.refresh(id))
    }),
  )

  const [filter, setFilter] = createStore({ text: "", search: "" })

  const text = createMemo(() => filter.text.trim())

  createEffect(
    on(text, (value) => {
      if (!value) return void setFilter("search", "")
      const timer = setTimeout(() => setFilter("search", value), 150)
      onCleanup(() => clearTimeout(timer))
    }),
  )

  const recent = useQuery(() => projectSessionsQuery(connection(), context(), directories()))

  const search = useQuery(() =>
    projectSessionsQuery(connection(), context(), filter.search ? directories() : undefined, filter.search),
  )

  const current = () => (text() ? search : recent)

  const pending = () => text() !== filter.search || current().isPending

  const failed = () => !pending() && (current().isError || current().data?.().partial)

  const sessions = createMemo(() => {
    const ctx = context()

    if (!ctx) return []
    const scope = new Set(directories().map(pathKey))

    const rows = recent.isPending ? [] : (recent.data?.().sessions ?? [])

    const matches = text() && !pending() ? (search.data?.().sessions ?? []) : []

    const results = ctx.data.session
      .apply(mergeHomeSessionIndex([...rows, ...matches], ctx.data.session.known()))
      .filter((session) => session.time.archived === undefined)

    const needle = text().toLowerCase()

    return results
      .filter(
        (session) =>
          scope.has(pathKey(session.location.directory)) &&
          (!needle ||
            [sessionLabel(session), session.id, session.location.directory].some((value) =>
              value.toLowerCase().includes(needle),
            )),
      )
      .sort(compareSessionTime)
      .slice(0, HOME_SESSION_LIMIT)
  })

  function open(session?: SessionInfo) {
    const conn = connection()

    if (dialog.closing || !conn || unavailable()) return
    const directory = project().worktree
    dialog.close()

    if (session) return actions.openProjectSession(conn, directory, session)
    actions.openProjectNewSession(conn, directory)
  }

  return (
    <>
      <SearchList
        query={filter.text}
        onQuery={(value) => setFilter("text", value)}
        placeholder={language.t("home.sessions.search.placeholder.scoped", { scope: displayName(project()) })}
        items={sessions()}
        key={(session) => session.id}
        empty={language.t(
          unavailable()
            ? "session.error.unreachable"
            : pending()
              ? "common.loading"
              : failed()
                ? "home.sessions.load.failed"
                : "palette.empty",
        )}
        footer={
          <Show when={!unavailable() && failed()}>
            <div class="flex items-center justify-between gap-2" role="status">
              <span>{language.t(current().isError ? "home.sessions.load.failed" : "project.browse.partial")}</span>
              <Button variant="ghost-muted" size="small" onClick={() => void current().refetch()}>
                {language.t("common.retry")}
              </Button>
            </div>
          </Show>
        }
        onSelect={open}
        onKeyDown={(event, session) => {
          if (event.isComposing || event.keyCode === 229) return

          if (shortcuts.beside(event)) {
            event.preventDefault()

            if (session && !event.repeat) beside(session)

            return
          }

          if (!shortcuts.create(event)) return
          event.preventDefault()

          if (!event.repeat) open()
        }}
      >
        {(session, row) => {
          const state = useSessionTabAvatarState(() => props.target.server, () => session().id, () => true, session)

          const button = () => (
            <button
              type="button"
              class="command-palette-row"
              data-size="compact"
              disabled={unavailable()}
              {...row}
              onClick={(event) => {
                if (shortcuts.mac && event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && canSplit(session()))
                  return beside(session())

                row.onClick()
              }}
            >
              <SessionTabAvatarView project={project()} directory={session().location.directory} unread={false} />
              <ResultLabel title={sessionLabel(session())} directory={session().location.directory} />
              <Show when={shortcuts.mac && row["aria-selected"] && canSplit(session())}>
                <span class="ms-auto shrink-0" title={language.t("session.split.openBeside")}>
                  <Keybind keys={formatKeybindParts(projectShortcuts.beside, language.t)} variant="neutral" />
                </span>
              </Show>
              <Show when={state.request() ?? (state.loading() && "working")}>
                {(status) => (
                  <span class="ms-auto flex shrink-0">
                    <StatusMark status={status()} />
                    <span class="sr-only">{language.t(`navigation.status.${status()}`)}</span>
                  </span>
                )}
              </Show>
            </button>
          )

          return (
            <Show when={canSplit(session())} fallback={button()}>
              <Menu.Context modal={false}>
                <Menu.Context.Trigger as="div" class="contents">
                  {button()}
                </Menu.Context.Trigger>
                <Menu.Context.Portal>
                  <Menu.Context.Content>
                    <Menu.Item onSelect={() => beside(session())}>
                      {language.t("session.split.openBeside")}
                      <Show when={shortcuts.mac}>
                        <span dir="ltr" class="ms-auto ps-3 text-12-regular text-v2-text-text-muted">
                          {language.t("session.split.optionClick")}
                        </span>
                      </Show>
                    </Menu.Item>
                  </Menu.Context.Content>
                </Menu.Context.Portal>
              </Menu.Context>
            </Show>
          )
        }}
      </SearchList>
      <DialogFooter>
        <Button size="small" variant="ghost-muted" onClick={props.back}>
          <Icon name="chevron-left" class="rtl:rotate-180" />
          {language.t("project.browse.back")}
        </Button>
        <Button size="small" variant="neutral" disabled={unavailable()} onClick={() => open()}>
          <Icon name="plus" />
          {language.t("project.browse.newSession")}
          <Keybind keys={shortcuts.createKeys()} variant="neutral" />
        </Button>
      </DialogFooter>
    </>
  )
}

function ResultLabel(props: { title: string; directory: string }) {
  return (
    <span class="command-palette-row-text">
      <bdi class="command-palette-title palette-menu-title">
        <SearchHighlight text={props.title} />
      </bdi>
      <bdi class="command-palette-description" dir="ltr">
        <SearchHighlight text={props.directory} />
      </bdi>
    </span>
  )
}
