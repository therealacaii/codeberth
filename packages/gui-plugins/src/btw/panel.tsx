import { createMemo, createSignal, For, Match, onCleanup, Show, Switch } from "solid-js"
import { Base64 } from "effect/encoding"
import { useDialog } from "@opencode/ui/context/dialog"
import { ImagePreview } from "@opencode/ui/image-preview"
import { Button } from "@opencode/ui/button"
import { useI18n } from "@opencode/ui/context/i18n"
import { Icon } from "@opencode/ui/icon"
import { IconButton } from "@opencode/ui/icon-button"
import { TextShimmer } from "@opencode/ui/text-shimmer"
import { Tooltip } from "@opencode/ui/tooltip"
import { showToast } from "@opencode/ui/toast"
import { createCopyFeedback } from "@opencode/session-ui/copy"
import { Markdown } from "@opencode/session-ui/markdown"
import { createKeyed, usePlugin, type Composer, type MountedSession } from "@opencode/plugin/gui"
import { BuiltinCommand } from "@opencode/plugin/gui/builtin"
import { uuid } from "@opencode/util/uuid"
import type Btw from "./index"
import type { BtwChatView, BtwFailure, BtwFile } from "./machine"
import type { BtwModel } from "./model"

export default function SessionBtwPanel(props: {
  btw: BtwModel
  session: MountedSession
  id: string
  composer: Composer
}) {
  const ctx = usePlugin<typeof Btw>()
  const view = createMemo(() => props.btw.view(props.session, props.id))
  const draft = () => props.btw.draft(props.session, props.id)
  const [reading, setReading] = createSignal(false)
  const stored = () => props.btw.stored(props.session, props.id)
  const canSend = () => !reading() && view().phase === "answered" && draft().trim().length > 0
  let picker!: HTMLInputElement
  let editor!: HTMLTextAreaElement

  const pick = () => {
    if (!reading()) picker.click()
  }

  ctx.add(BuiltinCommand, (): BuiltinCommand => ({
    id: `attach-${props.id}`,
    title: ctx.t("prompt.action.attachFile"),
    follows: "file.attach",
    bind: "mod+u",
    scope: `[data-btw-editor="${CSS.escape(props.id)}"]`,
    hidden: true,
    editable: true,
    run: pick,
  }))

  const attach = async (files: File[]) => {
    const session = props.session
    const id = props.id
    const bytes = (stored()?.attachments ?? []).reduce((n, file) => n + file.data.length * 0.75, 0)

    if (files.reduce((n, file) => n + file.size, bytes) > 20 * 1024 * 1024) {
      showToast({ title: ctx.t("files.limit") })

      return
    }

    setReading(true)

    try {
      const selected = await Promise.all(
        files.map(async (file) => {
          const data = new Uint8Array(await file.arrayBuffer())
          const mime = /^(image\/(png|jpeg|gif|webp)|application\/pdf)$/.test(file.type) ? file.type : "text/plain"

          if (mime === "text/plain") new TextDecoder("utf-8", { fatal: true }).decode(data)

          return { name: file.name, data: Base64.encode(data), mime }
        }),
      )

      if (!ctx.signal.aborted) props.btw.attach(session, id, selected)
    } catch {
      if (!ctx.signal.aborted) showToast({ title: ctx.t("prompt.toast.uploadFailed.title") })
    } finally {
      if (!ctx.signal.aborted) setReading(false)

      if (editor.isConnected && props.id === id && props.session.key === session.key)
        editor.focus({ preventScroll: true })
    }
  }

  let transcript!: HTMLDivElement
  let nearEnd = true

  const turn = createMemo(() => {
    const current = view()

    return current.phase === "loading" || current.phase === "missing" ? undefined : current
  })

  createKeyed(turn, () => {
    const frame = requestAnimationFrame(() => {
      if (nearEnd) transcript.scrollTop = transcript.scrollHeight
    })

    onCleanup(() => cancelAnimationFrame(frame))
  })

  const send = () => {
    if (!canSend()) return
    nearEnd = true
    props.btw.send(props.session, props.id)
  }

  return (
    <div class="flex h-full min-h-0 flex-col bg-v2-background-bg-base" data-slot="session-btw-panel">
      <div
        ref={transcript}
        class="min-h-0 flex-1 overflow-y-auto"
        data-scrollable
        onScroll={(event) => {
          const element = event.currentTarget
          nearEnd = element.scrollHeight - element.clientHeight - element.scrollTop < 48
        }}
      >
        <div class="mx-auto flex w-full max-w-session min-w-0 flex-col gap-6 px-4 pt-6 pb-4 md:px-6">
          <For each={turn()?.history}>
            {(previous) => (
              <SideChatTurn
                session={props.session}
                composer={props.composer}
                turn={{ ...previous, phase: "answered" }}
              />
            )}
          </For>
          <Show when={turn()}>
            {(current) => (
              <SideChatTurn
                session={props.session}
                composer={props.composer}
                turn={current()}
                onRetry={() => props.btw.retry(props.session, props.id)}
              />
            )}
          </Show>
        </div>
      </div>
      <Show when={turn()}>
        <div class="mx-auto flex w-full max-w-session flex-col gap-3 px-4 pt-2 pb-4 md:px-6">
          <Show when={stored() && view().phase === "answered"}>
            <Button
              variant="neutral"
              icon={stored()?.sessionID ? "arrow-up-right" : "fork"}
              class="h-auto min-h-8 max-w-full self-start px-3 py-1.5 whitespace-normal"
              disabled={props.btw.opening(props.session, props.id)}
              onClick={() => void props.btw.separate(props.session, props.id)}
            >
              <span class="min-w-0 text-start [overflow-wrap:anywhere]">
                {stored()?.sessionID ? ctx.t("common.open") : ctx.t("separate")}
              </span>
            </Button>
            <Show when={!stored()?.sessionID}>
              <p class="text-12-regular text-v2-text-text-muted [overflow-wrap:anywhere]">{ctx.t("separate.detail")}</p>
            </Show>
          </Show>
          <Attachments
            files={stored()?.attachments}
            remove={(index) => props.btw.detach(props.session, props.id, index)}
          />
          <input
            hidden
            ref={picker}
            type="file"
            multiple
            onChange={(event) => {
              const files = Array.from(event.currentTarget.files ?? [])
              event.currentTarget.value = ""

              if (files.length) void attach(files)
            }}
          />
          <form
            class="flex items-center gap-2 rounded-xl border border-v2-border-border-muted bg-v2-background-bg-raised p-2 focus-within:border-v2-border-border-focus"
            onSubmit={(event) => {
              event.preventDefault()
              send()
            }}
          >
            <IconButton
              type="button"
              size="large"
              variant="ghost"
              class="shrink-0"
              icon={<Icon name="plus" />}
              aria-label={ctx.t("prompt.action.attachFile")}
              title={ctx.t("prompt.action.attachFile")}
              disabled={reading()}
              onClick={pick}
            />
            <textarea
              ref={editor}
              data-btw-editor={props.id}
              aria-label={ctx.t("session.sideQuestion.placeholder")}
              placeholder={ctx.t("session.sideQuestion.placeholder")}
              rows={1}
              dir="auto"
              data-scrollable
              class="field-sizing-content min-h-7 max-h-32 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-1 text-14-regular leading-5 text-v2-text-text-base outline-none placeholder:text-v2-text-text-muted"
              value={draft()}
              onInput={(event) => props.btw.setDraft(props.session, props.id, event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.keyCode === 229) return
                event.preventDefault()
                send()
              }}
            />
            <IconButton
              type="submit"
              size="large"
              class="shrink-0"
              variant="submit"
              aria-label={ctx.t("session.queue.send")}
              icon={<Icon name="arrow-up" />}
              disabled={!canSend()}
            />
          </form>
        </div>
      </Show>
    </div>
  )
}

function Attachments(props: { files?: readonly BtwFile[]; remove?: (index: number) => void }) {
  const i18n = useI18n()
  const dialog = useDialog()

  return (
    <div class="flex max-h-32 flex-wrap gap-1 overflow-y-auto empty:hidden">
      <For each={props.files}>
        {(file, index) => {
          const src = () => `data:${file.mime};base64,${file.data}`

          return (
            <div class="flex min-w-0 max-w-full items-center gap-1 rounded-md bg-v2-background-bg-raised px-2">
              <Show
                when={file.mime.startsWith("image/")}
                fallback={
                  <span class="truncate" title={file.name}>
                    {file.name}
                  </span>
                }
              >
                <button
                  type="button"
                  onClick={(event) => {
                    const origin = event.currentTarget

                    void dialog.show(() => <ImagePreview src={src()} alt={file.name} origin={origin} />)
                  }}
                >
                  <img class="size-12 object-contain" src={src()} alt={file.name} />
                </button>
              </Show>
              <Show when={props.remove}>
                <IconButton
                  type="button"
                  variant="ghost-muted"
                  icon={<Icon name="close" />}
                  aria-label={`${i18n.t("ui.promptInput.removeAttachment")}: ${file.name}`}
                  onClick={() => props.remove?.(index())}
                />
              </Show>
            </div>
          )
        }}
      </For>
    </div>
  )
}

function SideChatTurn(props: {
  session: MountedSession
  composer: Composer
  turn: Exclude<BtwChatView, { phase: "loading" | "missing" }>
  onRetry?: () => void
}) {
  const ctx = usePlugin<typeof Btw>()
  const i18n = useI18n()
  const chat = () => props.turn
  const view = chat
  const running = createMemo(() => view().phase === "running")
  let answerBody: HTMLDivElement | undefined

  const failure = createMemo(() => {
    const current = view()

    return current.phase === "failed" ? current.failure : undefined
  })

  const answered = createMemo(() => {
    const current = view()

    return current.phase === "answered" ? current : undefined
  })

  const question = () => chat()?.question

  const failureDetail = (value: BtwFailure) => {
    if (value.reason === "empty") return ctx.t("error.empty")

    if (value.reason === "error") return value.message

    return undefined
  }

  const timefmt = createMemo(() => new Intl.DateTimeFormat(i18n.locale(), { timeStyle: "short" }))
  const numfmt = createMemo(() => new Intl.NumberFormat(i18n.locale()))

  const agentLabel = createMemo(() => {
    const agent = chat()?.agent

    return agent ? agent[0]?.toUpperCase() + agent.slice(1) : ""
  })

  const modelLabel = createMemo(() => {
    const model = chat()?.model

    if (!model) return ""
    const ref = props.session.directory ? { directory: props.session.directory } : undefined
    const models = props.session.server.data.location.model.list(ref)

    const found = models?.findLast(
      (item) => item.providerID === model.providerID && item.id === model.id && item.status !== "deprecated",
    )

    const name = found?.name ?? model.id

    if (!model.variant || model.variant === "default") return name

    return i18n.t("ui.message.modelVariant", {
      model: name,
      variant: model.variant[0]?.toUpperCase() + model.variant.slice(1),
    })
  })

  const userMeta = createMemo(() => [agentLabel(), modelLabel()].filter(Boolean).join("\u00A0\u00B7\u00A0"))

  const stamp = createMemo(() => {
    const created = chat()?.created

    return created !== undefined ? timefmt().format(created) : ""
  })

  const durationLabel = createMemo(() => {
    const ms = answered()?.duration

    if (ms === undefined || !(ms >= 0)) return ""
    const total = Math.round(ms / 1000)

    if (total < 60) return i18n.t("ui.message.duration.seconds", { count: numfmt().format(total) })

    return i18n.t("ui.message.duration.minutesSeconds", {
      minutes: numfmt().format(Math.floor(total / 60)),
      seconds: numfmt().format(total % 60),
    })
  })

  const answerMeta = createMemo(() => [agentLabel(), modelLabel(), durationLabel()].filter(Boolean).join(" \u00B7 "))

  const toDraft = (answer: string) => {
    if (ctx.sessions.current()?.key !== props.session.key) return

    const selection = answerBody?.ownerDocument.getSelection()
    const range = selection?.rangeCount === 1 ? selection.getRangeAt(0) : undefined
    const excerpt = range && answerBody?.contains(range.commonAncestorContainer) ? range.toString().trim() : ""

    props.composer.attach({
      type: "quote",
      commentID: uuid(),
      text: excerpt || answer,
      source: { label: ctx.t("answer.source"), icon: "comment", subject: "the side chat" },
    })
    ctx.toast.show({ title: ctx.t("answer.addedToDraft") })
  }

  return (
    <div class="min-w-0">
      <div data-component="user-message">
        <div data-slot="user-message-body">
          <Attachments files={chat().files} />
          <Show when={chat()?.quote}>
            {(quote) => (
              <blockquote
                class="mb-2 border-s-2 border-v2-border-border-muted ps-3 text-v2-text-text-muted break-words whitespace-pre-wrap"
                dir="auto"
              >
                {quote()}
              </blockquote>
            )}
          </Show>
          <div data-slot="user-message-text" dir="auto">
            {question()}
          </div>
        </div>
        <Show when={question()}>
          <div data-slot="user-message-copy-wrapper">
            <span data-slot="user-message-meta-wrap">
              <Show when={userMeta()}>
                <span data-slot="user-message-meta" class="text-12-regular text-text-weak cursor-default">
                  {userMeta()}
                </span>
              </Show>
              <Show when={userMeta() && stamp()}>
                <span data-slot="user-message-meta-sep" class="text-12-regular text-text-weak cursor-default">
                  {"\u00A0\u00B7\u00A0"}
                </span>
              </Show>
              <Show when={stamp()}>
                <span data-slot="user-message-meta-tail" class="text-12-regular text-text-weak cursor-default">
                  {stamp()}
                </span>
              </Show>
            </span>
            <CopyButton
              text={question()}
              label={i18n.t("ui.message.copyMessage")}
              copiedLabel={i18n.t("ui.message.copied")}
            />
          </div>
        </Show>
      </div>

      <Switch>
        <Match when={running()}>
          <div
            data-component="session-working"
            role="status"
            class="flex h-9 items-center pt-3 text-[13px] font-[530] leading-text-compact"
          >
            <TextShimmer text={ctx.t("session.timeline.working")} active />
          </div>
        </Match>
        <Match when={failure()}>
          {(current) => (
            <div class="flex flex-col items-start gap-3 pt-4">
              <div class="flex flex-col gap-1">
                <div class="text-13-regular text-text-weak">{ctx.t("error")}</div>
                <Show when={failureDetail(current())}>
                  {(detail) => <div class="text-12-regular text-text-weak break-words">{detail()}</div>}
                </Show>
              </div>
              <Button size="small" variant="outline" onClick={props.onRetry}>
                {resumable(current()) ? ctx.t("common.continue") : ctx.t("session.websearch.retry")}
              </Button>
            </div>
          )}
        </Match>
        <Match when={answered()}>
          {(reply) => (
            <div data-component="text-part">
              <div data-slot="text-part-body" ref={answerBody}>
                <Markdown text={reply().answer} class="text-14-regular" />
              </div>
              <div data-slot="text-part-copy-wrapper" data-keep-copy-visible class="min-h-5 h-auto!">
                <CopyButton
                  text={reply().answer}
                  label={i18n.t("ui.message.copyResponse")}
                  copiedLabel={ctx.t("common.copied")}
                />
                <Tooltip appearance="compact" value={ctx.t("answer.toDraft")} placement="top" gutter={4}>
                  <IconButton
                    size="normal"
                    variant="ghost-muted"
                    icon={<Icon name="outline-quote" />}
                    aria-label={ctx.t("answer.toDraft")}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => toDraft(reply().answer)}
                  />
                </Tooltip>
                <Show when={answerMeta()}>
                  <span
                    data-slot="text-part-meta"
                    class="text-12-regular text-text-weak cursor-default whitespace-normal!"
                  >
                    {answerMeta()}
                  </span>
                </Show>
              </div>
            </div>
          )}
        </Match>
      </Switch>
    </div>
  )
}

function resumable(failure: BtwFailure) {
  return failure.reason === "error" && failure.recoverable
}

function CopyButton(props: { text?: string; label: string; copiedLabel: string }) {
  const ctx = usePlugin()

  const system = ctx.system

  return (
    <Show when={props.text} keyed>
      {(text) => {
        const copy = createCopyFeedback({
          write: system.copy,
          onError: () => showToast({ title: ctx.t("common.requestFailed") }),
        })

        const label = () => (copy.copied() ? props.copiedLabel : props.label)

        return (
          <Tooltip
            appearance="compact"
            value={label()}
            placement="top"
            gutter={4}
            forceOpen={copy.copied() || undefined}
          >
            <IconButton
              size="normal"
              variant="ghost-muted"
              icon={<Icon name={copy.copied() ? "check" : "copy"} />}
              aria-label={label()}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => copy.copy(text)}
            />
          </Tooltip>
        )
      }}
    </Show>
  )
}
