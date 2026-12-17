import { createEffect, createMemo, createSignal, on, onCleanup, untrack, type Accessor } from "solid-js"
import type { ComposerModel } from "@/composer/model"
import { useComposerState } from "@/composer/persistence"
import { isComposerPopoverOpen } from "@/composer/suggestions/machine"
import { useServerSDK } from "@/runtime/server/client"
import { BuiltinSessionCI } from "@opencode/plugin/gui/builtin"
import { usePluginHost } from "@/runtime/plugin/host"
import { useLanguage } from "@/runtime/i18n/language"
import { useServer } from "@/runtime/server/current"
import { resultChecks } from "../timeline/result-checks"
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
  const host = usePluginHost()
  const connection = useServer()
  const language = useLanguage()
  const server = useServerSDK()
  const draft = useComposerState()
  const [state, setState] = createSignal(INITIAL_NEXT_PROMPT)
  const sessionID = input.session.identity.sessionID

  const answer = createMemo(() => {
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

    return `${connection.key}\0${id}\0${last.id}`
  })

  const checks = createMemo(() => {
    if (!answer() || input.session.data.working()) return

    return resultChecks(input.session.history.messages())
  })

  const local = createMemo(() => {
    if (!answer()) return
    const result = checks()
    const failed = result?.recorded.find((check) => check.status === "failed")

    if (failed) return language.t("session.next.fix", { check: language.t(`session.checks.kind.${failed.kind}`) })

    const ci = host.items(BuiltinSessionCI).find(({ value }) =>
      value.server === connection.key && value.session === sessionID() && value.directory === input.session.workspace.directory(),
    )?.value

    if (ci?.failure) return language.t("session.next.fix", { check: `GitHub CI · PR #${ci.failure}` })

    const unknown = result?.recorded.find((check) => check.status === "unknown")

    if (unknown) return language.t("session.next.verify", { check: language.t(`session.checks.kind.${unknown.kind}`) })

    const missing = result?.outdated[0] ?? (result?.edited && !result.recorded.some((check) => check.kind === "check")
      ? result.missing.find((kind) => kind === "test" || kind === "lint" || kind === "types")
      : undefined)

    if (missing) return language.t("session.next.run", { check: language.t(`session.checks.kind.${missing}`) })

    // A completed check or a PR awaiting results must not trigger a speculative rerun.
    if (result || ci) return null
  })

  const key = createMemo(() => {
    const id = answer()

    if (!id || local() === null) return

    return `${id}\0${local() ?? ""}`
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
      const text = local()

      if (text) {
        dispatch({ type: "settled", attempt, text })

        return
      }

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
