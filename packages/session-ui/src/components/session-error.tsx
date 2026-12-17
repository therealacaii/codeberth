import { createMemo, Show } from "solid-js"
import { Card } from "@opencode/ui/card"
import { Icon } from "@opencode/ui/icon"
import { Button } from "@opencode/ui/button"
import type { SessionUserActions } from "../actions"
import { useI18n, type UiI18n } from "@opencode/ui/context/i18n"
import { LinkedText } from "./linked-text"

// Match only the normalized messages from the Google plan provider, not raw API errors.
export function googlePlanMessage(message: string, i18n: UiI18n) {
  if (message === "Google is limiting requests right now. Retrying shortly.")
    return i18n.t("ui.sessionTurn.ultra.burst")

  if (
    message ===
    "This model or feature isn't available on the Google AI Ultra plan. Switch to another Gemini model or use a Gemini API key."
  )
    return i18n.t("ui.sessionTurn.ultra.unavailable")

  const monthly =
    /^You've reached your monthly Google AI Ultra allowance in third-party apps\.(?: It resets in ([\d dhm]+)\.)? Switch to a Gemini API key \(https:\/\/aistudio\.google\.com\/apikey\) or wait for it to reset\. Learn more: https:\/\/ai\.dev\/connect$/.exec(
      message,
    )

  if (!monthly) return message

  const units = { d: "day", h: "hour", m: "minute" }

  const time = monthly[1]
    ?.split(" ")
    .flatMap((part) => {
      const count = Number(part.slice(0, -1))
      const suffix = part.slice(-1)

      if (!count || (suffix !== "d" && suffix !== "h" && suffix !== "m")) return []

      return [new Intl.NumberFormat(i18n.locale(), { style: "unit", unit: units[suffix] }).format(count)]
    })
    .join(" ")

  return [
    i18n.t("ui.sessionTurn.ultra.monthly"),
    time && i18n.t("ui.sessionTurn.ultra.reset", { time }),
    i18n.t("ui.sessionTurn.ultra.next", { key: "https://aistudio.google.com/apikey", guide: "https://ai.dev/connect" }),
  ]
    .filter(Boolean)
    .join(" ")
}

export function SessionErrorMessage(props: { message: string; links?: boolean }) {
  const content = createMemo(() => {
    // Only a colon before the first URL ends a title, so a scheme or port never splits a URL.
    const url = props.message.search(/https?:\/\//)
    const separator = props.message.slice(0, url === -1 ? undefined : url).indexOf(":")

    if (separator === -1) return { detail: props.message }

    return {
      title: props.message.slice(0, separator + 1),
      detail: props.message.slice(separator + 1),
    }
  })

  return (
    <>
      <Show when={content().title}>{(title) => <strong class="font-[530]">{title()}</strong>}</Show>
      <Show when={props.links} fallback={content().detail}>
        <LinkedText text={content().detail} />
      </Show>
    </>
  )
}

export function RetryFailure(props: { action: ReturnType<NonNullable<SessionUserActions["retryFailure"]>> }) {
  const i18n = useI18n()

  return (
    <Show when={props.action}>
      {(retry) => (
        <Button size="small" variant="neutral" class="mt-2" disabled={retry().pending} onClick={() => retry().run()}>
          {i18n.t("ui.sessionTurn.diffs.retry")}
        </Button>
      )}
    </Show>
  )
}

export function SessionError(props: { message: string }) {
  const i18n = useI18n()

  const message = () => {
    const overflow =
      /^First request exceeds the context window\. Estimated input: (\d+) tokens\. Input limit: (\d+|unknown)\./.exec(
        props.message,
      )

    if (overflow) {
      const format = new Intl.NumberFormat(i18n.locale())

      return i18n.t("ui.sessionTurn.firstPrompt", {
        estimate: format.format(Number(overflow[1])),
        limit: overflow[2] === "unknown" ? "—" : format.format(Number(overflow[2])),
      })
    }

    return props.message === "Local spending limit reached. Open Usage to change the budget or wait for it to reset."
      ? i18n.t("ui.sessionTurn.budget")
      : googlePlanMessage(props.message, i18n)
  }

  return (
    <Card variant="error" class="error-card" data-kind="session-error-card">
      <div class="flex w-full min-w-0 items-start gap-2">
        <Icon name="outline-hexagonal-warning" class="shrink-0 text-v2-state-fg-danger" />
        <div class="min-w-0">
          <SessionErrorMessage message={message()} links />
        </div>
      </div>
    </Card>
  )
}
