import { Button } from "@opencode/ui/button"
import type { RepositoryInput, RepositoryOutput } from "@opencode/plugin/gui/builtin"
import { createSignal, For, Show, onMount } from "solid-js"
import { createStore } from "solid-js/store"
import { useLanguage } from "@/runtime/i18n/language"
import { createOperation } from "./work-machine"
import { Check } from "./actions"
import type { Detail } from "./work"

export type SelectedLines = { file: string; line: number; side: "LEFT" | "RIGHT"; text: string }

export type PullAction =
  | { action: "publish"; head?: string }
  | { action: "update" | "stop" | "restore" | "merge" | "ready" | "review" }
  | { action: "reply"; id: number; text: string }
  | { action: "line"; selection: SelectedLines }

const field = "min-w-0 w-full rounded-md border border-v2-border-border-base bg-transparent p-2"

const labels = {
  publish: "repositories.create",
  update: "common.edit",
  stop: "pr.stop",
  restore: "pr.restore",
  merge: "pr.merge",
  ready: "pr.ready",
  review: "pr.review",
  reply: "pr.reply",
  line: "session.quote.addComment",
} as const

export function PullForm(props: {
  action: PullAction
  item?: Detail
  login: string
  name: string
  run: (request: RepositoryInput["request"], signal: AbortSignal) => Promise<RepositoryOutput>
  close: (number?: number) => void
}) {
  const language = useLanguage()
  const action = props.action
  const item = props.item
  const change = item?.change
  const title = action.action === "publish" || action.action === "update"
  const operation = createOperation()
  const [error, setError] = createSignal<RepositoryOutput["status"]>()

  const [form, set] = createStore({
    title: title ? (item?.title ?? "") : "",
    body: title ? (item?.body ?? "") : "",
    base: "",
    head: action.action === "publish" ? (action.head ?? "") : "",
    draft: false,
    confirm: false,
  })

  const [event, choose] = createSignal<"COMMENT" | "APPROVE" | "REQUEST_CHANGES">("COMMENT")
  const label = () => language.t(labels[action.action])

  const failure = () => {
    if (error() === "stale") return language.t("pr.stale")

    if (error() === "denied") return language.t("repositories.noAccess")

    return language.t(error() === "limited" ? "repositories.limited" : "pr.failed")
  }

  const submit = () => {
    if (action.action === "update") return language.t("common.save")

    return action.action === "review" ? language.t("pr.submit") : label()
  }

  const request = (): RepositoryInput["request"] => {
    const content = { title: form.title.trim(), body: form.body }

    if (action.action === "publish")
      return { action: "publish", ...content, base: form.base.trim(), head: form.head.trim(), draft: form.draft }

    if (!item || !change) throw Error()
    const revision = { number: item.number, sha: change.sha, base: change.base }

    if (action.action === "line")
      return {
        action: "line",
        ...revision,
        file: action.selection.file,
        line: action.selection.line,
        side: action.selection.side,
        body: form.body,
      }

    if (action.action === "reply") return { action: "reply", ...revision, id: action.id, body: form.body }

    if (action.action === "review") return { action: "review", ...revision, event: event(), body: form.body }

    if (action.action === "update") return { action: "update", ...revision, ...content }

    return { action: action.action, ...revision }
  }

  const disabled = () =>
    operation.pending() ||
    error() === "stale" ||
    (title && !form.title.trim()) ||
    (action.action === "publish" &&
      (!form.head.trim() || !form.base.trim() || form.head.trim() === form.base.trim())) ||
    (action.action === "merge" && !form.confirm) ||
    ((action.action === "line" || action.action === "reply" || (action.action === "review" && event() !== "APPROVE")) &&
      !form.body.trim())

  let panel!: HTMLFormElement
  onMount(() => panel.scrollIntoView({ block: "start" }))

  return (
    <form
      ref={panel}
      class="my-3 rounded-xl border border-v2-border-border-base bg-v2-background-bg-layer-01 p-4"
      onSubmit={(e) => {
        e.preventDefault()

        if (disabled()) return
        setError(undefined)
        operation.run(
          (signal) => props.run(request(), signal),
          (response) => {
            if (response.status === "saved") return props.close(response.number)
            setError(response.status)
          },
        )
      }}
    >
      <fieldset class="flex min-w-0 flex-col gap-3" disabled={operation.pending()}>
        <h2 class="text-14-medium">{label()}</h2>
        <p>
          @{props.login} · {props.name} {item && `#${item.number} · ${item.title}`}
        </p>
        <Show when={change}>
          {(value) => (
            <code dir="ltr">
              {value().base} ← {value().head} · {value().sha}
            </code>
          )}
        </Show>
        <Show when={action.action === "publish"}>
          <div class="flex flex-wrap gap-3">
            <label class="min-w-0 flex-[1_1_10rem]">
              {language.t("pr.head")}
              <input
                class={field}
                required
                maxlength={256}
                value={form.head}
                onInput={(e) => set("head", e.currentTarget.value)}
              />
            </label>
            <label class="min-w-0 flex-[1_1_10rem]">
              {language.t("pr.base")}
              <input
                class={field}
                required
                maxlength={256}
                value={form.base}
                onInput={(e) => set("base", e.currentTarget.value)}
              />
            </label>
          </div>
          <label>
            <input type="checkbox" checked={form.draft} onChange={(e) => set("draft", e.currentTarget.checked)} />{" "}
            {language.t("work.drafting")}
          </label>
        </Show>
        <Show when={title}>
          <label>
            {language.t("pr.title")}
            <input
              class={field}
              required
              maxlength={256}
              value={form.title}
              onInput={(e) => set("title", e.currentTarget.value)}
            />
          </label>
        </Show>
        <Show when={action.action === "merge"}>
          <section class="flex flex-col gap-2 border-y border-v2-border-border-base py-3">
            <h3 class="text-13-medium">{language.t("repositories.checks")}</h3>
            <For each={change?.checks} fallback={<p>{language.t("pr.noChecks")}</p>}>
              {(check) => <Check value={check} />}
            </For>
            <Show when={item?.partial}>
              <p>{language.t("work.partial")}</p>
            </Show>
          </section>
          <label>
            <input type="checkbox" checked={form.confirm} onChange={(e) => set("confirm", e.currentTarget.checked)} />{" "}
            {language.t("pr.confirm", { branch: change?.base ?? "" })}
          </label>
        </Show>
        <Show when={action.action === "review"}>
          <div class="flex flex-wrap gap-3">
            <For each={["COMMENT", "APPROVE", "REQUEST_CHANGES"] as const}>
              {(value) => (
                <label>
                  <input
                    type="radio"
                    name="review"
                    disabled={value !== "COMMENT" && item?.author?.login === props.login}
                    checked={event() === value}
                    onChange={() => choose(value)}
                  />{" "}
                  {language.t(
                    (
                      {
                        COMMENT: "session.quote.addComment",
                        APPROVE: "pr.approve",
                        REQUEST_CHANGES: "pr.request",
                      } as const
                    )[value],
                  )}
                </label>
              )}
            </For>
          </div>
        </Show>
        <Show when={action.action === "line" ? action.selection.text : action.action === "reply" && action.text}>
          {(text) => <pre class="max-h-40 overflow-auto whitespace-pre-wrap">{text()}</pre>}
        </Show>
        <Show when={title || ["review", "line", "reply"].includes(action.action)}>
          <label>
            {language.t(title ? "work.description" : "session.quote.addComment")}
            <textarea
              class={field}
              rows={5}
              maxlength={65536}
              value={form.body}
              onInput={(e) => set("body", e.currentTarget.value)}
            />
          </label>
        </Show>
        <Show when={error() || operation.failed()}>
          <p role="alert">{failure()}</p>
        </Show>
        <div class="flex flex-wrap gap-2">
          <Button type="submit" disabled={disabled()}>
            {submit()}
          </Button>
          <Button type="button" variant="ghost" onClick={() => props.close()}>
            {language.t("common.cancel")}
          </Button>
        </div>
      </fieldset>
    </form>
  )
}
