import { createEffect, createMemo, createSignal, on, onCleanup, untrack, type Accessor } from "solid-js"
import type { ComposerModel } from "@/composer/model"
import { useComposerState } from "@/composer/persistence"
import { isComposerPopoverOpen } from "@/composer/suggestions/machine"
import { useServerSDK } from "@/runtime/server/client"
import { useSettings } from "@/settings/model"
import type { SessionModel } from "../model"
import { INITIAL_NEXT_PROMPT, transitionNextPrompt, type NextPromptEvent } from "./next-prompt-machine"

const REQUEST = [
  "Suggest one short next message that the user could send after the latest assistant reply.",
  "Use the language of the recent conversation, especially the last user message.",
  "Write in the user's voice. Suggest a concrete follow-up supported by the conversation; do not make up facts.",
  "Return only the message itself, on one line, up to 200 characters. No quotes, Markdown, commands or labels.",
  "If there is no useful follow-up, return NONE.",
].join(" ")

export function createSessionNextPrompt(input: {
  session: SessionModel
  composer: ComposerModel
  available: Accessor<boolean>
}) {
  const settings = useSettings()
  const server = useServerSDK()
  const draft = useComposerState()
  const [state, setState] = createSignal(INITIAL_NEXT_PROMPT)
  const sessionID = input.session.identity.sessionID

  const key = createMemo(() => {
    const id = sessionID()

    if (!settings.general.nextPromptSuggestions() || !id || input.session.data.revertMessageID()) return

    const last = input.session.history
      .messages()
      .findLast((message) => message.type === "user" || message.type === "assistant")

    if (
      last?.type !== "assistant" ||
      last.time.completed === undefined ||
      !last.content.some((part) => part.type === "text" && part.text.trim()) ||
      last.error
    )
      return

    return `${id}\0${last.id}`
  })

  const eligible = createMemo(() => {
    const id = sessionID()

    return !!(
      id &&
      key() &&
      input.available() &&
      draft.ready() &&
      !input.session.data.working() &&
      !input.session.shared.data.session.pending.list(id).length &&
      input.composer.mode() === "normal" &&
      !input.composer.view.submit.busy?.() &&
      !input.composer.view.submit.queue?.editing() &&
      !input.composer.view.goal?.checked() &&
      !isComposerPopoverOpen(input.composer.state) &&
      !input.composer.uploads().length &&
      !draft.context.items().length &&
      input.composer.parts().every((part) => part.type === "text" && part.content === "")
    )
  })

  const dispatch = (event: NextPromptEvent) => {
    const previous = untrack(state)
    const next = transitionNextPrompt(previous, event)

    if (next !== previous) setState(next)

    return next
  }

  onCleanup(() => dispatch({ type: "disposed" }))

  createEffect(
    on([key, eligible], ([answerKey, allowed]) => {
      const attempt = Symbol()
      const next = dispatch({ type: "sync", key: answerKey, eligible: allowed, attempt })
      const id = sessionID()

      if (!id || next.type !== "loading" || next.attempt !== attempt) return

      const controller = new AbortController()
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)])
      const settle = (text?: string) => dispatch({ type: "settled", attempt, text })

      onCleanup(() => controller.abort())
      void Promise.try(() => server.api.session.generate({ sessionID: id, prompt: REQUEST }, { signal })).then(
        (reply) => settle(signal.aborted ? undefined : suggestionText(reply.text)),
        () => settle(),
      )
    }),
  )

  return {
    text: () => {
      const current = state()

      return current.type === "offered" && current.key === key() && eligible() ? current.text : undefined
    },
    dismiss: () => dispatch({ type: "dismissed" }),
  }
}

function suggestionText(value: string) {
  const text = value.trim()

  if (!text || text === "NONE" || text.length > 240 || /[\r\n]/.test(text) || text.startsWith("/")) return

  return text
}
