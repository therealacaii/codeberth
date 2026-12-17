import { For, Show, createMemo, createSignal, onCleanup } from "solid-js"
import { createKeyed, createLatest, usePlugin, type MountedSession, type SessionScreen } from "@opencode/plugin/gui"
import { Button } from "@opencode/ui/button"
import { Icon } from "@opencode/ui/icon"
import { BuiltinSessionCI } from "@opencode/plugin/gui/builtin"
import { GitHubCheckout } from "./ipc"
import { linkedPullRequests, PublicGitHubLimit, type GitHubLimit } from "./github-pr"
import { cachedSessionLinks } from "./session-links"
import {
  annotations,
  candidates,
  checks,
  details,
  link,
  problem,
  reviews,
  target,
  type Details,
  type Finding,
} from "./github-review"
import type definition from "./index"

export type GitHubProps = {
  session: MountedSession
  screen: SessionScreen
  github: { refresh: () => { url: string } | undefined; reload: (url: string) => void; limit: GitHubLimit }
}

export function useGitHub(props: GitHubProps) {
  const ctx = usePlugin<typeof definition>()
  const selected = ctx.stores.pullRequests
  const key = () => JSON.stringify([props.session.key, props.session.directory])
  const links = createMemo(() => linkedPullRequests(cachedSessionLinks(ctx.stores.links.value, props.session.key)))
  const saved = () => selected.value.selected[key()]
  const current = () => (saved() ?? (links().length === 1 ? links()[0].url : undefined)) || undefined

  const open = () => {
    const session = props.session
    const screen = props.screen
    const id = key()
    const initial = current()
    const choices = links()
    ctx.dialogs.open((dialog) => (
      <GitHubDialog
        github={props.github}
        session={session}
        screen={screen}
        initial={initial}
        choices={choices}
        close={() => dialog.close()}
        select={(url) => {
          const previous = selected.value.selected[id] ?? initial

          if (previous && previous !== url) {
            ctx.stores.watches.update((draft) => {
              delete draft[JSON.stringify([session.key, previous])]
            })
          }

          selected.update((draft) => {
            if (url) draft.selected[id] = url
            else draft.selected[id] = ""
          })
        }}
        saved={() => selected.value.selected[id]}
      />
    ))
  }

  return { current, links, open }
}

function useCheckout(session: () => MountedSession) {
  const ctx = usePlugin<typeof definition>()
  const ipc = ctx.use(GitHubCheckout)

  return createLatest(
    () => {
      const client = ipc()

      if (client.status === "active" && session().server.local)
        return { api: client.value, directory: session().directory }
    },
    (input, signal) => input.api.read({ directory: input.directory }, { signal }),
  )
}

export default function GitHubResult(props: GitHubProps) {
  const ctx = usePlugin<typeof definition>()
  const github = useGitHub(props)

  return (
    <Show when={github.current() || github.links().length > 1}>
      <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 py-1 text-[13px] text-v2-text-text-muted">
        <Show when={github.current()} keyed>
          {(url) => (
            <Show when={props.github.refresh()?.url === url ? props.github.refresh() : url} keyed>
              <Summary url={url} session={props.session} limit={props.github.limit} />
            </Show>
          )}
        </Show>
        <Button size="small" variant="neutral" onClick={github.open}>
          {ctx.t(github.current() ? "github.review" : "github.choose")}
        </Button>
      </div>
    </Show>
  )
}

function Summary(props: { session: MountedSession; url: string; limit: GitHubLimit }) {
  const ctx = usePlugin<typeof definition>()
  const local = useCheckout(() => props.session)
  const [expired, setExpired] = createSignal(false)
  const watches = ctx.stores.watches
  const key = () => JSON.stringify([props.session.key, props.url])

  const result = createLatest(
    () => target(props.url),
    async (item, signal) => {
      const detail = await details(item, signal, props.limit)

      const ci = await checks(detail, signal, props.limit)

      return { head: detail.head, ci, url: link(item) }
    },
  )

  const stale = () => expired() || (local.latest?.sha && local.latest.sha !== result.latest?.head?.sha)
  ctx.add(BuiltinSessionCI, () => ({
    server: props.session.server.id,
    session: props.session.id,
    directory: props.session.directory,
    failure:
      !result.error &&
      result.latest?.head?.sha &&
      !result.latest.ci.error &&
      result.latest.ci.state === "failed" &&
      !stale()
        ? target(props.url)?.number
        : undefined,
  }))

  createKeyed(
    () => result.latest?.ci.time,
    () => {
      setExpired(false)
      const timer = setTimeout(() => setExpired(true), 300000)
      onCleanup(() => clearTimeout(timer))
    },
  )

  createKeyed(
    () => watches.value[key()]?.status === "" && !result.error && result.latest,
    (resultValue) => {
      const url = props.url

      if (resultValue.url !== url || resultValue.ci.error) return
      const state = resultValue.ci.state
      const id = key()
      const status = `${resultValue.head?.sha}:${state}`

      watches.update((draft) => {
        if (draft[id]?.status === "") draft[id].status = status
      })
    },
  )

  return (
    <>
      <span dir="ltr" class="min-w-0 [overflow-wrap:anywhere]">
        GitHub CI · {target(props.url)?.repo} #{target(props.url)?.number}
      </span>
      <Show
        when={!result.error && result.latest}
        fallback={result.error ? ctx.t(`github.${problem(result.error)}`) : ctx.t("common.loading")}
      >
        {(value) => (
          <>
            <span
              classList={{
                "text-v2-state-fg-danger": !stale() && value().ci.state === "failed",
                "text-v2-state-fg-success": !stale() && value().ci.state === "passed",
              }}
            >
              {ctx.t(`github.${value().ci.state}`)}
            </span>
            <span>{new Date(value().ci.time).toLocaleString(ctx.locale.locale())}</span>
            <Show when={stale()}>
              <strong>{ctx.t("github.stale")}</strong>
            </Show>
          </>
        )}
      </Show>
    </>
  )
}

function GitHubDialog(
  props: GitHubProps & {
    initial?: string
    choices: readonly { url: string; label?: string }[]
    close: () => void
    saved: () => string | undefined
    select: (url?: string) => void
  },
) {
  const ctx = usePlugin<typeof definition>()
  const local = useCheckout(() => props.session)
  const [address, setAddress] = createSignal(props.initial ?? "")
  const [selected, setSelected] = createSignal(target(address()))
  const [search, setSearch] = createSignal(0)
  const [invalid, setInvalid] = createSignal(false)

  const found = createLatest(
    () => (search() && local.latest ? { ...local.latest } : undefined),
    (checkout, signal) => candidates(checkout.repositories, checkout.branch, signal, props.github.limit),
  )

  const info = createLatest(selected, (item, signal) => details(item, signal, props.github.limit))
  const saved = () => props.saved() ?? props.initial

  const choices = createMemo(() => {
    const rows = new Map(props.choices.map((row) => [row.url, row.label]))
    const url = saved()

    if (url && !rows.has(url)) rows.set(url, undefined)

    if (!found.loading) found.latest?.found.forEach((title, url) => rows.set(url, title))

    return [...rows]
  })

  const choose = (url: string) => {
    const item = target(url)
    setInvalid(!item)
    setSelected(item)

    if (!item) return
    setAddress(link(item))

    if (link(item) === (props.saved() ?? props.initial)) props.github.reload(link(item))
  }

  const current = () => props.session.server.data.session.get(props.session.id)

  const send = (finding: Finding) => {
    if (ctx.sessions.current()?.visit !== props.session.visit || current()?.parentID) return
    props.screen.composer.insert(`${props.screen.composer.text() ? "\n\n" : ""}${findingText(finding)}`)
    props.close()
  }

  return (
    <ctx.ui.Dialog title={ctx.t("github.title")} size="fit">
      <div class="flex min-w-0 flex-col gap-3 text-13-regular [overflow-wrap:anywhere] [&_[role=alert]]:rounded-lg [&_[role=alert]]:bg-v2-state-fg-danger/10 [&_[role=alert]]:p-3 [&_[role=alert]]:text-v2-state-fg-danger">
        <section class="flex min-w-0 flex-col gap-3 rounded-xl border border-v2-border-border-base bg-v2-background-bg-layer-01 p-3">
          <div class="flex items-center gap-2">
            <Icon name="github" size="large" class="shrink-0" />
            <div class="min-w-0">
              <h3 class="text-14-medium">{current()?.title}</h3>
              <bdi
                dir="ltr"
                title={props.session.directory}
                class="block truncate text-12-regular text-v2-text-text-muted"
              >
                {props.session.directory}
              </bdi>
            </div>
          </div>
          <form
            class="flex flex-wrap gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              choose(address())
            }}
          >
            <input
              class="min-w-0 flex-[1_1_15rem] rounded-md border border-v2-border-border-base bg-v2-background-bg-base px-2 py-1.5"
              dir="ltr"
              aria-label={ctx.t("github.url")}
              placeholder={ctx.t("github.url")}
              value={address()}
              onInput={(event) => {
                setAddress(event.currentTarget.value)
                setSelected(undefined)
                setInvalid(false)
              }}
            />
            <Button type="submit" variant="neutral">
              {ctx.t("github.load")}
            </Button>
          </form>
          <Show when={invalid()}>
            <p role="alert">{ctx.t("github.url")}</p>
          </Show>
          <Show
            when={local.latest?.branch && local.latest.repositories.length}
            fallback={
              <Show when={!local.loading}>
                <p>{ctx.t("github.noBranch")}</p>
              </Show>
            }
          >
            <div class="flex flex-wrap items-center gap-2 border-t border-v2-border-border-muted pt-3">
              <Icon name="branch" />
              <div class="min-w-0 flex-[1_1_10rem]">
                <bdi class="block text-13-medium">{local.latest?.repositories.join(", ")}</bdi>
                <code dir="ltr" class="text-12-regular text-v2-text-text-muted">
                  {local.latest?.branch}
                </code>
              </div>
              <Button size="small" variant="neutral" disabled={found.loading} onClick={() => setSearch(search() + 1)}>
                {ctx.t("github.search")}
              </Button>
            </div>
          </Show>
        </section>
        <Show when={found.loading || info.loading}>
          <p role="status">{ctx.t("common.loading")}</p>
        </Show>
        <Show when={found.error}>
          <p role="alert">{ctx.t(`github.${problem(found.error)}`)}</p>
        </Show>
        <Show when={!found.loading && found.latest?.error}>
          {(error) => <p role="alert">{ctx.t(`github.${error()}`)}</p>}
        </Show>
        <Show when={!found.loading && found.latest && !found.latest.error && !found.latest.found.size}>
          <p>{ctx.t("github.empty")}</p>
        </Show>
        <Show when={choices().length}>
          <section class="flex flex-col gap-2">
            <h3 class="text-13-medium">{ctx.t("github.choose")}</h3>
            <For each={choices()}>
              {([url, title]) => {
                const item = target(url)
                const active = () => !!item && address() === link(item)

                return (
                  <div
                    class="flex flex-wrap items-center gap-2 rounded-lg border p-2"
                    classList={{
                      "border-v2-border-border-focus bg-v2-background-bg-layer-01": active(),
                      "border-v2-border-border-base": !active(),
                    }}
                  >
                    <button
                      type="button"
                      aria-pressed={active()}
                      class="flex min-w-0 flex-[1_1_12rem] items-center gap-2 rounded-md p-1 text-start hover:bg-v2-overlay-simple-overlay-hover"
                      onClick={() => choose(url)}
                    >
                      <Icon name={active() ? "circle-check" : "branch"} />
                      <span class="min-w-0">
                        <bdi dir="ltr" class="block text-13-medium">
                          {item ? `${item.repo} #${item.number}` : url}
                        </bdi>
                        <Show when={title && title !== `PR #${item?.number}`}>
                          <span class="text-12-regular text-v2-text-text-muted">{title}</span>
                        </Show>
                      </span>
                    </button>
                    <Show when={url === saved()}>
                      <Button size="small" variant="neutral" onClick={() => props.select()}>
                        {ctx.t("github.unlink")}
                      </Button>
                    </Show>
                  </div>
                )
              }}
            </For>
          </section>
        </Show>
        <Show when={info.error}>
          <div role="alert" class="flex flex-wrap items-center gap-2">
            <Icon name="circle-x" />
            <span class="min-w-0 flex-1">
              {ctx.t(`github.${problem(info.error)}`)}
              <Show
                when={
                  info.error instanceof PublicGitHubLimit && info.error.reset > Date.now() && info.error.reset
                }
              >
                {(reset) => (
                  <span class="flex items-center gap-1 text-12-medium">
                    <Icon name="clock" size="small" />
                    <time dateTime={new Date(reset()).toISOString()}>
                      {new Date(reset()).toLocaleString(ctx.locale.locale())}
                    </time>
                  </span>
                )}
              </Show>
            </span>
            <Show when={selected()}>
              {(item) => (
                <Button variant="neutral" size="small" onClick={() => ctx.system.openExternal(link(item()))}>
                  GitHub <Icon name="arrow-up-right" size="small" />
                </Button>
              )}
            </Show>
          </div>
        </Show>
        <Show when={selected() && !info.loading && !info.error && info.latest} keyed>
          {(detail) => (
            <>
              <section class="flex flex-col gap-3 rounded-xl border border-v2-border-border-base p-3">
                <strong class="text-14-medium">
                  #{detail.item.number} · {detail.info.title}
                </strong>
                <Show when={detail.head && (props.saved() ?? props.initial) === link(detail.item)}>
                  {(_linked) => {
                    const key = JSON.stringify([props.session.key, link(detail.item)])
                    const watches = ctx.stores.watches

                    return (
                      <ctx.ui.Switch
                        label={`${ctx.t("settings.sites.permission.notifications")} · GitHub CI #${detail.item.number}`}
                        checked={watches.value[key] !== undefined}
                        onChange={(enabled) =>
                          watches.update((draft) => {
                            if (enabled)
                              draft[key] = {
                                server: props.session.server.id,
                                session: props.session.id,
                                url: link(detail.item),
                                status: "",
                              }
                            else delete draft[key]
                          })
                        }
                      />
                    )
                  }}
                </Show>
                <Show when={detail.head}>
                  {(head) => (
                    <bdi>
                      {head().repo?.full_name} · {head().ref} · {head().sha.slice(0, 8)}
                    </bdi>
                  )}
                </Show>
                <p data-scrollable class="max-h-32 overflow-auto whitespace-pre-wrap">
                  {detail.info.body}
                </p>
                <div class="flex flex-wrap gap-2">
                  <Show when={detail.head && props.saved() !== link(detail.item)}>
                    <Button variant="neutral" onClick={() => props.select(link(detail.item))}>
                      {ctx.t("github.link")}
                    </Button>
                  </Show>
                  <Button
                    variant="contrast"
                    onClick={() => {
                      ctx.layout.draft({
                        server: props.session.server.id,
                        directory: props.session.directory,
                        prompt: [link(detail.item), detail.info.title, detail.info.body].filter(Boolean).join("\n\n"),
                      })
                      props.close()
                    }}
                  >
                    {ctx.t("github.new")}
                  </Button>
                </div>
              </section>
              <Show when={detail.head}>
                <Review
                  limit={props.github.limit}
                  detail={detail}
                  sha={local.latest?.sha}
                  send={current()?.parentID ? undefined : send}
                />
              </Show>
            </>
          )}
        </Show>
      </div>
    </ctx.ui.Dialog>
  )
}

function findingText(row: Finding) {
  return [row.name, row.url, row.path && `${row.path}${row.line ? `:${row.line}` : ""}`, row.text]
    .filter(Boolean)
    .join("\n")
}

type Send = (finding: Finding) => void

function Review(props: { detail: Details; sha?: string; send?: Send; limit: GitHubLimit }) {
  const ctx = usePlugin<typeof definition>()

  const ci = createLatest(
    () => props.detail,
    (detail, signal) => checks(detail, signal, props.limit),
  )

  const notes = createLatest(
    () => props.detail,
    (detail, signal) => reviews(detail, signal, props.limit),
  )

  return (
    <>
      <section class="flex flex-col gap-2 rounded-xl border border-v2-border-border-base p-3">
        <strong>GitHub CI</strong>
        <Show when={props.sha && props.sha !== props.detail.head?.sha}>
          <p>{ctx.t("github.stale")}</p>
        </Show>
        <Show when={ci.loading || notes.loading}>{ctx.t("common.loading")}</Show>
        <Show when={ci.latest?.error}>{(error) => <p role="alert">{ctx.t(`github.${error()}`)}</p>}</Show>
        <Show when={ci.latest?.state === "none"}>{ctx.t("github.none")}</Show>
        <For each={ci.latest?.rows}>
          {(row) => (
            <Show
              when={row.state === "failed"}
              fallback={
                <p class="flex flex-wrap items-center justify-between gap-2">
                  <bdi>{row.name}</bdi>
                  <span
                    class="rounded-md px-2 py-1 text-12-medium"
                    classList={{
                      "bg-v2-state-fg-success/10 text-v2-state-fg-success": row.state === "passed",
                      "bg-v2-state-fg-warning/10 text-v2-state-fg-warning": row.state === "pending",
                    }}
                  >
                    {ctx.t(`github.${row.state}`)}
                  </span>
                </p>
              }
            >
              <FindingRow row={row} send={props.send} />
              <Show when={row.id}>
                {(id) => (
                  <Errors limit={props.limit} repo={props.detail.item.repo} id={id()} row={row} send={props.send} />
                )}
              </Show>
            </Show>
          )}
        </For>
      </section>
      <section class="flex flex-col gap-2 rounded-xl border border-v2-border-border-base p-3">
        <strong>{ctx.t("github.review")}</strong>
        <Show when={notes.error}>
          <p role="alert">{ctx.t(`github.${problem(notes.error)}`)}</p>
        </Show>
        <Show when={notes.latest?.length === 0}>{ctx.t("github.noReviews")}</Show>
        <For each={notes.latest}>{(row) => <FindingRow row={row} send={props.send} />}</For>
      </section>
    </>
  )
}

function Errors(props: { repo: string; id: number; row: Finding; send?: Send; limit: GitHubLimit }) {
  const ctx = usePlugin<typeof definition>()

  const rows = createLatest(
    () => props.id,
    (id, signal) => annotations(props.repo, id, signal, props.limit),
  )

  return (
    <>
      <Show when={rows.error}>
        <p role="alert">{ctx.t(`github.${problem(rows.error)}`)}</p>
      </Show>
      <For each={rows.latest}>
        {(note) => (
          <FindingRow
            row={{ ...props.row, path: note.path, line: note.start_line, text: note.message }}
            send={props.send}
          />
        )}
      </For>
    </>
  )
}

function FindingRow(props: { row: Finding; send?: Send }) {
  const ctx = usePlugin<typeof definition>()

  return (
    <div class="flex flex-col items-start gap-1 border-s-2 border-v2-border-border-base ps-3">
      <Show when={props.row.stale}>{ctx.t("github.stale")}</Show>
      <p data-scrollable class="max-h-40 w-full overflow-auto whitespace-pre-wrap">
        {findingText(props.row)}
      </p>
      <Show when={URL.parse(props.row.url)?.protocol === "https:"}>
        <Button size="small" variant="ghost" onClick={() => ctx.system.openExternal(props.row.url)}>
          {ctx.t("menu.openPage")}
        </Button>
      </Show>
      <Show when={props.send}>
        {(send) => (
          <Button variant="neutral" size="small" onClick={() => send()(props.row)}>
            {ctx.t("github.send")}
          </Button>
        )}
      </Show>
    </div>
  )
}
