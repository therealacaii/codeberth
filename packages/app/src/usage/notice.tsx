import type { MountedSession } from "@opencode/plugin/gui"
import { createMemo, Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"

export function UsageNotice(props: { session: MountedSession; id: string; choose?: () => void }) {
  const language = useLanguage()

  // Use the failed message's model, never the current choice for the next prompt.
  const notice = createMemo(() => {
    const data = props.session.server.data
    const location = props.session.location

    if (!location || !data.location.flag("native_usage", location)) return

    const messages = data.session.message.list(props.session.id)
    const start = messages.findIndex((message) => message.id === props.id && message.type === "user")

    if (start < 0) return

    const end = messages.findIndex((message, index) => index > start && message.type === "user")
    const segment = messages.slice(start + 1, end < 0 ? undefined : end)
    const assistant = segment.findLast((message) => message.type === "assistant")
    const last = segment.findLast((message) => message.type === "assistant" || message.type === "idle")

    if (!assistant || !last || (last.type === "idle" && last.outcome !== "failed")) return

    const error = last.error ?? assistant.error

    if (!error) return

    const reason = () => {
      if (error.status === 401) return language.t("usage.native.auth")

      if (error.status === 403) return language.t("usage.native.permission")

      if (error.status === 402) return language.t("usage.native.payment")

      if (error.status === 429 || error.type === "provider.quota") return language.t("usage.native.limited")

      if (error.status === 503) return language.t("usage.native.overloaded")
    }

    const label = reason()

    if (!label) return

    const model = assistant.model
    const provider = data.location.provider.list(location)?.find((item) => item.id === model.providerID)
    const delay = error.retryAfterMs
    const at = (assistant.time.completed ?? last.time.created) + (delay ?? 0)

    const retry =
      delay && delay > 0 && delay <= 45 * 86400000 && at > Date.now()
        ? `${language.t("usage.native.retry")}: ${new Date(at).toLocaleString(language.intl())}`
        : undefined

    return [provider?.name ?? model.providerID, model.id, label, retry].filter(Boolean).join(" · ")
  })

  return (
    <Show when={notice()}>
      {(text) => (
        <div
          data-usage-notice
          role="status"
          class="flex flex-wrap items-center gap-2 text-12-regular text-v2-text-text-muted [overflow-wrap:anywhere]"
        >
          <bdi>{text()}</bdi>
          <Show when={props.choose}>
            {(choose) => (
              <button type="button" class="text-v2-text-text-base underline" onClick={() => choose()()}>
                {language.t("command.model.choose")}
              </button>
            )}
          </Show>
        </div>
      )}
    </Show>
  )
}
