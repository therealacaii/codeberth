import { Match, Switch } from "solid-js"
import { ActivityRing } from "@opencode/ui/activity-ring"
import { Icon } from "@opencode/ui/icon"
import { useLanguage } from "@/runtime/i18n/language"
import type { Status } from "./model"

export function StatusMark(props: { status: Status }) {
  const language = useLanguage()

  return (
    <span class="flex shrink-0" aria-hidden="true" title={language.t(`navigation.status.${props.status}`)}>
      <Switch>
        <Match when={props.status === "working"}>
          <ActivityRing class="shrink-0 text-v2-icon-icon-muted" />
        </Match>
        <Match when={props.status === "approval" || props.status === "question"}>
          <Icon name="comment" size="small" class="text-v2-state-fg-warning" />
        </Match>
        <Match when={props.status === "failed"}>
          <Icon name="close" size="small" class="text-v2-state-fg-danger" />
        </Match>
        <Match when={props.status === "unread"}>
          <Icon name="circle-check" size="small" class="text-v2-icon-icon-muted" />
        </Match>
      </Switch>
    </span>
  )
}
