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
import { BuiltinCommand, builtinComposer } from "@opencode/plugin/gui/builtin"
import { uuid } from "@opencode/util/uuid"
import type Btw from "./index"
import type { BtwChatView, BtwFailure, BtwFile } from "./machine"
import type { BtwModel } from "./model"

type Source = { text: string; revealID: string; partID: string; side?: boolean }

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
  const running = () => view().phase === "running"
  const canSend = () => !reading() && (running() || view().phase === "answered") && draft().trim().length > 0
  const sendLabel = () => ctx.t(running() ? "queue" : "session.queue.send")
  let picker!: HTMLInputElement
  let editor!: HTMLTextAreaElement

  const pick = () => {
    if (!reading()) picker.click()
  }

  ctx.add(
    BuiltinCommand,
    (): BuiltinCommand => ({
      id: `attach-${props.id}`,
      title: ctx.t("prompt.action.attachFile"),
      follows: "file.attach",
      bind: "mod+u",
      scope: `[data-btw-editor="${CSS.escape(props.id)}"]`,
      hidden: true,
      editable: true,
      run: pick,
    }),
  )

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
  const [excerpt, setExcerpt] = createSignal<{ text: string; top: number; id: string; part: string }>()
  const i18n = useI18n()
  const sources = (index: number) => (index ? stored()?.followUps?.[index - 1] : stored())?.sources

  const highlight = (part: string, text: string) => {
    const body = transcript.querySelector<HTMLElement>(`[data-btw-part="${CSS.escape(part)}"]`)

    if (!body) return false
    nearEnd = false
    body.scrollIntoView({ block: "center" })
    const start = body.textContent.indexOf(text)

    if (!text || start < 0 || !CSS.highlights) {
      body.animate([{ backgroundColor: "var(--timeline-quote-background)" }, { backgroundColor: "transparent" }], 1800)

      return true
    }

    const range = document.createRange()
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT)
    let offset = 0

    while (walker.nextNode()) {
      const node = walker.currentNode
      const end = offset + (node.textContent?.length ?? 0)

      if (offset <= start && start < end) range.setStart(node, start - offset)

      if (end >= start + text.length) {
        range.setEnd(node, start + text.length - offset)
        const mark = new Highlight(range)
        CSS.highlights.set("btw-source", mark)
        setTimeout(() => {
          if (CSS.highlights.get("btw-source") === mark) CSS.highlights.delete("btw-source")
        }, 2400)
        break
      }

      offset = end
    }

    return true
  }

  const openSource = async (source: Source, from: string) => {
    const owner = props.session
    const id = props.id

    const found = source.side
      ? highlight(source.partID, source.text)
      : await builtinComposer(props.composer).revealQuote(owner, source.revealID, source.partID)

    if (ctx.sessions.current()?.key !== owner.key) return

    if (!found) return showToast({ title: ctx.t("session.source.unavailable") })
    showToast({
      title: source.text.slice(0, 100),
      duration: 15000,
      actions: [
        {
          label: i18n.t("ui.common.back"),
          onClick: () => {
            if (ctx.sessions.current()?.key !== owner.key || !props.btw.stored(owner, id)) return
            props.btw.setReveal({ key: owner.key, id, part: from, text: "" })
            props.btw.open(owner, id)
          },
        },
      ],
    })
  }

  const selection = () => {
    const selected = document.getSelection()
    const range = selected?.rangeCount === 1 && !selected.isCollapsed ? selected.getRangeAt(0) : undefined
    const node = range?.commonAncestorContainer
    const body = node instanceof Element ? node : node?.parentElement
    const message = body?.closest('[data-slot="user-message-text"], [data-slot="text-part-body"]')

    if (!range || !message || !transcript?.contains(message)) return void setExcerpt(undefined)
    const text = range.toString().trim()
    const top = range.getBoundingClientRect().top - transcript.getBoundingClientRect().top

    const part = message.getAttribute("data-btw-part")
    setExcerpt(text && part ? { text, top: Math.max(4, top - 40), id: props.id, part } : undefined)
  }

  document.addEventListener("selectionchange", selection)
  onCleanup(() => document.removeEventListener("selectionchange", selection))

  const quote = (text: string, main: boolean) => {
    if (ctx.sessions.current()?.key !== props.session.key) return
    const part = excerpt()?.part

    if (!part) return
    document.getSelection()?.removeAllRanges()

    if (main) return toMainDraft(props.composer, text, ctx, `${props.id}/${part}`)
    props.btw.quote(props.session, props.id, text, { revealID: props.id, partID: part, side: true })
    editor.focus({ preventScroll: true })
  }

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

  createKeyed(
    () => {
      const target = props.btw.reveal()

      return target && target.key === props.session.key && target.id === props.id && turn() && target
    },
    (target) => {
      const frame = requestAnimationFrame(() => {
        if (!highlight(target.part, target.text)) showToast({ title: ctx.t("session.source.unavailable") })
        props.btw.setReveal(undefined)
      })

      onCleanup(() => cancelAnimationFrame(frame))
    },
  )

  const send = () => {
    if (!canSend()) return
    nearEnd = true
    props.btw.send(props.session, props.id)
  }

  return (
    <div class="relative flex h-full min-h-0 flex-col bg-v2-background-bg-base" data-slot="session-btw-panel">
      <Show when={excerpt()?.id === props.id && excerpt()}>
        {(part) => (
          <div
            data-floating-overlay
            class="absolute inset-x-2 z-10 mx-auto flex w-fit max-w-full items-center gap-1 rounded-lg border border-v2-border-border-muted bg-v2-background-bg-raised p-1 shadow-md"
            style={{ top: `${part().top}px` }}
            onMouseDown={(event) => event.preventDefault()}
          >
            <Button size="small" variant="ghost" onClick={() => quote(part().text, false)}>
              {ctx.t("session.quote.add")}
            </Button>
            <Tooltip value={ctx.t("answer.toDraft")}>
              <IconButton
                size="small"
                variant="ghost"
                icon={<Icon name="arrow-up-right" />}
                aria-label={ctx.t("answer.toDraft")}
                onClick={() => quote(part().text, true)}
              />
            </Tooltip>
          </div>
        )}
      </Show>
      <div
        ref={transcript}
        class="min-h-0 flex-1 overflow-y-auto"
        data-scrollable
        onScroll={(event) => {
          if (excerpt()) setExcerpt(undefined)
          const element = event.currentTarget
          nearEnd = element.scrollHeight - element.clientHeight - element.scrollTop < 48
        }}
      >
        <div class="mx-auto flex w-full max-w-session min-w-0 flex-col gap-6 px-4 pt-6 pb-4 md:px-6">
          <For each={turn()?.history}>
            {(previous, index) => (
              <SideChatTurn
                id={props.id}
                index={index()}
                sources={sources(index())}
                openSource={openSource}
                session={props.session}
                composer={props.composer}
                turn={{ ...previous, phase: "answered" }}
              />
            )}
          </For>
          <Show when={turn()}>
            {(current) => (
              <SideChatTurn
                id={props.id}
                index={current().history?.length ?? 0}
                sources={sources(current().history?.length ?? 0)}
                openSource={openSource}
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
          <Show
            when={stored() && (view().phase === "answered" || view().phase === "running") && !stored()?.queue?.length}
          >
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
          <Show when={stored()?.queue?.length}>
            {(count) => (
              <div data-slot="btw-queue" class="flex max-h-36 flex-col gap-1 overflow-y-auto" data-scrollable>
                <span class="text-12-medium text-v2-text-text-muted">{ctx.plural("session.queue.count", count())}</span>
                <For each={stored()?.queue}>
                  {(item) => {
                    const change = (action: Parameters<BtwModel["queue"]>[3]) =>
                      props.btw.queue(props.session, props.id, item.id, action)

                    return (
                      <div class="flex items-center gap-1 rounded-lg bg-v2-background-bg-raised px-2 py-1 text-13-regular">
                        <Show
                          when={item.edit !== undefined}
                          fallback={
                            <>
                              <span class="min-w-0 flex-1 truncate" title={item.question}>
                                {item.question}
                              </span>
                              <Show when={item.quote}>
                                <span title={item.quote}>
                                  <Icon name="outline-quote" />
                                </span>
                              </Show>
                              <Show when={item.files?.length}>
                                {(n) => <span>{ctx.plural("session.queue.attachments", n())}</span>}
                              </Show>
                              <IconButton
                                size="small"
                                variant="ghost"
                                icon={<Icon name="pencil-line" />}
                                aria-label={ctx.t("common.edit")}
                                onClick={() => change({ type: "edit", text: item.question })}
                              />
                              <IconButton
                                size="small"
                                variant="ghost"
                                icon={<Icon name="close" />}
                                aria-label={ctx.t("session.queue.remove")}
                                onClick={() => change({ type: "remove" })}
                              />
                            </>
                          }
                        >
                          <textarea
                            rows={1}
                            aria-label={ctx.t("common.edit")}
                            class="field-sizing-content max-h-20 min-w-0 flex-1 resize-none"
                            value={item.edit}
                            onInput={(event) => change({ type: "edit", text: event.currentTarget.value })}
                            onKeyDown={(event) => {
                              if (event.isComposing || event.keyCode === 229) return

                              if (event.key === "Escape") {
                                event.stopPropagation()
                                change({ type: "cancel" })
                              }

                              if (event.key !== "Enter" || event.shiftKey) return
                              event.preventDefault()

                              if (item.edit?.trim()) change({ type: "save" })
                            }}
                          />
                          <IconButton
                            size="small"
                            variant="ghost"
                            icon={<Icon name="check" />}
                            aria-label={ctx.t("common.save")}
                            disabled={!item.edit?.trim()}
                            onClick={() => change({ type: "save" })}
                          />
                          <IconButton
                            size="small"
                            variant="ghost"
                            icon={<Icon name="close" />}
                            aria-label={ctx.t("common.cancel")}
                            onClick={() => change({ type: "cancel" })}
                          />
                        </Show>
                      </div>
                    )
                  }}
                </For>
              </div>
            )}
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
          <Show when={stored()?.draftQuote}>
            {(text) => (
              <div class="flex min-w-0 items-center gap-2 border-s-2 border-v2-border-border-muted ps-2">
                <blockquote
                  class="line-clamp-2 min-w-0 flex-1 text-12-regular text-v2-text-text-muted break-words"
                  dir="auto"
                >
                  {text()}
                </blockquote>
                <IconButton
                  size="small"
                  variant="ghost-muted"
                  icon={<Icon name="close" />}
                  aria-label={ctx.t("common.dismiss")}
                  onClick={() => props.btw.quote(props.session, props.id)}
                />
              </div>
            )}
          </Show>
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
            <Show when={running()}>
              <IconButton
                type="button"
                size="large"
                variant="ghost"
                icon={<Icon name="stop" />}
                aria-label={ctx.t("stop")}
                title={ctx.t("stop")}
                onClick={() => props.btw.stop(props.session, props.id)}
              />
            </Show>
            <IconButton
              type="submit"
              size="large"
              class="shrink-0"
              variant="submit"
              aria-label={sendLabel()}
              title={sendLabel()}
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
    <div data-image-preview-group class="flex max-h-32 flex-wrap gap-1 overflow-y-auto empty:hidden">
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
                  data-image-preview-item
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

function toMainDraft(
  composer: Composer,
  text: string,
  ctx: ReturnType<typeof usePlugin<typeof Btw>>,
  panelAnchor: string,
) {
  composer.attach({
    type: "quote",
    commentID: uuid(),
    text,
    source: { label: ctx.t("answer.source"), icon: "comment", subject: "the side chat", panelAnchor },
  })
  ctx.toast.show({ title: ctx.t("answer.addedToDraft") })
}

function SideChatTurn(props: {
  id: string
  index: number
  sources?: readonly Source[]
  openSource: (source: Source, from: string) => void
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

    toMainDraft(props.composer, excerpt || answer, ctx, `${props.id}/${props.index}-answer`)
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
                <Show when={props.sources?.length} fallback={quote()}>
                  <For each={props.sources}>
                    {(source) => (
                      <button
                        type="button"
                        class="block w-full cursor-pointer text-start whitespace-pre-wrap hover:underline"
                        title={i18n.t("ui.message.openCommentSource")}
                        onClick={() => props.openSource(source, `${props.index}-question`)}
                      >
                        {source.text} ↗
                      </button>
                    )}
                  </For>
                </Show>
              </blockquote>
            )}
          </Show>
          <div data-slot="user-message-text" data-btw-part={`${props.index}-question`} dir="auto">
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
                <div class="text-13-regular text-text-weak">
                  {ctx.t(current().reason === "stopped" ? "stopped" : "error")}
                </div>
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
              <div data-slot="text-part-body" data-btw-part={`${props.index}-answer`} ref={answerBody}>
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
