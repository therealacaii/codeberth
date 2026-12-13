import {
  createProjectSessionActions,
  type ServerCtx,
  ServerConnection,
  useCommand,
  useGlobal,
  useLanguage,
  useServers,
} from "@opencode/app/desktop"
import { isConflictError, type ExperimentalSessionImportInput, type SessionInfo } from "@opencode/client/promise"
import { Button } from "@opencode/ui/button"
import { Checkbox } from "@opencode/ui/checkbox"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { Loader } from "@opencode/ui/loader"
import { MenuScroll } from "@opencode/ui/menu-scroll"
import { Match, Option, Predicate, Schema } from "effect"
import { createEffect, createMemo, createSignal, For, onCleanup, Show, untrack } from "solid-js"
import { chatSource, type LocalChat } from "../shared/ipc-rpc/chat-import"
import type { ElectronAPI } from "./api-types"
import { readExternalExport } from "./chat-import-export"
import { ProjectContextImport } from "./project-context-import"

const labels = {
  claude: "Claude Code",
  codex: "Codex",
  kimi: "Kimi Code CLI",
  cursor: "Cursor",
  antigravity: "Antigravity",
  opencode: "OpenCode",
  gemini: "Gemini CLI",
}

type Source = keyof typeof labels | "other"

type Native = typeof Native.Type

const Native = Schema.Struct({
  info: Schema.Struct({
    id: Schema.String,
    projectID: Schema.String,
    title: Schema.optional(Schema.String),
    location: Schema.Struct({ directory: Schema.String }),
    time: Schema.Struct({ created: Schema.Finite, updated: Schema.Finite }),
    cost: Schema.Finite,
    tokens: Schema.Struct({
      input: Schema.Finite,
      output: Schema.Finite,
      reasoning: Schema.Finite,
      cache: Schema.Struct({ read: Schema.Finite, write: Schema.Finite }),
    }),
  }),
  messages: Schema.Array(Schema.Json),
})

const decodeNative = Schema.decodeUnknownOption(Schema.fromJsonString(Native))

type Chat =
  | LocalChat
  | (NonNullable<Awaited<ReturnType<typeof readExternalExport>>> & { store: "external" })
  | { store: "opencode"; native: Native; id: string; title: string; directory: string; updated: number }

type Result = { status: "added" | "existing"; session: SessionInfo } | { status: "failed" }

function source(chat: Chat): Source {
  if (chat.store === "external") return chat.kind

  if (chat.store === "opencode") return chat.store

  return chatSource(chat.store)
}

export function DesktopChatImport(props: { api: ElectronAPI; offer: boolean }) {
  const language = useLanguage()
  const dialog = useDialog()
  const command = useCommand()
  const servers = useServers()
  let offered = false
  let open = false
  const sidecar = () => servers.list.find((server) => server.type === "sidecar")

  function show(firstLaunch: boolean) {
    const server = sidecar()

    if (!server || open) return
    open = true
    void dialog.show(
      () => <ChatImport api={props.api} server={server} firstLaunch={firstLaunch} />,
      () => (open = false),
    )
  }

  command.register("desktop-chat-import", () =>
    sidecar()
      ? [
          {
            id: "desktop.chats.import",
            title: language.t("chatImport.title"),
            category: language.t("command.category.project"),
            keywords: language.t("chatImport.action"),
            onSelect: () => show(false),
          },
        ]
      : [],
  )

  createEffect(() => {
    if (!props.offer || !sidecar() || offered) return
    offered = true
    untrack(() => show(true))
  })

  return null
}

function ChatImport(props: { api: ElectronAPI; server: ServerConnection.Sidecar; firstLaunch: boolean }) {
  const language = useLanguage()
  const dialog = useDialog()
  const global = useGlobal()
  const sessions = createProjectSessionActions()
  const [discovered, setDiscovered] = createSignal<readonly LocalChat[]>([])
  const [native, setNative] = createSignal<Chat[]>([])
  const [selected, setSelected] = createSignal(new Set<string>())
  const [directory, setDirectory] = createSignal<string>()
  const [busy, setBusy] = createSignal(false)
  const [search, setSearch] = createSignal<"loading" | "ready" | "failed">("loading")
  const [badFiles, setBadFiles] = createSignal(0)
  const [results, setResults] = createSignal(new Map<string, Result>())
  const [picker, setPicker] = createSignal(false)
  let disposed = false
  onCleanup(() => (disposed = true))

  const groups = createMemo(() => {
    const chats: Chat[] = [...discovered(), ...native()]

    return (["claude", "codex", "kimi", "cursor", "antigravity", "opencode", "gemini", "other"] as const).flatMap(
      (id) => {
        const matches = chats.filter((chat) => source(chat) === id)

        return matches.length ? [{ id, chats: matches }] : []
      },
    )
  })

  const chosen = createMemo(() => groups().flatMap((group) => group.chats.filter((chat) => selected().has(chat.id))))
  const date = createMemo(() => new Intl.DateTimeFormat(language.intl(), { dateStyle: "medium" }))
  const count = (status: Result["status"]) => [...results().values()].filter((item) => item.status === status).length

  const hasPending = () =>
    chosen().some((chat) => {
      const status = results().get(chat.id)?.status

      return status !== "added" && status !== "existing"
    })

  function discover() {
    setSearch("loading")
    void props.api.discoverChats().then(
      (chats) => {
        setDiscovered(chats)
        setSearch("ready")
      },
      () => setSearch("failed"),
    )
  }

  discover()

  function select(chats: readonly Chat[], checked: boolean) {
    const next = new Set(selected())

    for (const chat of chats) {
      if (checked) next.add(chat.id)
      else next.delete(chat.id)
    }

    setSelected(next)
  }

  async function pickFiles() {
    setPicker(true)

    try {
      const picked = await props.api.openFilePicker({
        title: language.t("chatImport.files"),
        multiple: true,
        extensions: ["json"],
      })

      if (!picked) return
      const found: Chat[] = []
      let rejected = 0

      try {
        for (const file of picked.files) {
          const bytes =
            file.size <= 64 * 1024 * 1024
              ? await props.api.readPickedFile(picked.token, file.path).catch(() => undefined)
              : undefined

          if (!bytes) {
            rejected++
            continue
          }

          const text = new TextDecoder().decode(bytes)
          const parsed = Option.getOrUndefined(decodeNative(text))

          if (parsed) {
            found.push({
              store: "opencode",
              native: parsed,
              id: parsed.info.id,
              title: parsed.info.title || file.name,
              directory: parsed.info.location.directory,
              updated: parsed.info.time.updated,
            })
            continue
          }

          const external = await readExternalExport(text, { name: file.name, lastModified: Date.now() })

          if (external) found.push({ store: "external", ...external })
          else rejected++
        }
      } finally {
        await props.api.releasePickedFiles(picked.token)
      }

      setBadFiles(rejected)
      setNative((prev) => [...new Map([...prev, ...found].map((chat) => [chat.id, chat])).values()])
      select(found, true)
    } catch {
      setBadFiles(1)
    } finally {
      setPicker(false)
    }
  }

  async function pickDirectory() {
    setPicker(true)

    try {
      const directories = new Set(
        chosen()
          .map((chat) => chat.directory)
          .filter(Boolean),
      )

      const picked = await props.api.openDirectoryPicker({
        title: language.t("chatImport.project"),
        defaultPath: directory() ?? (directories.size === 1 ? [...directories][0] : undefined),
      })

      if (!Predicate.isString(picked)) return
      setDirectory(picked)
    } finally {
      setPicker(false)
    }
  }

  async function migrate() {
    const target = directory()
    const ctx = global.serverCtx(ServerConnection.key(props.server))

    if (busy() || !target || !ctx) return

    setBusy(true)
    let added = false

    try {
      for (const chat of chosen()) {
        if (disposed || dialog.closing) break
        const status = results().get(chat.id)?.status

        if (status === "added" || status === "existing") continue

        const result = await importChat(ctx.sdk.api, props.api, chat, target).catch(
          (): Result => ({ status: "failed" }),
        )

        if (result.status !== "failed") {
          ctx.data.session.remember(result.session)
        }

        if (result.status === "added") added = true
        setResults((prev) => new Map(prev).set(chat.id, result))
      }
    } finally {
      if (added) await ctx.projects.add(target)
      setBusy(false)
    }
  }

  return (
    <Dialog size="large" preventBackdropDismiss={busy()}>
      <DialogHeader hideClose={busy()}>
        <DialogTitleGroup title={language.t("chatImport.title")} description={language.t("chatImport.description")} />
      </DialogHeader>
      <DialogBody>
        <MenuScroll class="min-h-0 flex-1" viewportClass="px-4">
          <div class="grid gap-4 pb-2">
            <div class="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                disabled={busy() || picker()}
                onClick={() => void pickDirectory().catch(() => undefined)}
              >
                {language.t("chatImport.project")}
              </Button>
              <Show when={directory()}>
                {(path) => <bdi class="min-w-0 break-all text-v2-text-text-secondary">{path()}</bdi>}
              </Show>
              <Button
                class="h-auto min-h-7"
                variant="ghost"
                disabled={busy() || picker()}
                onClick={() => void pickFiles()}
              >
                {language.t("chatImport.files")}
              </Button>
              <Button
                variant="ghost"
                disabled={!directory() || busy() || picker()}
                onClick={() => {
                  const destination = directory()
                  const ctx = global.serverCtx(ServerConnection.key(props.server))

                  if (destination && ctx)
                    void dialog.push(() => <ProjectContextImport desktop={props.api} api={ctx.sdk.api} destination={destination} />)
                }}
              >
                {language.t("contextImport.title")}
              </Button>
            </div>
            <p class="text-v2-text-text-secondary">{language.t("chatImport.formats")}</p>
            <Show when={search() === "loading"}>
              <div class="flex items-center gap-2" role="status">
                <Loader />
                {language.t("chatImport.searching")}
              </div>
            </Show>
            <Show when={search() === "failed"}>
              <div class="flex items-center gap-2" role="status">
                {language.t("chatImport.searchFailed")}
                <Button class="shrink-0" variant="ghost" onClick={discover}>
                  {language.t("common.retry")}
                </Button>
              </div>
            </Show>
            <Show when={search() === "ready" && groups().length === 0}>
              <div role="status">{language.t("chatImport.empty")}</div>
            </Show>
            <Show when={badFiles() > 0}>
              <div role="status">{language.t("chatImport.badFiles", { count: badFiles() })}</div>
            </Show>
            <For each={groups()}>
              {(group) => (
                <section
                  class="grid gap-1 border-t border-v2-border-border-base pt-2"
                  aria-label={group.id === "other" ? language.t("chatImport.other") : labels[group.id]}
                  data-focus-scope
                >
                  <Checkbox
                    appearance="compact"
                    checked={group.chats.every((chat) => selected().has(chat.id))}
                    indeterminate={
                      group.chats.some((chat) => selected().has(chat.id)) &&
                      !group.chats.every((chat) => selected().has(chat.id))
                    }
                    disabled={busy()}
                    onChange={(checked) => select(group.chats, checked)}
                  >
                    <span class="font-medium">
                      {group.id === "other" ? language.t("chatImport.other") : labels[group.id]} ({group.chats.length})
                    </span>
                  </Checkbox>
                  <For each={group.chats}>
                    {(chat) => {
                      const result = () => results().get(chat.id)

                      return (
                        <div class="flex min-w-0 flex-wrap items-center justify-between gap-1 ps-4">
                          <Checkbox
                            class="min-w-0 max-w-full"
                            appearance="compact"
                            checked={selected().has(chat.id)}
                            disabled={busy()}
                            onChange={(checked) => select([chat], checked)}
                            description={
                              <span class="break-all">
                                {date().format(chat.updated)}
                                {chat.directory ? (
                                  <>
                                    {" "}
                                    · <bdi>{chat.directory}</bdi>
                                  </>
                                ) : null}
                              </span>
                            }
                          >
                            <bdi class="[overflow-wrap:anywhere]">
                              {chat.store === "external" && chat.kind === "other"
                                ? `${chat.source} · ${chat.title}`
                                : chat.title}
                            </bdi>
                          </Checkbox>
                          <Show when={result()} keyed>
                            {(result) =>
                              result.status === "failed" ? (
                                <span class="text-v2-text-text-secondary">{language.t("chatImport.failed")}</span>
                              ) : (
                                <Button
                                  variant="ghost"
                                  disabled={busy()}
                                  onClick={() => {
                                    dialog.close()
                                    sessions.openProjectSession(
                                      props.server,
                                      result.session.location.directory,
                                      result.session,
                                    )
                                  }}
                                >
                                  {language.t(
                                    result.status === "existing" ? "chatImport.openExisting" : "chatImport.open",
                                  )}
                                </Button>
                              )
                            }
                          </Show>
                        </div>
                      )
                    }}
                  </For>
                </section>
              )}
            </For>
          </div>
        </MenuScroll>
      </DialogBody>
      <DialogFooter>
        <div class="flex w-full flex-wrap items-center justify-between gap-2">
          <div role="status" class="text-v2-text-text-secondary">
            <Show when={results().size > 0} fallback={language.t("chatImport.selected", { count: chosen().length })}>
              {language.t("chatImport.result", {
                added: count("added"),
                existing: count("existing"),
                failed: count("failed"),
              })}
            </Show>
          </div>
          <div class="flex flex-wrap gap-2">
            <Button variant="ghost" disabled={busy()} onClick={() => void dialog.close()}>
              {language.t(props.firstLaunch && results().size === 0 ? "chatImport.skip" : "common.close")}
            </Button>
            <Button
              variant="contrast"
              disabled={!directory() || !hasPending() || busy() || picker()}
              onClick={() => void migrate()}
            >
              {language.t(busy() ? "chatImport.busy" : "chatImport.action")}
            </Button>
          </div>
        </div>
      </DialogFooter>
    </Dialog>
  )
}

async function importChat(
  api: ServerCtx["sdk"]["api"],
  desktop: ElectronAPI,
  chat: Chat,
  directory: string,
): Promise<Result> {
  const location = { directory }
  // SAFETY: both sources produce plain JSON arrays; the client only reads them when encoding the request.
  const messages = (value: readonly Schema.Json[]) => value as ExperimentalSessionImportInput["messages"]

  const history = await Match.value(chat).pipe(
    Match.when({ store: "external" }, (chat) => chat),
    Match.when({ store: "opencode" }, () => undefined),
    Match.orElse((chat) =>
      desktop.loadChat({ store: chat.store, file: chat.file }).then((data) => {
        if (!data || chat.id !== data.chat.id) return

        return {
          ...data.chat,
          created: data.created,
          messages: data.messages,
          source: labels[chatSource(chat.store)],
        }
      }),
    ),
  )

  const input: ExperimentalSessionImportInput | undefined =
    chat.store === "opencode"
      ? {
          info: { ...chat.native.info, metadata: { importedFrom: "opencode" } },
          messages: messages(chat.native.messages),
          location,
        }
      : history && {
          info: {
            id: history.id,
            projectID: "global",
            cost: 0,
            tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
            title: `${history.source} · ${history.title}`,
            time: { created: history.created, updated: history.updated },
            location,
            metadata: {
              importedFrom: history.source,
              originalUpdatedAt: history.updated,
              originalDirectory: chat.directory ?? null,
            },
          },
          messages: messages(history.messages),
          location,
        }

  if (!input) return { status: "failed" }

  try {
    return { status: "added", session: await api.experimental.session.import(input) }
  } catch (error) {
    // A conflicting message ID does not imply the session was imported. Verify the destination record.
    if (!isConflictError(error)) throw error

    return { status: "existing", session: await api.session.get({ sessionID: chat.id }) }
  }
}
