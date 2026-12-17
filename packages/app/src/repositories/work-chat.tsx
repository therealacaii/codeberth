import type { RepositoryInput, RepositoryOutput } from "@opencode/plugin/gui/builtin"
import { base64Encode } from "@opencode/util/encode"
import { Button } from "@opencode/ui/button"
import { Loader } from "@opencode/ui/loader"
import { Icon } from "@opencode/ui/icon"
import { useLocation, useNavigate } from "@solidjs/router"
import { useQuery } from "@tanstack/solid-query"
import { createMemo, For, Show } from "solid-js"
import { createStore } from "solid-js/store"
import { createTabComposerState } from "@/composer/persistence"
import { appendPrompt, promptLength } from "@/composer/prompt-parts"
import type { Prompt } from "@/composer/schema"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { useGlobal } from "@/runtime/server/runtime"
import { useSessionSplit } from "@/shell/routes/session-split"
import { tabHref, useTabs, type SessionTab } from "@/shell/tabs/tabs"
import { createOperation } from "./work-machine"
import type { Detail, Project, Target } from "./work"

const field = "min-w-0 max-w-full rounded-md border border-v2-border-border-base bg-transparent p-2 text-13-regular"

export function failedCheck(line: string) {
  return /: (FAILURE|ERROR|TIMED_OUT|CANCELLED|ACTION_REQUIRED|STARTUP_FAILURE)$/.test(line)
}

export function Chat(props: {
  projects: Project[]
  login: string
  item?: Detail
  excerpt?: string
  target: Target
  url: string
  run: (request: RepositoryInput["request"], signal: AbortSignal) => Promise<RepositoryOutput>
}) {
  const language = useLanguage()
  const global = useGlobal()
  const repo = global.repositories
  const tabs = useTabs()
  const split = useSessionSplit()
  const navigate = useNavigate()
  const location = useLocation()
  const platform = usePlatform()
  const operation = createOperation()
  const links = () => (props.target.kind === "issues" ? repo.state.links : repo.state.pulls)
  const key = (tab: SessionTab) => `${tab.server}\n${tab.sessionId}\0${props.target.name}`

  const initial = props.projects.find(
    (p) =>
      p.key === repo.state.project || repo.state.bindings?.[p.key]?.toLowerCase() === props.target.name.toLowerCase(),
  )

  const [form, set] = createStore({
    project: initial?.directory ?? (props.projects.length === 1 ? props.projects[0].directory : ""),
    directory: "",
    session: "",
    description: true,
    discussion: false,
    diff: false,
    reviews: false,
    ci: false,
  })

  const project = createMemo(() => props.projects.find((item) => item.directory === form.project))
  const ctx = () => project() && global.serverCtx(project()!.server)
  const directory = () => form.directory || form.project

  const worktrees = useQuery(() => ({
    queryKey: ["repository-trees", project()?.key],
    enabled: !!project(),
    retry: false,
    queryFn: ({ signal }) => ctx()!.sdk.api.worktree.list({ projectID: project()!.id }, { signal }),
  }))

  const sessions = useQuery(() => ({
    queryKey: ["repository-chats", project()?.key, directory()],
    enabled: !!project() && directory() !== "new",
    retry: false,
    queryFn: ({ signal }) =>
      ctx()!.sdk.api.session.list({ directory: directory(), parentID: null, order: "desc", limit: 200 }, { signal }),
  }))

  const choices = createMemo(() =>
    sessions.isSuccess
      ? sessions.data.data.filter((item) => !item.time.archived && item.location.directory === directory())
      : [],
  )

  const linked = useQuery(() => ({
    enabled: !!props.item,
    queryKey: [
      "repository-linked",
      props.target.name,
      props.target.kind,
      props.item?.number,
      Object.keys(links() ?? {}).filter(
        (k) => links()?.[k] === String(props.item?.number) && k.endsWith(`\0${props.target.name}`),
      ),
      props.projects.map((p) => p.key),
    ],
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const entries = Object.entries(links() ?? {}).filter(
        ([k, value]) => value === String(props.item?.number) && k.endsWith(`\0${props.target.name}`),
      )

      const rows = await Promise.all(
        entries.map(async ([k]) => {
          const [server, sessionID] = k.split("\0")[0].split("\n")
          const connection = props.projects.find((p) => p.server === server)

          if (!connection || !sessionID) return

          const session = await global
            .serverCtx(connection.server)
            ?.sdk.api.session.get({ sessionID }, { signal })
            .catch(() => undefined)

          if (
            !session ||
            session.time.archived ||
            !props.projects.some((p) => p.server === server && p.id === session.projectID)
          )
            return

          return { session, server: connection.server }
        }),
      )

      return rows.filter((row) => !!row)
    },
  }))

  const beside = (id: string) => split?.ready() && split.active() && split.active()?.sessionId !== id

  const visit = (tab: SessionTab, side: boolean) => {
    if (side && split) {
      split.add(tab)
      navigate(location.pathname, { replace: true })

      return
    }

    tabs.addSessionTab(tab)
    navigate(tabHref(tab))
  }

  const diff = useQuery(() => ({
    queryKey: ["repository-chat-diff", props.login, props.url, props.item?.change?.sha],
    enabled: form.diff,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const item = props.item

      if (!item?.change) throw Error()
      const response = await props.run({ action: "diff", number: item.number, sha: item.change.sha }, signal)

      if (response.status !== "diff") throw Error()

      return response.files
    },
  }))

  const text = createMemo(() => {
    const item = props.item

    if (props.excerpt || !item) return `${props.url}\n${props.excerpt ?? ""}`
    const change = item.change

    return [
      `${item.title}\n${props.url}`,
      form.description && item.body,
      form.discussion && item.comments.map((c) => `@${c.author?.login ?? "?"}: ${c.body}`).join("\n\n"),
      form.reviews &&
        change?.reviews
          .flatMap((c) => [
            `@${c.author?.login ?? "?"} ${c.state}: ${c.body}`,
            ...c.notes.map((note) => `${note.path}${note.line ? `:${note.line}` : ""}\n${note.body}`),
          ])
          .join("\n\n"),
      form.ci && change?.checks.filter(failedCheck).join("\n"),
      form.diff && diff.isSuccess && diff.data.map((file) => file.patch || file.file).join("\n"),
    ]
      .filter(Boolean)
      .join("\n\n")
  })

  const submit = (side: boolean) => {
    const current = project()
    const server = ctx()
    const content = text()
    const id = form.session

    if (!current || !server) return
    operation.run(
      async (signal) => {
        const api = server.sdk.api

        const path =
          directory() === "new"
            ? (await api.worktree.create({ projectID: current.id, from: current.directory }, { signal })).directory
            : directory()

        if (directory() === "new") {
          signal.throwIfAborted()
          set("directory", path)
          void worktrees.refetch()
        }

        const session = id
          ? await api.session.get({ sessionID: id }, { signal })
          : await api.session.create(
              {
                location: { directory: path },
                title: props.item
                  ? `${props.target.name} #${props.item.number} · ${props.item.title}`
                  : `${props.target.name} · Actions ${props.url.split("/runs/")[1]?.split("/")[0]}`,
              },
              { signal },
            )

        signal.throwIfAborted()

        if (session.location.directory !== path || session.time.archived) throw Error()
        server.data.session.remember(session)
        const tab: SessionTab = { type: "session", server: current.server, sessionId: session.id }

        const draft = createTabComposerState(
          tabs,
          tab,
          server.sdk.scope,
          { dir: base64Encode(path), id: session.id },
          undefined,
          platform,
        )

        await draft.ready.promise

        return { tab, draft }
      },
      ({ tab, draft }) => {
        const part: Prompt = [{ type: "text", start: 0, end: content.length, content }]
        const value = promptLength(draft.current()) ? appendPrompt(draft.current(), part) : part
        draft.set(value, promptLength(value))

        if (props.item) repo.link(props.target.kind, key(tab), String(props.item.number))
        visit(tab, side)
      },
    )
  }

  const blocked = () =>
    operation.pending() ||
    !project() ||
    (!!form.session && !choices().some((s) => s.id === form.session)) ||
    (form.diff && !diff.isSuccess)

  return (
    <fieldset disabled={operation.pending()} class="flex min-w-0 flex-col gap-4">
      <Show when={linked.isSuccess && linked.data.length}>
        <section class="flex min-w-0 flex-col gap-2 rounded-xl border border-v2-border-border-base p-4">
          <h3 class="flex items-center gap-2 text-14-medium">
            <Icon name="comment" />
            {language.t("work.chat")}
          </h3>
          <For each={linked.isSuccess ? linked.data : []}>
            {(row) => {
              const tab: SessionTab = { type: "session", server: row.server, sessionId: row.session.id }

              return (
                <div class="flex flex-wrap items-center gap-2">
                  <button class="min-w-0 flex-[1_1_12rem] text-start hover:underline" onClick={() => visit(tab, false)}>
                    {row.session.title || row.session.id}
                    <bdi
                      class="block truncate text-12-regular text-v2-text-text-muted"
                      title={row.session.location.directory}
                    >
                      {row.session.location.directory.split("/").at(-1)}
                    </bdi>
                  </button>
                  <Show when={beside(tab.sessionId)}>
                    <Button variant="ghost" onClick={() => visit(tab, true)}>
                      {language.t("session.split.openBeside")}
                    </Button>
                  </Show>
                  <Button variant="ghost" onClick={() => repo.link(props.target.kind, key(tab), "")}>
                    {language.t("work.unlink")}
                  </Button>
                </div>
              )
            }}
          </For>
        </section>
      </Show>
      <Show when={props.projects.length} fallback={<p>{language.t("contextImport.projectUnavailable")}</p>}>
        <section class="flex min-w-0 flex-col gap-3 rounded-xl border border-v2-border-border-base p-4">
          <h3 class="flex items-center gap-2 text-14-medium">
            <Icon name="outline-worktree" />
            {language.t("work.destination")}
          </h3>
          <div class="grid min-w-0 gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr))]">
            <label class="flex min-w-0 flex-col gap-1">
              {language.t("command.category.project")}
              <select
                class={field}
                onChange={(e) => set({ project: e.currentTarget.value, directory: "", session: "" })}
              >
                <option value="" selected={!project()}>
                  {language.t("session.new.project.trigger.tooltip")}
                </option>
                <For each={props.projects}>
                  {(p) => (
                    <option value={p.directory} selected={form.project === p.directory} title={p.directory}>
                      {p.name}
                      {props.projects.some((other) => other !== p && other.name === p.name) ? ` · ${p.directory}` : ""}
                    </option>
                  )}
                </For>
              </select>
            </label>
            <Show when={project()}>
              <label class="flex min-w-0 flex-col gap-1">
                {language.t("work.copy")}
                <select
                  class={field}
                  title={directory() === "new" ? language.t("session.new.workspace.new.tooltip") : directory()}
                  onChange={(e) => set({ directory: e.currentTarget.value, session: "" })}
                >
                  <option value="" selected={!form.directory}>
                    {language.t("session.new.workspace.local")}
                  </option>
                  <For
                    each={worktrees.isSuccess ? worktrees.data.filter((tree) => tree.directory !== form.project) : []}
                  >
                    {(tree) => (
                      <option
                        value={tree.directory}
                        selected={form.directory === tree.directory}
                        title={tree.directory}
                      >
                        {tree.directory.split("/").slice(-2).join("/")}
                      </option>
                    )}
                  </For>
                  <option value="new" selected={form.directory === "new"}>
                    {language.t("workspace.new")}
                  </option>
                </select>
              </label>
              <label class="flex min-w-0 flex-col gap-1">
                {language.t("work.target")}
                <select
                  class={field}
                  disabled={directory() === "new"}
                  onChange={(e) => set("session", e.currentTarget.value)}
                >
                  <option value="" selected={!form.session}>
                    {language.t("work.new")}
                  </option>
                  <For each={choices()}>
                    {(item) => (
                      <option value={item.id} selected={form.session === item.id}>
                        {item.title || item.id}
                      </option>
                    )}
                  </For>
                </select>
              </label>
            </Show>
          </div>
          <Show when={project() && directory() === "new"}>
            <p class="text-12-regular text-v2-text-text-muted">{language.t("session.new.workspace.new.tooltip")}</p>
          </Show>
        </section>
        <Show when={project()}>
          <section class="flex min-w-0 flex-col gap-3 rounded-xl border border-v2-border-border-base p-4">
            <h3 class="text-14-medium">{language.t("work.include")}</h3>
            <Show when={sessions.isError || worktrees.isError || operation.failed() || (diff.isError && form.diff)}>
              <p role="alert">{language.t("common.requestFailed")}</p>
            </Show>
            <Show when={!props.excerpt}>
              <div class="flex flex-wrap gap-3">
                <For
                  each={
                    props.item?.change
                      ? (["description", "discussion", "reviews", "diff", "ci"] as const)
                      : (["description", "discussion"] as const)
                  }
                >
                  {(key) => (
                    <label class="flex cursor-pointer items-center gap-1.5">
                      <input type="checkbox" checked={form[key]} onChange={(e) => set(key, e.currentTarget.checked)} />
                      {language.t(`work.${key}`)}
                    </label>
                  )}
                </For>
              </div>
              <Show
                when={
                  props.item?.partial ||
                  (form.diff &&
                    diff.isSuccess &&
                    (diff.data.length !== props.item?.change?.files || diff.data.some((file) => !file.patch)))
                }
              >
                <p role="status">{language.t("work.partial")}</p>
              </Show>
            </Show>
            <details open={!!props.excerpt}>
              <summary class="cursor-pointer text-13-medium">{language.t("navigation.layout.preview")}</summary>
              <div
                data-scrollable
                class="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-v2-background-bg-layer-01 p-3"
              >
                {text()}
              </div>
            </details>
          </section>
          <p class="text-12-regular text-v2-text-text-muted">{language.t("work.draftHint")}</p>
          <div class="flex flex-wrap gap-2">
            <Button disabled={blocked()} onClick={() => submit(false)}>
              {operation.pending() && <Loader class="size-4" />}
              {language.t("work.append")}
            </Button>
            <Show when={beside(form.session)}>
              <Button variant="neutral" disabled={blocked()} onClick={() => submit(true)}>
                {language.t("session.split.openBeside")}
              </Button>
            </Show>
          </div>
        </Show>
      </Show>
    </fieldset>
  )
}
