import type { ParentProps } from "solid-js"
import { Loader } from "@opencode/ui/loader"
import { useLanguage } from "@/runtime/i18n/language"

export function SessionLoading(props: { messages?: boolean }) {
  const language = useLanguage()

  return (
    <div
      role="status"
      class="flex flex-1 items-center justify-center gap-2 p-4 text-13-regular text-v2-text-text-muted"
    >
      <Loader aria-hidden="true" class="size-4 shrink-0" />
      {language.t(props.messages ? "session.messages.loading" : "session.loading")}
    </div>
  )
}

export function SessionRouteFrame(props: ParentProps<{ padded?: boolean }>) {
  return (
    <div
      class="relative flex size-full flex-col"
      classList={{
        "px-[var(--shell-inline-inset,8px)] pb-[var(--shell-bottom-inset,8px)] pt-[var(--shell-top-inset,8px)]":
          props.padded,
      }}
    >
      {props.children}
    </div>
  )
}

export function SessionPanelFrame(props: ParentProps<{ raised?: boolean }>) {
  return (
    <div
      class="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[10px] bg-v2-background-bg-base"
      classList={{
        "shadow-[var(--v2-elevation-raised)]": props.raised,
      }}
    >
      {props.children}
    </div>
  )
}
