import { createUniqueId, For, Show } from "solid-js"
import { usePlugin, type SessionRef } from "@opencode/plugin/gui"
import { Button } from "@opencode/ui/button"
import { Icon } from "@opencode/ui/icon"
import type Btw from "./index"
import type { BtwModel } from "./model"

export default function NavigationChats(props: {
  session: SessionRef
  ids: readonly string[]
  btw: BtwModel
  open: (id: string) => void
}) {
  const ctx = usePlugin<typeof Btw>()
  const group = createUniqueId()
  const store = () => ctx.stores.chats(props.session)
  const expanded = () => !store().value?.sidebarCollapsed

  return (
    <Show when={store().ready()}>
      <div class="ms-5 flex min-w-0 flex-col border-s border-v2-border-border-muted ps-1" data-focus-scope>
        <Button
          variant="ghost-muted"
          size="small"
          class="w-full justify-start gap-1.5 px-2"
          aria-expanded={expanded()}
          aria-controls={expanded() ? group : undefined}
          onClick={() =>
            void store().update((draft) => {
              draft.sidebarCollapsed = !draft.sidebarCollapsed
            })
          }
        >
          <Icon name={expanded() ? "chevron-down" : "chevron-right"} class={expanded() ? "" : "rtl:-scale-x-100"} />
          {ctx.t("sidebar.chats")}
        </Button>
        <Show when={expanded()}>
          <div id={group} class="flex flex-col">
            <For each={props.ids}>
              {(id) => {
                const tab = () => {
                  const current = props.btw.tab(props.session, id)

                  if (current.status === "ready") return current
                }

                const selected = () =>
                  ctx.sessions.current()?.key === props.session.key &&
                  ctx.layout.state(`${ctx.id}:${id}`, props.session) === "visible"

                return (
                  <Show when={tab()}>
                    {(current) => (
                      <Button
                        variant="ghost-muted"
                        size="small"
                        class="w-full min-w-0 justify-start gap-1.5 pe-2 ps-4"
                        classList={{ "bg-v2-overlay-simple-overlay-pressed": selected() }}
                        aria-current={selected() ? "true" : undefined}
                        onClick={() => props.open(id)}
                      >
                        <Icon name="comment" class="shrink-0" />
                        <span class="min-w-0 truncate" dir="auto">
                          {current().question}
                        </span>
                        <Show when={props.btw.unread(props.session, id)}>
                          <span
                            role="img"
                            aria-label={ctx.t("tab.unread")}
                            class="size-1.5 shrink-0 rounded-full bg-v2-state-fg-info"
                          />
                        </Show>
                      </Button>
                    )}
                  </Show>
                )
              }}
            </For>
          </div>
        </Show>
      </div>
    </Show>
  )
}
