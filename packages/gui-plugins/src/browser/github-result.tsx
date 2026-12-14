import { For, Show, createMemo, createSignal, onCleanup } from "solid-js"
import { createKeyed, createLatest, usePlugin, type MountedSession, type SessionScreen } from "@opencode/plugin/gui"
import { Button } from "@opencode/ui/button"
import { GitHubCheckout } from "./ipc"
import { linkedPullRequests } from "./github-pr"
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
  github: { refresh: () => { url: string } | undefined; reload: (url: string) => void }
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
        select={(url) =>
          selected.update((draft) => {
            if (url) draft.selected[id] = url
            else draft.selected[id] = ""
          })
        }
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
      <div class="flex flex-wrap items-center gap-2 py-1 text-[13px] text-v2-text-text-muted">
        <Show when={github.current()} keyed>
          {(url) => (
            <Show when={props.github.refresh()?.url === url ? props.github.refresh() : url} keyed>
              <Summary url={url} session={props.session} />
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

function Summary(props: { session: MountedSession; url: string }) {
  const ctx = usePlugin<typeof definition>()
  const local = useCheckout(() => props.session)
  const [expired, setExpired] = createSignal(false)

  const result = createLatest(
    () => target(props.url),
    async (item, signal) => {
      const detail = await details(item, signal)

      return { head: detail.head, ci: await checks(detail, signal) }
    },
  )

  createKeyed(
    () => result.latest?.ci.time,
    () => {
      const timer = setTimeout(() => setExpired(true), 300000)
      onCleanup(() => clearTimeout(timer))
    },
  )

  return (
    <>
      <span dir="ltr">
        GitHub CI · {target(props.url)?.repo} #{target(props.url)?.number}
      </span>
      <Show
        when={!result.error && result.latest}
        fallback={result.error ? ctx.t(`github.${problem(result.error)}`) : ctx.t("common.loading")}
      >
        {(value) => (
          <>
            <span>{ctx.t(`github.${value().ci.state}`)}</span>
            <span>{new Date(value().ci.time).toLocaleTimeString(ctx.locale.locale())}</span>
            <Show when={expired() || (local.latest?.sha && local.latest.sha !== value().head?.sha)}>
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
    (checkout, signal) => candidates(checkout.repositories, checkout.branch, signal),
  )

  const info = createLatest(selected, details)

  const choices = createMemo(() => {
    const rows = new Map(props.choices.map((row) => [row.url, row.label]))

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
    <ctx.ui.Dialog title={ctx.t("github.title")} size="x-large">
      <div
        data-scrollable
        class="flex max-h-[70vh] min-w-0 flex-col gap-3 overflow-y-auto text-[13px] leading-5 [overflow-wrap:anywhere] [&>*]:shrink-0"
      >
        <div>
          <strong>{current()?.title}</strong> · <bdi>{props.session.directory}</bdi>
        </div>
        <form
          class="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            choose(address())
          }}
        >
          <input
            class="min-w-0 flex-1 rounded-md border border-v2-border-border-base px-2"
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
          <div class="flex flex-wrap items-center gap-2">
            <bdi>
              {local.latest?.repositories.join(", ")} · {local.latest?.branch}
            </bdi>
            <Button size="small" disabled={found.loading} onClick={() => setSearch(search() + 1)}>
              {ctx.t("github.search")}
            </Button>
          </div>
        </Show>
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
          <strong>{ctx.t("github.choose")}</strong>
          <For each={choices()}>
            {([url, title]) => (
              <button
                type="button"
                class="rounded-md px-2 py-1 text-start hover:bg-v2-overlay-simple-overlay-hover"
                onClick={() => choose(url)}
              >
                <bdi>{url.replace("https://github.com/", "")}</bdi> {title}
              </button>
            )}
          </For>
        </Show>
        <Show when={props.saved() ?? props.initial}>
          {(url) => (
            <div class="flex flex-wrap items-center gap-2">
              <bdi>{url()}</bdi>
              <Button size="small" variant="neutral" onClick={() => props.select()}>
                {ctx.t("github.unlink")}
              </Button>
            </div>
          )}
        </Show>
        <Show when={info.error}>
          <p role="alert">{ctx.t(`github.${problem(info.error)}`)}</p>
        </Show>
        <Show when={selected() && !info.loading && !info.error && info.latest} keyed>
          {(detail) => (
            <>
              <strong>
                #{detail.item.number} · {detail.info.title}
              </strong>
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
              <Show when={detail.head}>
                <Review detail={detail} sha={local.latest?.sha} send={current()?.parentID ? undefined : send} />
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

function Review(props: { detail: Details; sha?: string; send?: Send }) {
  const ctx = usePlugin<typeof definition>()
  const ci = createLatest(() => props.detail, checks)
  const notes = createLatest(() => props.detail, reviews)

  return (
    <>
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
              <p>
                {row.name} · {ctx.t(`github.${row.state}`)}
              </p>
            }
          >
            <FindingRow row={row} send={props.send} />
            <Show when={row.id}>
              {(id) => <Errors repo={props.detail.item.repo} id={id()} row={row} send={props.send} />}
            </Show>
          </Show>
        )}
      </For>
      <strong>{ctx.t("github.review")}</strong>
      <Show when={notes.error}>
        <p role="alert">{ctx.t(`github.${problem(notes.error)}`)}</p>
      </Show>
      <Show when={notes.latest?.length === 0}>{ctx.t("github.noReviews")}</Show>
      <For each={notes.latest}>{(row) => <FindingRow row={row} send={props.send} />}</For>
    </>
  )
}

function Errors(props: { repo: string; id: number; row: Finding; send?: Send }) {
  const ctx = usePlugin<typeof definition>()

  const rows = createLatest(
    () => props.id,
    (id, signal) => annotations(props.repo, id, signal),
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
