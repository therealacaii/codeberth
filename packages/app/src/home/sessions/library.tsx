import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { ActivityRing } from "@opencode/ui/activity-ring"
import { displayName } from "@opencode/ui/project-avatar"
import { useLocation } from "@solidjs/router"
import { useMutation, useQueries } from "@tanstack/solid-query"
import { createEffect, createMemo, For, onCleanup, Show } from "solid-js"
import { createStore } from "solid-js/store"
import { useLanguage } from "@/runtime/i18n/language"
import { ServerConnection, useServers } from "@/runtime/server/registry"
import { useGlobal } from "@/runtime/server/runtime"
import { sessionLabel } from "@/session/title"
import { useSettingsSurface } from "@/settings/surface"
import { useSettings } from "@/settings/model"
import { DeleteSessionDialog } from "@/shell/titlebar/recent-sessions"
import { navigationKey } from "@/shell/navigation/model"
import { revealMatch, revealSession } from "@/shell/navigation/reveal"
import { createSessionInbox, type InboxEntry } from "@/shell/titlebar/inbox-model"

const sections = {
  active: "library.active",
  archive: "navigation.setting.archived.title",
  hidden: "library.hidden",
} as const

type Section = keyof typeof sections

const actions = {
  active: "common.archive",
  archive: "sidebar.inbox.unarchive",
  hidden: "sidebar.recent.unhide",
} as const

export default function SessionLibrary() {
  const language = useLanguage()
  const global = useGlobal()
  const servers = useServers()
  const location = useLocation()
  const surface = useSettingsSurface()
  const settings = useSettings()
  const dialog = useDialog()

  const inbox = createSessionInbox({ archived: true, allSessions: true, library: true })
  const section = (): Section => (location.query.library === "archive" ? "archive" : "active")

  const [filter, setFilter] = createStore({
    section: section(),
    project: "",
    folder: "",
    sort: "updated",
    text: "",
    query: "",
    selected: Array<string>(),
    limit: 100,
  })

  createEffect(() => {
    setFilter({
      section: section(),
      project: String(location.query.project ?? ""),
      folder: "",
      selected: [],
      limit: 100,
    })
  })

  createEffect(() => {
    const text = filter.text.trim()
    const timer = setTimeout(() => setFilter("query", text), 180)
    onCleanup(() => clearTimeout(timer))
  })

  const searches = useQueries(() => ({
    queries: servers.visible.flatMap((conn) => {
      const server = ServerConnection.key(conn)
      const ctx = global.serverCtx(server)
      const query = filter.query
      const archivedOnly = filter.section === "archive"
      const scope = global.folders.searchScope(server, filter.project, filter.folder)

      if (!ctx || !scope || !query || query.length > 512) return []

      return [
        {
          queryKey: ["library-messages", conn, query, archivedOnly, scope] as const,
          queryFn: async ({ signal }: { signal: AbortSignal }) => {
            const matches = await ctx.sdk.api.experimental.session.searchMessages(
              { query, archivedOnly, ...scope },
              { signal },
            )

            return matches.map((match) => ({ ...match, query, key: navigationKey(server, match.sessionID) }))
          },
          retry: false,
        },
      ]
    }),
  }))

  const matches = createMemo(
    () =>
      new Map(
        searches.flatMap((result) =>
          (result.data ?? [])
            .filter((match) => match.query === filter.text.trim())
            .map((match) => [match.key, match] as const),
        ),
      ),
  )

  const projects = createMemo(() =>
    servers.visible.flatMap((conn) => {
      const server = ServerConnection.key(conn)

      return (
        global
          .serverCtx(server)
          ?.projects.list()
          .map((project) => ({
            name: displayName(project),
            key: navigationKey(server, project.id),
          })) ?? []
      )
    }),
  )

  const folder = (entry: InboxEntry) => global.folders.find(entry.server, entry.session.id)

  const grouped = createMemo(() => {
    const text = filter.text.trim().toLocaleLowerCase()

    return Map.groupBy(
      inbox.entries().filter((entry) => {
        if (filter.project && navigationKey(entry.server, entry.session.projectID) !== filter.project) return false

        if (filter.folder && folder(entry)?.id !== filter.folder) return false

        return !text || sessionLabel(entry.session).toLocaleLowerCase().includes(text) || matches().has(entry.key)
      }),
      (entry): Section => {
        if (entry.session.time.archived !== undefined) return "archive"
        const prefs = global.sessionPreferences

        return prefs.hidden(entry.server, entry.session.id) ||
          prefs.hiddenAt(entry.server, entry.session.id) !== undefined
          ? "hidden"
          : "active"
      },
    )
  })

  const rows = createMemo(() => {
    const entries = grouped().get(filter.section) ?? []

    if (filter.sort === "name")
      return entries.toSorted((a, b) => sessionLabel(a.session).localeCompare(sessionLabel(b.session)))

    if (filter.sort === "created") return entries.toSorted((a, b) => b.session.time.created - a.session.time.created)

    return entries.toSorted((a, b) => b.session.time.updated - a.session.time.updated)
  })

  const selected = createMemo(() => new Set(filter.selected))
  const targets = createMemo(() => rows().filter((entry) => selected().has(entry.key)))

  const change = useMutation(() => ({
    mutationFn: async (input: { section: Section; entries: InboxEntry[] }) => {
      for (const entry of input.entries) {
        if (input.section === "active" && !(await inbox.archive(entry, input.entries.length > 1 ? "silent" : "manual")))
          continue

        if (input.section === "archive" && !(await inbox.unarchive(entry))) continue

        if (input.section === "hidden") {
          global.sessionPreferences.showAgain(entry.server, entry.session.id)
          global.sessionPreferences.update("hidden", entry.server, entry.session.id, false)
        }

        setFilter("selected", (keys) => keys.filter((key) => key !== entry.key))
      }
    },
  }))

  const open = (entry: InboxEntry) => {
    const target = { server: entry.server, id: entry.session.id }
    const match = matches().get(entry.key)
    inbox.open(entry)
    revealSession(target)

    if (match) revealMatch({ ...target, messageID: match.messageID, query: match.query })
  }

  return (
    <main class="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col gap-4 px-6 py-5">
      <h1 class="text-20-medium">{language.t("navigation.allSessions")}</h1>
      <div class="flex flex-wrap items-center gap-2">
        <For each={["active", "archive", "hidden"] as const}>
          {(key) => (
            <Button
              size="small"
              variant={filter.section === key ? "neutral" : "ghost-muted"}
              aria-pressed={filter.section === key}
              onClick={() => setFilter({ section: key, selected: [], limit: 100 })}
            >
              {language.t(sections[key])}{" "}
              <span class="tabular-nums text-v2-text-text-muted">{grouped().get(key)?.length ?? 0}</span>
            </Button>
          )}
        </For>
        <Show when={filter.section === "archive" && settings.general.newNavigation()}>
          <Button
            size="small"
            variant="ghost-muted"
            class="ms-auto"
            icon="settings-gear"
            onClick={() =>
              surface.search.reveal({ type: "root", tab: "general", target: "settings-navigation-auto-archive" })
            }
          >
            {language.t("library.autoArchive")}
          </Button>
        </Show>
      </div>
      <input
        type="search"
        class="h-9 shrink-0 rounded-lg border border-v2-border-border-base px-3 text-14-regular"
        placeholder={language.t("home.sessions.search.placeholder")}
        aria-label={language.t("command.session.search")}
        value={filter.text}
        onInput={(event) => setFilter({ text: event.currentTarget.value, selected: [], limit: 100 })}
      />
      <div class="flex flex-wrap items-center gap-3 text-12-regular text-v2-text-text-muted">
        <select
          class="max-w-48 truncate"
          aria-label={language.t("sidebar.view.filter.project")}
          value={filter.project}
          onChange={(event) => setFilter({ project: event.currentTarget.value, folder: "", selected: [] })}
        >
          <option value="">{language.t("home.projects.all")}</option>
          <For each={projects()}>{(project) => <option value={project.key}>{project.name}</option>}</For>
        </select>
        <Show when={filter.project}>
          <select
            class="max-w-48 truncate"
            aria-label={language.t("folders.search")}
            value={filter.folder}
            onChange={(event) => setFilter({ folder: event.currentTarget.value, selected: [] })}
          >
            <option value="">{language.t("folders.search")}</option>
            <For each={global.folders.store.folders.filter((item) => item.project === filter.project)}>
              {(item) => <option value={item.id}>{item.name}</option>}
            </For>
          </select>
        </Show>
        <select
          class="ms-auto"
          aria-label={language.t("sidebar.recent.view.sortBy")}
          value={filter.sort}
          onChange={(event) => setFilter("sort", event.currentTarget.value)}
        >
          <For each={["updated", "created", "name"] as const}>
            {(key) => <option value={key}>{language.t(`sidebar.recent.view.sortBy.${key}`)}</option>}
          </For>
        </select>
      </div>
      <Show when={targets().length}>
        <div class="flex flex-wrap items-center gap-2 text-13-regular">
          <span class="me-auto">{language.t("chatImport.selected", { count: targets().length })}</span>
          <Show when={filter.section === "archive" && targets().length === 1 && targets()[0]}>
            {(entry) => (
              <Button
                size="small"
                variant="ghost-muted"
                disabled={change.isPending}
                onClick={() => {
                  const target = entry()
                  void dialog.show(() => (
                    <DeleteSessionDialog
                      title={sessionLabel(target.session)}
                      onConfirm={() => void inbox.remove(target)}
                    />
                  ))
                }}
              >
                {language.t("common.delete")}…
              </Button>
            )}
          </Show>
          <Button
            size="small"
            disabled={change.isPending}
            onClick={() => change.mutate({ section: filter.section, entries: targets() })}
          >
            {language.t(actions[filter.section])}
          </Button>
        </div>
      </Show>
      <div class="min-h-0 flex-1 overflow-y-auto" data-scrollable>
        <For
          each={rows().slice(0, filter.limit)}
          fallback={
            <p role="status" class="p-6 text-center text-13-regular text-v2-text-text-muted">
              {language.t(
                inbox.loading() || searches.some((query) => query.isPending)
                  ? "common.loading"
                  : "session.search.noResults",
              )}
            </p>
          }
        >
          {(entry) => (
            <div class="flex items-center rounded-lg pe-3 hover:bg-v2-background-bg-layer-02">
              <label class="flex min-h-11 w-11 shrink-0 cursor-pointer items-center justify-center self-stretch rounded-lg hover:bg-v2-overlay-simple-overlay-hover">
                <input
                  type="checkbox"
                  class="size-4 cursor-pointer"
                  aria-label={sessionLabel(entry.session)}
                  checked={selected().has(entry.key)}
                  disabled={change.isPending}
                  onChange={(event) =>
                    setFilter(
                      "selected",
                      event.currentTarget.checked
                        ? [...filter.selected, entry.key]
                        : filter.selected.filter((key) => key !== entry.key),
                    )
                  }
                />
              </label>
              <button
                type="button"
                class="flex min-w-0 flex-1 items-center gap-3 py-2 text-start"
                onClick={() => open(entry)}
              >
                <span class="flex min-w-0 flex-1 flex-col">
                  <span class="truncate text-13-medium">{sessionLabel(entry.session)}</span>
                  <span class="truncate text-12-regular text-v2-text-text-muted">
                    {matches().get(entry.key)?.snippet ??
                      folder(entry)?.name ??
                      displayName(
                        entry.ctx.projects.forSession(entry.session) ?? { worktree: entry.session.location.directory },
                      )}
                  </span>
                </span>
                <Show when={entry.status === "working"}>
                  <ActivityRing />
                </Show>
                <time class="shrink-0 text-12-regular text-v2-text-text-muted">
                  {new Date(entry.session.time.updated).toLocaleDateString()}
                </time>
              </button>
            </div>
          )}
        </For>
        <Show when={rows().length > filter.limit}>
          <Button variant="ghost-muted" onClick={() => setFilter("limit", filter.limit + 100)}>
            {language.t("navigation.section.showMore")}
          </Button>
        </Show>
      </div>
    </main>
  )
}
