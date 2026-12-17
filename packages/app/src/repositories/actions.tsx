import type { RepositoryInput, RepositoryOutput } from "@opencode/plugin/gui/builtin"
import { Button } from "@opencode/ui/button"
import { Icon } from "@opencode/ui/icon"
import { useQuery } from "@tanstack/solid-query"
import { createMemo, createSignal, For, Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { Chat } from "./work-chat"
import { createOperation } from "./work-machine"
import type { Project, Target } from "./work"

const row = "flex flex-wrap items-center gap-2"

const block = "flex flex-col gap-3 rounded-xl border border-v2-border-border-base p-4"

const field = "min-w-0 max-w-full rounded-md border border-v2-border-border-base bg-transparent p-2"

const states = {
  success: "pr.success",
  failure: "automations.note.failed",
  in_progress: "session.work.task.in_progress",
  queued: "session.work.task.pending",
  cancelled: "session.work.task.cancelled",
  skipped: "pr.skipped",
  timed_out: "pr.timeout",
  action_required: "pr.required",
} as const

const outcomes = {
  ...states,
  completed: "session.child.status.succeeded",
  error: "automations.note.failed",
  startup_failure: "automations.note.failed",
  pending: "session.work.task.pending",
  waiting: "session.work.task.pending",
  requested: "session.work.task.pending",
  stale: "pr.timeout",
  neutral: "automations.status.done",
} as const

export function Check(props: { value: string }) {
  const index = props.value.lastIndexOf(": ")

  return (
    <span class={row}>
      <Status value={props.value.slice(index + 2).toLowerCase()} />
      <code>{props.value.slice(0, index)}</code>
    </span>
  )
}

export function running(value: string) {
  return ["in_progress", "pending", "queued", "waiting", "requested"].includes(value.toLowerCase())
}

export function Status(props: { value: string; badge?: boolean }) {
  const language = useLanguage()
  const state = () => Object.keys(outcomes).find((key): key is keyof typeof outcomes => key === props.value)
  const failed = () => ["failure", "error", "startup_failure", "timed_out"].includes(props.value)

  return (
    <span
      class="inline-flex items-center gap-1"
      classList={{
        "text-v2-state-fg-success": props.value === "success",
        "text-v2-state-fg-danger": failed(),
        "text-v2-state-fg-warning": running(props.value) || props.value === "action_required",
        "h-6 rounded-md px-2": props.badge || running(props.value),
        "bg-v2-state-fg-warning/10": running(props.value),
        "bg-v2-state-fg-success/10": props.badge && props.value === "success",
        "bg-v2-state-fg-danger/10": props.badge && failed(),
      }}
    >
      <Icon name={props.value === "success" ? "circle-check" : (failed() && "circle-x") || "clock"} size="small" />
      {state() ? language.t(outcomes[state()!]) : props.value}
    </span>
  )
}

export function Actions(props: {
  target: Target
  login: string
  projects: Project[]
  select: (target: Target) => void
  run: (r: RepositoryInput["request"], signal: AbortSignal) => Promise<RepositoryOutput>
}) {
  const language = useLanguage()
  const platform = usePlatform()
  const name = props.target.name
  const [branch, setBranch] = createSignal(props.target.branch ?? "")
  const [filter, setFilter] = createSignal({ branch: branch(), state: "", page: 1 })
  const [job, inspect] = createSignal<number>()
  const [selection, select] = createSignal("")
  const [excerpt, share] = createSignal("")
  const [confirm, ask] = createSignal(false)
  const [message, notify] = createSignal<RepositoryOutput["status"]>()
  const operation = createOperation()

  const request = (): RepositoryInput["request"] =>
    props.target.run ? { action: "jobs", id: props.target.run } : { action: "runs", ...filter() }

  const options = (input: RepositoryInput["request"]) => ({
    queryKey: ["repository-access", "github.com", "actions", props.login, name, input],
    queryFn: ({ signal }: { signal: AbortSignal }) => props.run(input, signal),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

  const result = useQuery(() => ({
    ...options(request()),
    refetchInterval: (query) => {
      const data = query.state.data

      if (query.state.status === "error" || excerpt()) return false

      if (data?.status === "jobs" && running(data.run.status)) return 15000

      return data?.status === "runs" && data.items.some((run) => running(run.status)) ? 15000 : false
    },
  }))

  const current = () => (result.data?.status === "jobs" ? result.data.run : undefined)

  const jobs = () => (result.data?.status === "jobs" ? result.data.items : [])
  const selected = () => jobs().find((entry) => entry.id === props.target.job)
  const inspected = () => jobs().find((entry) => entry.id === job())
  const queued = () => ["queued", "waiting", "pending", "requested"].includes(inspected()?.status ?? "")

  // GitHub may return 404 until a job finishes. Fetch a fresh log when its status changes.
  const log = useQuery(() => {
    const entry = inspected()
    const request = options({ action: "log", id: entry?.id ?? 1 })

    return {
      ...request,
      enabled: !!entry && !queued() && !excerpt(),
      queryKey: [...request.queryKey, entry?.status],
    }
  })

  const logMessage = () => {
    if (log.isFetching) return language.t("common.loading")

    if (log.data?.status === "limited") return language.t("repositories.limited")

    if (log.data?.status === "expired") return language.t("provider.connect.command.expired")

    if (running(inspected()?.status ?? "")) return language.t("actions.waitLog")

    return language.t("pr.noLogs")
  }

  const url = () => `https://github.com/${name}/actions/runs/${current()?.id}`

  const open = (run?: number) => props.select({ ...props.target, branch: filter().branch, run, job: undefined })

  const duration = (start?: string | null, end?: string | null) => {
    if (!start) return
    const seconds = Math.floor(((end ? Date.parse(end) : result.dataUpdatedAt) - Date.parse(start)) / 1000)

    if (!Number.isFinite(seconds) || seconds < 0) return
    const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]

    return parts
      .slice(seconds < 3600 ? 1 : 0)
      .map((part) => String(part).padStart(2, "0"))
      .join(":")
  }

  return (
    <div class="flex flex-col gap-4">
      <div class={row}>
        <Button
          variant="ghost"
          disabled={operation.pending()}
          onClick={() =>
            excerpt()
              ? share("")
              : props.target.run
                ? open()
                : props.select({ name, kind: "changes", number: props.target.number })
          }
        >
          <Icon name="arrow-left" />
          {props.target.run
            ? `Actions${excerpt() ? ` #${current()?.id}` : ""}`
            : props.target.number
              ? `PR #${props.target.number}`
              : language.t("repositories.pulls")}
        </Button>
        <Show when={!excerpt()}>
          <Button
            class="ms-auto"
            variant="ghost"
            disabled={result.isFetching || operation.pending()}
            onClick={() => void result.refetch()}
          >
            {language.t("repositories.refresh")}
          </Button>
        </Show>
      </div>
      <Show
        when={!excerpt()}
        fallback={
          <Chat
            target={props.target}
            login={props.login}
            projects={props.projects}
            run={props.run}
            url={`${url()}/job/${job()}`}
            excerpt={excerpt()}
          />
        }
      >
        <Show when={!props.target.run}>
          <form
            class={`${block} bg-v2-background-bg-layer-01`}
            onSubmit={(e) => {
              e.preventDefault()
              setFilter({ ...filter(), branch: branch().trim(), page: 1 })
            }}
          >
            <h2 class="text-14-medium">Actions · {name}</h2>
            <div class={row}>
              <input
                class={`${field} flex-1`}
                type="search"
                maxlength={256}
                placeholder={language.t("navigation.layout.item.branch")}
                aria-label={language.t("navigation.layout.item.branch")}
                value={branch()}
                onInput={(e) => setBranch(e.currentTarget.value)}
              />
              <select
                class={field}
                aria-label={language.t("sidebar.view.filter.status")}
                onChange={(e) => setFilter({ state: e.currentTarget.value, branch: branch().trim(), page: 1 })}
              >
                <option value="">{language.t("navigation.setting.show.all")}</option>
                <For each={Object.entries(states)}>
                  {([value, key]) => (
                    <option value={value} selected={filter().state === value}>
                      {language.t(key)}
                    </option>
                  )}
                </For>
              </select>
              <Button type="submit">{language.t("common.search.placeholder")}</Button>
            </div>
          </form>
        </Show>
        <Show when={result.isPending}>{language.t("common.loading")}</Show>
        <Show when={result.isError || (result.data && !["runs", "jobs"].includes(result.data.status))}>
          <p role="alert">
            {language.t(result.data?.status === "limited" ? "repositories.limited" : "repositories.unavailable")}
          </p>
        </Show>
        <Show when={result.data?.status === "runs" && result.data}>
          {(data) => (
            <>
              <div class="divide-y divide-v2-border-border-base">
                <For each={data().items} fallback={<p>{language.t("session.search.noResults")}</p>}>
                  {(run) => (
                    <button
                      class="flex w-full flex-wrap items-center gap-3 text-start py-3 hover:bg-v2-overlay-simple-overlay-hover"
                      classList={{ "bg-v2-state-fg-warning/10": running(run.status) }}
                      onClick={() => open(run.id)}
                    >
                      <Status value={run.conclusion ?? run.status} />
                      <span class="min-w-0 flex-[1_1_15rem]">
                        <b class="block text-13-medium">
                          {run.display_title || run.name} #{run.run_number ?? run.id}
                        </b>
                        <span class="block text-12-regular">
                          {[run.name, run.event, run.actor && `@${run.actor.login}`].filter(Boolean).join(" · ")}
                        </span>
                        <span class="text-12-regular text-v2-text-text-muted">
                          {run.head_branch} · {run.head_sha.slice(0, 7)} ·{" "}
                          {new Date(run.created_at).toLocaleString(language.intl())}
                        </span>
                      </span>
                      <span class="font-mono text-12-regular" title={language.t("actions.duration")}>
                        {duration(run.run_started_at, run.conclusion ? run.updated_at : undefined)}
                      </span>
                      <Icon name="chevron-right" />
                    </button>
                  )}
                </For>
              </div>
              <div class={row}>
                <Show when={filter().page > 1}>
                  <Button onClick={() => setFilter({ ...filter(), page: filter().page - 1 })}>
                    {language.t("lab.previous")}
                  </Button>
                </Show>
                <Show when={data().more}>
                  <Button onClick={() => setFilter({ ...filter(), page: filter().page + 1 })}>
                    {language.t("lab.next")}
                  </Button>
                </Show>
              </div>
            </>
          )}
        </Show>
        <Show when={current()} keyed>
          {(run) => (
            <>
              <section class={block}>
                <button
                  class="flex items-center gap-2 text-start text-14-medium hover:underline"
                  onClick={() => platform.openExternal(url())}
                >
                  {run.display_title || run.name} #{run.run_number ?? run.id}
                  <Icon name="arrow-up-right" />
                </button>
                <div class={row}>
                  <Status value={run.conclusion ?? run.status} />
                  <span>{run.name}</span>
                  <span>{run.event}</span>
                  <Show when={run.triggering_actor ?? run.actor}>{(actor) => <bdi>@{actor().login}</bdi>}</Show>
                  <code>
                    {run.head_branch} · {run.head_sha.slice(0, 12)}
                  </code>
                </div>
                <div
                  class={`${row} border-t border-v2-border-border-muted pt-3 text-12-regular text-v2-text-text-muted`}
                >
                  <span>{language.t("actions.attempt", { number: run.run_attempt })}</span>
                  <time dateTime={run.created_at}>
                    {new Date(run.run_started_at ?? run.created_at).toLocaleString(language.intl())}
                  </time>
                  <Show when={duration(run.run_started_at, run.conclusion ? run.updated_at : undefined)}>
                    {(elapsed) => (
                      <span>
                        {language.t("actions.duration")}: <bdi>{elapsed()}</bdi>
                      </span>
                    )}
                  </Show>
                  <Show when={run.path}>{(path) => <code dir="ltr">{path()}</code>}</Show>
                </div>
                <Show
                  when={
                    result.data?.status === "jobs" &&
                    result.data.write &&
                    run.conclusion === "failure" &&
                    message() !== "queued"
                  }
                >
                  <Show
                    when={confirm()}
                    fallback={
                      <Button class="self-start" onClick={() => ask(true)}>
                        {language.t("pr.rerun")}
                      </Button>
                    }
                  >
                    <p>
                      @{props.login} · {name} · {run.name} #{run.id} · {run.head_sha}
                    </p>
                    <div class={row}>
                      <Button
                        disabled={operation.pending()}
                        onClick={() =>
                          operation.run(
                            (signal) =>
                              props.run(
                                { action: "rerun", id: run.id, sha: run.head_sha, attempt: run.run_attempt },
                                signal,
                              ),
                            (value) => {
                              notify(value.status)
                              ask(false)
                            },
                          )
                        }
                      >
                        {language.t("pr.rerun")}
                      </Button>
                      <Button variant="ghost" disabled={operation.pending()} onClick={() => ask(false)}>
                        {language.t("common.cancel")}
                      </Button>
                    </div>
                  </Show>
                </Show>
                <Show when={message() || operation.failed()}>
                  <p role="status">
                    {message() === "queued"
                      ? language.t("pr.queued")
                      : language.t(message() === "stale" ? "pr.stale" : "pr.failed")}
                  </p>
                </Show>
              </section>
              <Show when={result.data?.status === "jobs" && result.data}>
                {(data) => (
                  <>
                    <nav class="flex flex-wrap items-center gap-2" aria-label={language.t("actions.jobs")}>
                      <Button
                        variant={selected() ? "ghost" : "neutral"}
                        aria-pressed={!selected()}
                        onClick={() => selected() && props.select({ ...props.target, job: undefined })}
                      >
                        {language.t("actions.jobs")}{" "}
                        {data().items.filter((entry) => entry.status === "completed").length}/{data().items.length}
                      </Button>
                      <For each={data().items}>
                        {(entry) => (
                          <button
                            class="flex max-w-full items-center gap-2 rounded-md border border-v2-border-border-muted px-2 py-1 text-start aria-pressed:bg-v2-overlay-simple-overlay-hover"
                            aria-pressed={selected()?.id === entry.id}
                            onClick={() =>
                              selected()?.id !== entry.id && props.select({ ...props.target, job: entry.id })
                            }
                          >
                            <Status value={entry.conclusion ?? entry.status} />
                            <span class="min-w-0 truncate" title={entry.name}>
                              {entry.name}
                            </span>
                          </button>
                        )}
                      </For>
                    </nav>
                    <For
                      each={data().items.filter((entry) => !selected() || selected()?.id === entry.id)}
                      fallback={<p>{language.t("session.search.noResults")}</p>}
                    >
                      {(entry) => (
                        <section class={block}>
                          <div class={row}>
                            <Status value={entry.conclusion ?? entry.status} />
                            <h3 class="text-14-medium">
                              <button
                                class="flex items-center gap-1 text-start hover:underline"
                                onClick={() => platform.openExternal(`${url()}/job/${entry.id}`)}
                              >
                                {entry.name} <Icon name="arrow-up-right" size="small" />
                              </button>
                            </h3>
                            <span class="font-mono text-12-regular" title={language.t("actions.duration")}>
                              {duration(entry.started_at, entry.completed_at)}
                            </span>
                            <Button
                              class="ms-auto"
                              variant="neutral"
                              aria-expanded={job() === entry.id}
                              onClick={() => {
                                select("")
                                inspect(job() === entry.id ? undefined : entry.id)
                              }}
                            >
                              {language.t("pr.logs")}
                            </Button>
                          </div>
                          <div class={`${row} text-12-regular text-v2-text-text-muted`}>
                            <Show when={entry.started_at}>
                              {(start) => (
                                <time dateTime={start()}>{new Date(start()).toLocaleString(language.intl())}</time>
                              )}
                            </Show>
                            <bdi>{entry.runner_name}</bdi>
                            <For each={entry.labels}>{(label) => <code>{label}</code>}</For>
                          </div>
                          <div class="divide-y divide-v2-border-border-muted">
                            <For each={entry.steps}>
                              {(step) => (
                                <div
                                  class={`${row} py-2`}
                                  classList={{
                                    "bg-v2-state-fg-warning/10": step.status === "in_progress",
                                    "bg-v2-state-fg-danger/10": step.conclusion === "failure",
                                  }}
                                >
                                  <span class="w-5 text-end text-12-regular text-v2-text-text-muted">
                                    {step.number}
                                  </span>
                                  <Status value={step.conclusion ?? step.status} />
                                  <span class="min-w-0 flex-[1_1_10rem]">{step.name}</span>
                                  <span
                                    dir="ltr"
                                    class="ms-auto font-mono text-12-regular"
                                    title={language.t("actions.duration")}
                                  >
                                    {duration(step.started_at, step.completed_at)}
                                  </span>
                                </div>
                              )}
                            </For>
                          </div>
                          <Show when={job() === entry.id}>
                            <Show
                              when={log.data?.status === "log" && log.data.text.trim() && log.data.text}
                              fallback={
                                <div class={row}>
                                  <p role="status" class="min-w-0 flex-[1_1_14rem]">
                                    {logMessage()}
                                  </p>
                                  <Button
                                    variant="neutral"
                                    disabled={log.isFetching || result.isFetching}
                                    onClick={() => (queued() ? void result.refetch() : void log.refetch())}
                                  >
                                    {language.t("common.retry")}
                                  </Button>
                                  <Button
                                    variant="neutral"
                                    onClick={() => platform.openExternal(`${url()}/job/${entry.id}`)}
                                  >
                                    GitHub <Icon name="arrow-up-right" size="small" />
                                  </Button>
                                </div>
                              }
                            >
                              {(text) => (
                                <>
                                  <JobLog
                                    text={text()}
                                    select={(line, value) =>
                                      select(value.trim() ? `${entry.name} · ${run.head_sha} · L${line}\n${value}` : "")
                                    }
                                  />
                                  <Button class="self-start" disabled={!selection()} onClick={() => share(selection())}>
                                    {language.t("pr.agent")}
                                  </Button>
                                </>
                              )}
                            </Show>
                          </Show>
                        </section>
                      )}
                    </For>
                  </>
                )}
              </Show>
            </>
          )}
        </Show>
      </Show>
    </div>
  )
}

function JobLog(props: { text: string; select: (line: number, value: string) => void }) {
  const language = useLanguage()
  const [query, search] = createSignal("")
  const [index, move] = createSignal(0)
  let log!: HTMLTextAreaElement

  const matches = createMemo(() => {
    const term = query()

    if (!term) return []
    const pattern = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi")

    return Array.from(props.text.matchAll(pattern), (match) => match.index)
  })

  function find(delta: number) {
    const list = matches()

    if (!list.length) return
    const next = (index() + delta + list.length) % list.length
    const start = list[next]
    move(next)
    log.focus()
    log.setSelectionRange(start, start + query().length)
    log.scrollTop =
      (log.value.slice(0, start).split("\n").length - 1) * Number.parseFloat(getComputedStyle(log).lineHeight) -
      log.clientHeight / 2
  }

  return (
    <>
      <form
        class={row}
        onSubmit={(event) => {
          event.preventDefault()
          find(1)
        }}
      >
        <input
          type="search"
          class={`${field} flex-1`}
          placeholder={language.t("common.search.placeholder")}
          aria-label={`${language.t("common.search.placeholder")} · ${language.t("pr.logs")}`}
          onInput={(event) => {
            search(event.currentTarget.value)
            move(-1)
          }}
        />
        <Show when={query()}>
          <span role="status">
            {matches().length ? `${index() + 1}/${matches().length}` : language.t("session.search.noResults")}
          </span>
        </Show>
        <Button type="button" disabled={!matches().length} onClick={() => find(index() < 0 ? 0 : -1)}>
          {language.t("lab.previous")}
        </Button>
        <Button type="submit" disabled={!matches().length}>
          {language.t("lab.next")}
        </Button>
      </form>
      <label class="flex flex-col gap-2">
        {language.t("pr.select")}
        <textarea
          ref={log}
          readonly
          wrap="off"
          class={`${field} h-64 font-mono text-12-regular leading-5`}
          dir="ltr"
          value={props.text}
          onSelect={(event) => {
            const el = event.currentTarget
            props.select(
              el.value.slice(0, el.selectionStart).split("\n").length,
              el.value.slice(el.selectionStart, el.selectionEnd),
            )
          }}
        />
      </label>
    </>
  )
}
