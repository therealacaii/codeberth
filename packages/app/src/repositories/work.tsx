import { BuiltinRepositories, type RepositoryInput, type RepositoryOutput } from "@opencode/plugin/gui/builtin"
import { Button } from "@opencode/ui/button"
import { Icon } from "@opencode/ui/icon"
import { Loader } from "@opencode/ui/loader"
import { useQuery } from "@tanstack/solid-query"
import { createMemo, createSignal, For, lazy, Show } from "solid-js"
import { createStore } from "solid-js/store"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { usePluginHost } from "@/runtime/plugin/host"
import type { ServerConnection } from "@/runtime/server/registry"
import { github, repositoryLink, repositoryURL } from "./forge"
import { createOperation } from "./work-machine"
import { Chat, failedCheck } from "./work-chat"
import { Actions, Check, running, Status } from "./actions"
import { PullForm, type PullAction, type SelectedLines } from "./pull-form"
import { diffExcerpt } from "./diff-excerpt"
import { RepositoryMarks } from "./marks"

const Review = lazy(async () => {
  const { SessionReview } = await import("@opencode/session-ui/session-review")

  return { default: SessionReview }
})

type Request = RepositoryInput["request"]

type Search = Extract<Request, { action: "search" }>

export type Detail = Extract<RepositoryOutput, { status: "detail" }>

export type Target = {
  name: string
  kind: Search["kind"]
  number?: number
  actions?: boolean
  review?: boolean
  branch?: string
  run?: number
  job?: number
}

export type Project = { server: ServerConnection.Key; id: string; key: string; directory: string; name: string }

type Action = "create" | "edit" | "close" | "reopen" | "comment"

const field =
  "min-w-0 max-w-full rounded-md border border-v2-border-border-base bg-transparent px-2 py-1.5 text-13-regular"

const muted = "text-12-regular text-v2-text-text-muted"

const row = "flex flex-wrap items-center gap-2"

const states = { OPEN: "work.active", CLOSED: "work.resolved", MERGED: "work.integrated" } as const

type ItemState = { state: keyof typeof states; isDraft?: boolean }

function activeCheck(check: string) {
  return running(check.slice(check.lastIndexOf(": ") + 2))
}

function StateIcon(props: { pr: boolean; item: ItemState }) {
  const closed = () => props.item.state === "CLOSED"
  const merged = () => props.item.state === "MERGED"
  const draft = () => props.item.isDraft && props.item.state === "OPEN"

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="size-4 shrink-0"
      classList={{
        "text-v2-state-fg-success": props.item.state === "OPEN" && !draft(),
        "text-v2-icon-icon-muted": draft(),
        "text-v2-state-fg-danger": props.pr && closed(),
        "text-[var(--avatar-text-purple)]": merged() || (!props.pr && closed()),
      }}
    >
      <Show
        when={props.pr}
        fallback={
          <>
            <circle cx="8" cy="8" r="6.25" />
            <Show when={closed()} fallback={<circle cx="8" cy="8" r="1.8" fill="currentColor" stroke="none" />}>
              <path d="m5 8 2 2 4-4" />
            </Show>
          </>
        }
      >
        <circle cx="3.5" cy="3" r="1.65" />
        <circle cx="3.5" cy="13" r="1.65" />
        <path d="M3.5 4.7v6.6" />
        <Show
          when={merged()}
          fallback={
            <>
              <circle cx="12.5" cy="13" r="1.65" />
              <Show
                when={closed()}
                fallback={
                  <path stroke-dasharray={draft() ? "2 2" : undefined} d="M12.5 11.3V5a2 2 0 0 0-2-2H8m2-2L8 3l2 2" />
                }
              >
                <path d="m10 2 4 4m0-4-4 4m2 2v3" />
              </Show>
            </>
          }
        >
          <circle cx="12.5" cy="8" r="1.65" />
          <path d="M3.5 4.7Q5 8 10.8 8" />
        </Show>
      </Show>
    </svg>
  )
}

const block = "flex min-w-0 flex-col gap-3 rounded-xl border border-v2-border-border-base p-4"

export function Work(props: {
  publish?: string
  target: Target
  login: string
  projects: Project[]
  select: (target: Target) => void
  back: () => void
}) {
  const language = useLanguage()
  const host = usePluginHost()
  const platform = usePlatform()
  const name = props.target.name
  const kind = props.target.kind
  const pr = kind === "changes"
  const url = repositoryURL(github, name)
  const [form, set] = createStore({ query: "", author: "", assignee: "", label: "" })

  const [filters, filter] = createStore<Search>({
    action: "search",
    kind,
    ...form,
    state: "open",
    filter: props.target.review ? "review" : "all",
    cursor: "",
  })

  const [page, show] = createStore<{
    number?: number
    history: string[]
    action?: Action
    diff: boolean
    chat: boolean
    expanded: boolean
  }>({
    number: props.target.number,
    history: [],
    diff: false,
    chat: false,
    expanded: !!props.target.review,
  })

  const run = (request: Request, signal: AbortSignal) => {
    const api = host.items(BuiltinRepositories)[0]?.value

    if (!api) throw Error()

    return api.work({ name, login: props.login, request }, signal)
  }

  const request = createMemo<Request>(() =>
    page.number ? { action: "detail", kind, number: page.number } : { ...filters },
  )

  const options = (input: Request) => ({
    queryKey: ["repository-access", "github.com", "work", props.login, name, input],
    queryFn: ({ signal }: { signal: AbortSignal }) => run(input, signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

  const [pull, manage] = createSignal<PullAction | undefined>(
    props.publish ? { action: "publish", head: props.publish } : undefined,
  )

  const result = useQuery(() => ({
    ...options(request()),
    enabled: !props.target.actions,
    refetchInterval: (query) => {
      const data = query.state.data

      if (query.state.status === "error" || page.action || page.chat || page.diff || pull()) return false

      if (data?.status === "list" && data.items.some((item) => item.checking)) return 20000

      return data?.status === "detail" && data.change?.checks.some(activeCheck) ? 15000 : false
    },
  }))

  const diff = useQuery(() => ({
    ...options({ action: "diff", number: page.number ?? 1, sha: detail()?.change?.sha ?? "" }),
    enabled: !!detail()?.change && page.diff,
  }))

  const data = () => (result.isSuccess ? result.data : undefined)

  const list = createMemo(() => {
    const value = data()

    return value?.status === "list" ? value : undefined
  })

  function detail() {
    if (!result.isSuccess) return
    const value = result.data

    return value?.status === "detail" && value.number === page.number ? value : undefined
  }

  const files = createMemo(() => {
    const value = diff.isSuccess ? diff.data : undefined

    return value?.status === "diff" ? value.files : undefined
  })

  const address = () =>
    props.target.actions
      ? `${url}/actions${props.target.run ? `/runs/${props.target.run}` : ""}`
      : `${url}/${pr ? (page.number ? "pull" : "pulls") : "issues"}${page.number ? `/${page.number}` : ""}`

  const edit = createOperation()

  const [excerpt, share] = createSignal<{ url: string; text: string }>()
  const [selection, selectLines] = createSignal<SelectedLines>()
  let panel!: HTMLDivElement

  const chat = (fragment?: { url: string; text: string }) => {
    share(fragment)
    show("chat", true)
    panel.scrollTop = 0
  }

  const open = (number?: number) => {
    if (page.number !== number) return props.select({ ...props.target, number })
    manage(undefined)
    share(undefined)
    selectLines(undefined)
    show({ number, action: undefined, chat: false, diff: false })
    panel.scrollTop = 0
  }

  const reset = () => {
    show("history", [])
    filter({ ...form, cursor: "" })
  }

  const count = () =>
    [filters.author, filters.assignee, filters.label, filters.filter === "all" ? "" : filters.filter].filter(Boolean)
      .length

  const clear = () => {
    set({ query: "", author: "", assignee: "", label: "" })
    filter({ state: "open", filter: "all" })
    reset()
  }

  const status = (item: ItemState) => {
    if (!pr) return language.t(item.state === "OPEN" ? "work.issueOpen" : "work.issueClosed")

    return language.t(item.isDraft && item.state === "OPEN" ? "work.drafting" : states[item.state])
  }

  const review = (state: string) => {
    if (state === "CHANGES_REQUESTED") return language.t("work.requested")

    if (state === "APPROVED") return language.t("work.approved")

    if (state === "DISMISSED") return language.t("session.work.task.cancelled")

    if (state === "PENDING") return language.t("session.work.task.pending")

    return language.t("work.reviews")
  }

  const [message, setMessage] = createSignal<RepositoryOutput["status"]>()

  const failure = (value?: RepositoryOutput["status"]) => {
    if (value === "stale") return language.t("pr.stale")

    if (value === "limited") return language.t("repositories.limited")

    if (value === "expired") return language.t("provider.connect.command.expired")

    if (value === "denied") return language.t("repositories.noAccess")

    return language.t("common.requestFailed")
  }

  const editor = (action: Action) => {
    const item = detail()

    const [draft, update] = createStore({
      title: action === "edit" ? (item?.title ?? "") : "",
      body: action === "edit" ? (item?.body ?? "") : "",
    })

    const title = action === "create" || action === "edit"

    const label = () =>
      language.t(
        (
          {
            edit: "common.save",
            comment: "session.quote.addComment",
            create: "work.create",
            close: "work.close",
            reopen: "work.reopen",
          } as const
        )[action],
      )

    return (
      <form
        class={`${block} mt-3 bg-v2-background-bg-layer-01`}
        onSubmit={(event) => {
          event.preventDefault()
          const number = page.number

          if (action !== "create" && !number) return
          const input: Request = action === "create" ? { action, ...draft } : { action, number: number!, ...draft }
          edit.run(
            (signal) => run(input, signal),
            (value) => {
              if (value.status !== "saved") {
                setMessage(value.status)

                return
              }

              open(value.number)

              if (number === value.number) void result.refetch()
            },
          )
        }}
      >
        <strong class="text-13-medium">
          {label()} · @{props.login} → {name} {page.number && `#${page.number}`}
        </strong>
        <Show when={title}>
          <input
            required
            class={field}
            aria-label={language.t("work.title")}
            placeholder={language.t("work.title")}
            maxlength={256}
            value={draft.title}
            onInput={(e) => update("title", e.currentTarget.value)}
          />
        </Show>
        <Show when={title || action === "comment"}>
          <textarea
            class={field}
            rows={6}
            maxlength={65536}
            placeholder={language.t(title ? "work.description" : "session.quote.addComment")}
            aria-label={language.t(title ? "work.description" : "session.quote.addComment")}
            value={draft.body}
            onInput={(e) => update("body", e.currentTarget.value)}
          />
        </Show>
        <Show when={edit.failed() || message()}>
          <p role="alert">{failure(message())}</p>
        </Show>
        <div class={row}>
          <Button
            type="submit"
            disabled={edit.pending() || (title && !draft.title.trim()) || (action === "comment" && !draft.body.trim())}
          >
            {edit.pending() && <Loader class="size-4" />}
            {label()}
          </Button>
          <Button variant="ghost" type="button" disabled={edit.pending()} onClick={() => show("action", undefined)}>
            {language.t("common.cancel")}
          </Button>
        </div>
      </form>
    )
  }

  const begin = (action: Action) => {
    setMessage(undefined)
    show({ action, chat: false })
  }

  return (
    <>
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <button
          disabled={edit.pending()}
          class="flex items-center gap-2 text-13-medium text-v2-text-text-muted hover:underline"
          onClick={props.back}
        >
          <Icon name="github" size="large" />
          {language.t("repositories.title")}
        </button>
        <Icon name="chevron-right" size="small" class="text-v2-icon-icon-muted rtl:rotate-180" />
        <h1 class="min-w-0 truncate text-14-medium" title={name}>
          {name}
        </h1>
        <RepositoryMarks name={name} />
        <span class={`ms-auto ${muted}`}>@{props.login}</span>
        <Button
          size="small"
          variant="ghost"
          title={address()}
          aria-label={address()}
          onClick={() => platform.openExternal(address())}
        >
          <Icon name="arrow-up-right" />
        </Button>
      </div>
      <div ref={panel} data-scrollable class="min-h-0 flex-1 overflow-y-auto text-13-regular [overflow-wrap:anywhere]">
        <Show when={!props.target.actions} fallback={<Actions {...props} run={run} />}>
          <Show when={pull()} keyed>
            {(action) => (
              <PullForm
                action={action}
                item={detail()}
                login={props.login}
                name={name}
                run={run}
                close={(number) => {
                  manage(undefined)

                  if (!number) return
                  const refresh = page.number === number
                  open(number)

                  if (refresh) void result.refetch()
                }}
              />
            )}
          </Show>
          <Show when={!pull()}>
            <div class={page.number || page.action ? "" : `${block} bg-v2-background-bg-layer-01`}>
              <div class={row}>
                <Show
                  when={page.number || page.action}
                  fallback={
                    <>
                      <For each={["issues", "changes"] as const}>
                        {(section) => (
                          <Button
                            variant={kind === section ? "neutral" : "ghost"}
                            aria-pressed={kind === section}
                            onClick={() => kind !== section && props.select({ name, kind: section })}
                          >
                            {language.t(section === "issues" ? "repositories.issues" : "repositories.pulls")}
                          </Button>
                        )}
                      </For>
                      <Button variant="ghost" onClick={() => props.select({ name, kind: "changes", actions: true })}>
                        {language.t("repositories.checks")}
                      </Button>
                    </>
                  }
                >
                  <Button
                    variant="ghost"
                    onClick={() => (page.chat ? show("chat", false) : open())}
                    disabled={edit.pending()}
                  >
                    <Icon name="arrow-left" class="rtl:rotate-180" />
                    {page.chat
                      ? `${pr ? "PR" : "Issue"} #${page.number}`
                      : language.t(pr ? "repositories.pulls" : "repositories.issues")}
                  </Button>
                </Show>
                <div class="ms-auto" />
                <Show when={!page.action && !page.chat}>
                  <Button
                    size="small"
                    variant="ghost"
                    title={language.t("repositories.refresh")}
                    aria-label={language.t("repositories.refresh")}
                    disabled={result.isFetching || edit.pending()}
                    onClick={() => {
                      selectLines(undefined)
                      void result.refetch()

                      if (page.diff) void diff.refetch()
                    }}
                  >
                    <Icon
                      name="outline-rotate-clockwise"
                      classList={{ "motion-safe:animate-spin": result.isFetching }}
                    />
                  </Button>
                  <Show when={detail()}>
                    <Button onClick={() => chat()}>
                      <Icon name="comment" />
                      {language.t("work.openChat")}
                    </Button>
                  </Show>
                  <Show when={pr && !page.number}>
                    <Button onClick={() => manage({ action: "publish" })}>{language.t("repositories.create")}</Button>
                  </Show>
                  <Show when={!pr && !page.number}>
                    <Button onClick={() => begin("create")}>
                      <Icon name="plus-small" />
                      {language.t("work.create")}
                    </Button>
                  </Show>
                </Show>
              </div>
              <Show when={!page.number && !page.action}>
                <form
                  class={row}
                  onSubmit={(event) => {
                    event.preventDefault()
                    const number = form.query.trim().match(/^#?([1-9]\d{0,8})$/)

                    if (number) return open(Number(number[1]))
                    reset()
                  }}
                >
                  <div class="flex min-w-0 flex-[1_1_13rem] items-center gap-1 rounded-md border border-v2-border-border-base ps-2 focus-within:ring-1">
                    <input
                      type="search"
                      class="min-w-0 flex-1 bg-transparent py-1.5 outline-none"
                      maxlength={180}
                      placeholder={language.t("work.find")}
                      aria-label={language.t("work.find")}
                      value={form.query}
                      onInput={(e) => {
                        set("query", e.currentTarget.value)

                        if (!form.query && filters.query) reset()
                      }}
                    />
                    <Button
                      size="small"
                      type="submit"
                      variant="ghost"
                      aria-label={language.t("common.search.placeholder")}
                      title={language.t("common.search.placeholder")}
                    >
                      <Icon name="magnifying-glass" />
                    </Button>
                  </div>
                  <select
                    class={field}
                    aria-label={language.t("sidebar.view.filter.status")}
                    onChange={(e) => {
                      const value = (["open", "closed", "merged", "draft", "all"] as const).find(
                        (v) => v === e.currentTarget.value,
                      )

                      if (value) filter({ state: value })
                      reset()
                    }}
                  >
                    <For
                      each={
                        pr
                          ? (["open", "closed", "merged", "draft", "all"] as const)
                          : (["open", "closed", "all"] as const)
                      }
                    >
                      {(value) => (
                        <option value={value} selected={filters.state === value}>
                          {language.t(value === "all" ? "navigation.setting.show.all" : `work.${value}`)}
                        </option>
                      )}
                    </For>
                  </select>
                  <Button
                    type="button"
                    variant={page.expanded || count() ? "neutral" : "ghost"}
                    aria-expanded={page.expanded}
                    onClick={() => show("expanded", !page.expanded)}
                  >
                    <Icon name="sliders" />
                    {language.t("work.filters")}
                    {count() ? ` (${count()})` : ""}
                  </Button>
                  <Show when={page.expanded}>
                    <div class={`${row} w-full`}>
                      <Show
                        when={pr}
                        fallback={
                          <For each={["author", "assignee", "label"] as const}>
                            {(key) => (
                              <label class={`min-w-0 flex flex-col gap-1 flex-[1_1_7rem] ${muted}`}>
                                {language.t(`work.${key}`)}
                                <input
                                  class={field}
                                  maxlength={64}
                                  placeholder={language.t(`work.${key}`)}
                                  aria-label={language.t(`work.${key}`)}
                                  value={form[key]}
                                  onInput={(e) => set(key, e.currentTarget.value)}
                                />
                              </label>
                            )}
                          </For>
                        }
                      >
                        <select
                          class={field}
                          aria-label={language.t("repositories.pulls")}
                          onChange={(e) => {
                            const value = (["all", "mine", "assigned", "review"] as const).find(
                              (v) => v === e.currentTarget.value,
                            )

                            if (value) filter({ filter: value })
                            reset()
                          }}
                        >
                          <For each={["all", "mine", "assigned", "review"] as const}>
                            {(value) => (
                              <option value={value} selected={filters.filter === value}>
                                {language.t(
                                  (
                                    {
                                      all: "navigation.setting.show.all",
                                      review: "repositories.reviews",
                                      mine: "work.mine",
                                      assigned: "work.assigned",
                                    } as const
                                  )[value],
                                )}
                              </option>
                            )}
                          </For>
                        </select>
                      </Show>
                      <Show when={!pr}>
                        <Button type="submit" class="self-end" variant="neutral">
                          {language.t("common.search.placeholder")}
                        </Button>
                      </Show>
                      <Button type="button" class="self-end" variant="ghost" onClick={clear}>
                        {language.t("common.reset")}
                      </Button>
                    </div>
                  </Show>
                </form>
              </Show>
            </div>
            <Show when={page.action} keyed>
              {editor}
            </Show>
            <Show when={result.isPending}>
              <Loader class="my-4 size-4" />
            </Show>
            <Show when={!result.isPending && !list() && !detail()}>
              <div role="alert" class={`${row} py-4`}>
                {failure(data()?.status)}
                <Button onClick={() => void result.refetch()}>{language.t("common.retry")}</Button>
              </div>
            </Show>
            <Show when={!page.action && list()}>
              {(value) => (
                <>
                  <div class="mt-4 overflow-hidden rounded-xl border border-v2-border-border-base">
                    <For
                      each={value().items}
                      fallback={
                        <div class="flex flex-col items-center gap-2 py-8">
                          <p>{language.t("session.search.noResults")}</p>
                          <Button variant="neutral" onClick={clear}>
                            {language.t("common.reset")}
                          </Button>
                        </div>
                      }
                    >
                      {(item) => (
                        <button
                          type="button"
                          class="flex w-full items-center gap-3 text-start border-b last:border-b-0 border-v2-border-border-base px-4 py-3 hover:bg-v2-overlay-simple-overlay-hover focus-visible:-outline-offset-2"
                          onClick={() => open(item.number)}
                        >
                          <StateIcon pr={pr} item={item} />
                          <Show when={item.checking}>
                            <Status value="in_progress" />
                          </Show>
                          <span class="min-w-0 flex-1">
                            <span class="text-13-medium">{item.title}</span>
                            <span class={`mt-1 flex flex-wrap gap-2 ${muted}`}>
                              <bdi>#{item.number}</bdi>
                              {status(item)} {item.author && `@${item.author.login}`} ·{" "}
                              {new Date(item.updatedAt).toLocaleDateString(language.intl())}
                              <For each={item.labels.nodes}>
                                {(label) => (
                                  <span class="rounded border border-v2-border-border-base px-1">{label.name}</span>
                                )}
                              </For>
                            </span>
                          </span>
                          <Icon name="chevron-right" class="shrink-0 text-v2-icon-icon-muted rtl:rotate-180" />
                        </button>
                      )}
                    </For>
                  </div>
                  <div class={`${row} py-3`}>
                    <Show when={page.history.length}>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          filter({ cursor: page.history.at(-1) ?? "" })
                          show("history", page.history.slice(0, -1))
                        }}
                      >
                        {language.t("lab.previous")}
                      </Button>
                    </Show>
                    <Show when={value().cursor}>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          show("history", [...page.history, filters.cursor])
                          filter({ cursor: value().cursor })
                        }}
                      >
                        {language.t("lab.next")}
                      </Button>
                    </Show>
                  </div>
                </>
              )}
            </Show>
            <Show when={detail()} keyed>
              {(item) => (
                <article class="flex flex-col gap-4 py-3">
                  <section class={block}>
                    <h2 class="text-18-medium">
                      {item.title} <span class={muted}>#{item.number}</span>
                    </h2>
                    <div class={row}>
                      <span class="inline-flex items-center gap-1.5 text-13-medium">
                        <StateIcon pr={pr} item={item} />
                        {status(item)}
                      </span>
                      {item.author && `@${item.author.login}`}
                      <For each={item.labels.nodes}>{(label) => <span class={muted}>{label.name}</span>}</For>
                      <Show when={item.assignees.nodes.length}>
                        {language.t("work.assignee")}:{" "}
                        {item.assignees.nodes.map((person) => `@${person.login}`).join(", ")}
                      </Show>
                    </div>
                    <Show when={!page.chat}>
                      <Show when={item.body}>
                        <div class="whitespace-pre-wrap border-t border-v2-border-border-base pt-3">{item.body}</div>
                      </Show>
                      <Show when={item.related.length}>
                        <div class={row}>
                          <For each={item.related}>
                            {(link) => (
                              <Button
                                size="small"
                                variant="neutral"
                                title={link.title}
                                disabled={!!page.action}
                                onClick={() =>
                                  props.select({
                                    name: link.repository.nameWithOwner,
                                    kind: pr ? "issues" : "changes",
                                    number: link.number,
                                  })
                                }
                              >
                                {pr ? "Issue" : "PR"} · {link.repository.nameWithOwner} #{link.number}
                              </Button>
                            )}
                          </For>
                        </div>
                      </Show>
                      <Show when={!page.action && !pr}>
                        <div class={row}>
                          <Show when={item.viewerCanComment}>
                            <Button variant="ghost" onClick={() => begin("comment")}>
                              {language.t("session.quote.addComment")}
                            </Button>
                          </Show>
                          <Show when={item.viewerCanUpdate}>
                            <Button variant="ghost" onClick={() => begin("edit")}>
                              {language.t("common.edit")}
                            </Button>
                          </Show>
                          <Show when={item.state === "OPEN" ? item.viewerCanClose : item.viewerCanReopen}>
                            <Button variant="ghost" onClick={() => begin(item.state === "OPEN" ? "close" : "reopen")}>
                              {language.t(item.state === "OPEN" ? "work.close" : "work.reopen")}
                            </Button>
                          </Show>
                        </div>
                      </Show>
                      <Show when={item.change}>
                        {(change) => (
                          <div class={row}>
                            <Show when={item.viewerCanComment && item.state === "OPEN"}>
                              <Button onClick={() => manage({ action: "review" })}>{language.t("pr.review")}</Button>
                            </Show>
                            <Show when={item.viewerCanUpdate}>
                              <Button variant="ghost" onClick={() => manage({ action: "update" })}>
                                {language.t("common.edit")}
                              </Button>
                              <Show when={item.isDraft && item.state === "OPEN"}>
                                <Button variant="neutral" onClick={() => manage({ action: "ready" })}>
                                  {language.t("pr.ready")}
                                </Button>
                              </Show>
                            </Show>
                            <Show when={item.state === "OPEN" && item.viewerCanClose}>
                              <Button variant="ghost" onClick={() => manage({ action: "stop" })}>
                                {language.t("pr.stop")}
                              </Button>
                            </Show>
                            <Show when={item.state === "CLOSED" && item.viewerCanReopen}>
                              <Button variant="ghost" onClick={() => manage({ action: "restore" })}>
                                {language.t("pr.restore")}
                              </Button>
                            </Show>
                            <Show when={change().write && !item.isDraft && item.state === "OPEN"}>
                              <Button class="ms-auto" variant="neutral" onClick={() => manage({ action: "merge" })}>
                                {language.t("pr.merge")}
                              </Button>
                            </Show>
                          </div>
                        )}
                      </Show>
                    </Show>
                  </section>
                  <Show
                    when={page.chat}
                    fallback={
                      <>
                        <Show when={item.change}>
                          {(change) => (
                            <section class={block}>
                              <div class={row}>
                                <Icon name="branch" />
                                <code dir="ltr">
                                  {change().base} ← {change().head}
                                </code>
                                <span dir="ltr">
                                  <span class="text-[var(--text-diff-add-base)]">+{change().additions}</span>{" "}
                                  <span class="text-[var(--text-diff-delete-base)]">−{change().deletions}</span>
                                </span>
                                <Button
                                  class="ms-auto"
                                  variant="neutral"
                                  aria-expanded={page.diff}
                                  onClick={() => {
                                    selectLines(undefined)
                                    show("diff", !page.diff)
                                  }}
                                >
                                  {language.t("work.diff")} ({change().files})
                                </Button>
                              </div>
                              <Show when={change().checks.length}>
                                <details class="border-t border-v2-border-border-base pt-2">
                                  <summary class="cursor-pointer text-13-medium">
                                    {language.t("repositories.checks")} ({change().checks.length})
                                    <Show when={change().checks.filter(activeCheck).length}>
                                      {(count) => (
                                        <span
                                          class="ms-3 inline-flex items-center gap-1 text-v2-state-fg-warning"
                                          role="status"
                                        >
                                          <Status value="in_progress" /> {count()}
                                        </span>
                                      )}
                                    </Show>
                                    <Show when={change().checks.filter(failedCheck).length}>
                                      {(count) => (
                                        <span class="ms-3 text-v2-state-fg-danger">
                                          {language.t("work.ci")}: {count()}
                                        </span>
                                      )}
                                    </Show>
                                  </summary>
                                  <For each={change().checks}>
                                    {(check, index) => {
                                      const link = repositoryLink(change().checkLinks?.[index()] ?? "")

                                      if (!link?.run || link.name.toLowerCase() !== name.toLowerCase())
                                        return <Check value={check} />

                                      return (
                                        <button
                                          class="flex w-full items-center justify-between gap-2 rounded-md p-2 text-start hover:bg-v2-overlay-simple-overlay-hover"
                                          onClick={() => props.select({ ...link, name, number: item.number })}
                                        >
                                          <Check value={check} />
                                          <Icon name="chevron-right" />
                                        </button>
                                      )
                                    }}
                                  </For>
                                  <Button
                                    variant="neutral"
                                    onClick={() =>
                                      props.select({
                                        name,
                                        kind: "changes",
                                        actions: true,
                                        branch: change().head.split(":").at(-1),
                                        number: item.number,
                                      })
                                    }
                                  >
                                    {language.t("repositories.checks")} · {change().head}
                                  </Button>
                                </details>
                              </Show>
                            </section>
                          )}
                        </Show>
                      </>
                    }
                  >
                    <Chat
                      projects={props.projects}
                      login={props.login}
                      target={props.target}
                      item={item}
                      url={excerpt()?.url ?? address()}
                      excerpt={excerpt()?.text}
                      run={run}
                    />
                  </Show>
                  <Show when={!page.chat}>
                    <Show when={page.diff}>
                      <Show
                        when={files()}
                        fallback={
                          <Show when={diff.isPending} fallback={<p role="alert">{failure(diff.data?.status)}</p>}>
                            <Loader class="size-4" />
                          </Show>
                        }
                      >
                        {(changes) => (
                          <>
                            <Show
                              when={changes().length !== item.change?.files || changes().some((file) => !file.patch)}
                            >
                              <p role="status">{language.t("work.partial")}</p>
                            </Show>
                            <div class={`${row} sticky top-0 z-10 bg-v2-background-bg-base py-2`}>
                              <Show when={selection()} fallback={<span class={muted}>{language.t("pr.lines")}</span>}>
                                {(range) => (
                                  <>
                                    <code>
                                      {range().file}:{range().line}
                                    </code>
                                    <Button onClick={() => chat({ url: `${address()}/files`, text: range().text })}>
                                      {language.t("pr.agent")}
                                    </Button>
                                    <Show when={item.viewerCanComment}>
                                      <Button
                                        variant="neutral"
                                        onClick={() => manage({ action: "line", selection: range() })}
                                      >
                                        {language.t("session.quote.addComment")}
                                      </Button>
                                    </Show>
                                  </>
                                )}
                              </Show>
                            </div>
                            <Review
                              onRangeSelected={(file, range) => {
                                const patch = changes().find((value) => value.file === file)?.patch
                                selectLines(
                                  patch && range && item.change
                                    ? diffExcerpt(file, patch, range, item.change.sha)
                                    : undefined,
                                )
                              }}
                              title={`${language.t("work.diff")} · PR #${item.number}`}
                              diffs={[...changes()]}
                              overflow="wrap"
                            />
                          </>
                        )}
                      </Show>
                    </Show>
                    <Show when={item.partial}>
                      <p role="status">{language.t("work.partial")}</p>
                    </Show>
                    <Show when={item.comments.length || item.change?.reviews.length}>
                      <section class={block}>
                        <h3 class="flex items-center gap-2 text-14-medium">
                          <Icon name="comment" />
                          {language.t("work.discussion")}
                        </h3>
                        <For
                          each={[...item.comments, ...(item.change?.reviews ?? [])].sort((a, b) =>
                            a.createdAt.localeCompare(b.createdAt),
                          )}
                        >
                          {(comment) => (
                            <section class="border-t border-v2-border-border-base pt-3">
                              <div class={muted}>
                                {comment.author && `@${comment.author.login}`} ·{" "}
                                {new Date(comment.createdAt).toLocaleString(language.intl())}{" "}
                                {"state" in comment && review(String(comment.state))}
                              </div>
                              <p class="whitespace-pre-wrap">{comment.body}</p>
                              <Show when={comment.body}>
                                <Button
                                  size="small"
                                  variant="ghost"
                                  onClick={() =>
                                    chat({
                                      url: comment.url,
                                      text: `@${comment.author?.login ?? "?"}\n${comment.body}`,
                                    })
                                  }
                                >
                                  {language.t("pr.agent")}
                                </Button>
                              </Show>
                              <For each={item.change?.reviews.find((entry) => entry === comment)?.notes}>
                                {(note) => {
                                  const text = `${note.path}${note.line ? `:${note.line}` : ""} · @${note.author?.login ?? "?"}\n${note.body}`

                                  return (
                                    <div class="my-2 border-s-2 border-v2-border-border-base ps-3">
                                      <p class="whitespace-pre-wrap">{text}</p>
                                      <div class={row}>
                                        <Show
                                          when={
                                            item.viewerCanComment &&
                                            Number.isSafeInteger(Number(note.root)) &&
                                            Number(note.root) > 0
                                          }
                                        >
                                          <Button
                                            size="small"
                                            variant="neutral"
                                            onClick={() => manage({ action: "reply", id: Number(note.root), text })}
                                          >
                                            {language.t("pr.reply")}
                                          </Button>
                                        </Show>
                                        <Button
                                          size="small"
                                          variant="ghost"
                                          onClick={() => chat({ url: note.url, text })}
                                        >
                                          {language.t("pr.agent")}
                                        </Button>
                                      </div>
                                    </div>
                                  )
                                }}
                              </For>
                            </section>
                          )}
                        </For>
                      </section>
                    </Show>
                  </Show>
                </article>
              )}
            </Show>
          </Show>
        </Show>
      </div>
    </>
  )
}
