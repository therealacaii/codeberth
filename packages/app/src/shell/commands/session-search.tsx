import { useDialog, useDialogLayer } from "@opencode/ui/context/dialog"
import { createMemo, For, startTransition } from "solid-js"
import { createStore } from "solid-js/store"
import { displayName } from "@opencode/ui/project-avatar"
import { useGlobal } from "@/runtime/server/runtime"
import { useLanguage } from "@/runtime/i18n/language"
import { useTabs } from "@/shell/tabs/tabs"
import { revealMatch, revealSession } from "@/shell/navigation/reveal"
import { ServerConnection, useServers } from "@/runtime/server/registry"
import { createAllServerSessionEntries, type CommandPaletteEntry } from "./palette"
import { CommandPaletteView } from "./dialog"

const RECENT_LIMIT = 10

export function DialogSessionSearch() {
  const dialog = useDialog()
  const layer = useDialogLayer()
  const global = useGlobal()
  const language = useLanguage()
  const tabs = useTabs()
  const [filter, setFilter] = createStore({ archive: false, scope: "" })

  const sessions = createMemo(() =>
    createAllServerSessionEntries({ recentLimit: RECENT_LIMIT, includeArchived: filter.archive }),
  )

  const servers = useServers()

  const projects = createMemo(() =>
    servers.visible.flatMap((conn) => {
      const server = ServerConnection.key(conn)

      return (
        global
          .serverCtx(server)
          ?.projects.list()
          .map((project) => ({
            name: displayName(project),
            key: `${server}\0${project.id}`,
          })) ?? []
      )
    }),
  )

  const accept = (item: CommandPaletteEntry) => {
    if (!filter.archive && item.archived) return false

    if (!filter.scope || !item.server || !item.sessionID) return true
    const folder = global.folders.find(item.server, item.sessionID)

    if (filter.scope.startsWith("folder:")) return `folder:${folder?.id}` === filter.scope
    const project = item.project ?? global.serverCtx(item.server)?.projects.forDirectory(item.directory ?? "")

    return `${item.server}\0${project?.id}` === filter.scope
  }

  const messages = createMemo(() =>
    servers.visible.map((conn) => {
      const server = ServerConnection.key(conn)
      const ctx = global.serverCtx(server)
      const folder = filter.scope.startsWith("folder:") ? filter.scope.slice(7) : ""
      const scope = global.folders.searchScope(server, filter.scope, folder)
      const includeArchived = filter.archive

      return async (query: string, signal: AbortSignal): Promise<CommandPaletteEntry[]> => {
        if (!ctx || !scope || !query || query.length > 512) return []

        const result = await ctx.sdk.api.experimental.session.searchMessages(
          { query, includeArchived, ...scope },
          { signal },
        )

        return result.map((item) => ({
          id: `message:${server}:${item.messageID}`,
          type: "session",
          server,
          sessionID: item.sessionID,
          directory: item.directory,
          title: item.snippet,
          description: item.title,
          archived: item.archived,
          category: language.t("command.session.jumpToMessage"),
          match: { messageID: item.messageID, query },
        }))
      }
    }),
  )

  const select = (item: CommandPaletteEntry | undefined) => {
    if (dialog.closing || !item?.sessionID || !item.server) return

    const { server, sessionID } = item
    const directory = item.project?.worktree ?? item.directory

    dialog.close(layer?.id)

    if (directory) global.serverCtx(server)?.projects.touch(directory)
    void startTransition(() => {
      tabs.select(tabs.addSessionTab({ server, sessionId: sessionID }))
      revealSession({ server, id: sessionID })

      if (item.match) revealMatch({ server, id: sessionID, ...item.match })
    })
  }

  // Each server is its own source, so a slow or failing server never holds back or hides another's sessions.
  return (
    <CommandPaletteView
      placeholder={language.t("home.sessions.search.placeholder")}
      items={sessions().items}
      sources={[...sessions().sources, ...messages()]}
      accept={accept}
      filters={
        <div class="flex flex-wrap items-center justify-between gap-2 px-2 py-1 text-12-regular text-v2-text-text-muted">
          <select
            class="max-w-56 truncate"
            aria-label={language.t("folders.search")}
            value={filter.scope}
            onChange={(event) => setFilter("scope", event.currentTarget.value)}
          >
            <option value="">{language.t("home.projects.all")}</option>
            <For each={projects()}>
              {(project) => (
                <optgroup label={project.name}>
                  <option value={project.key}>{project.name}</option>
                  <For each={global.folders.store.folders.filter((folder) => folder.project === project.key)}>
                    {(folder) => <option value={`folder:${folder.id}`}>{folder.name}</option>}
                  </For>
                </optgroup>
              )}
            </For>
          </select>
          <label class="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={filter.archive}
              onChange={(event) => setFilter("archive", event.currentTarget.checked)}
            />
            {language.t("library.includeArchived")}
          </label>
        </div>
      }
      highlight={() => {}}
      select={select}
      close={() => dialog.close(layer?.id)}
      bare
      unhide={(entry) => {
        const server = entry.server
        const id = entry.sessionID

        if (!server || !id || !global.sessionPreferences.hidden(server, id)) return

        return () => {
          global.sessionPreferences.update("hidden", server, id, false)
          dialog.close(layer?.id)
        }
      }}
    />
  )
}
