import { createMemo, createResource, createUniqueId, For, onCleanup, Show } from "solid-js"
import type { MountedSession } from "@opencode/plugin/gui"
import { Session } from "@opencode/schema/session"
import { Markdown } from "@opencode/session-ui/markdown"
import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogBody, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { Icon } from "@opencode/ui/icon"
import { IconButton } from "@opencode/ui/icon-button"
import { Tabs } from "@opencode/ui/tabs"
import { Tooltip } from "@opencode/ui/tooltip"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { usePluginHost } from "@/runtime/plugin/host"
import { showToast } from "@/shell/notifications/toast"
import { sessionTodos } from "../composer/todos"
import { isFallbackTitle } from "@opencode/util/session-title-fallback"

export function SessionWorkButton(props: { session: MountedSession }) {
  const language = useLanguage()
  const dialog = useDialog()
  const id = createUniqueId()
  const lifetime = new AbortController()
  const label = () => language.t("session.work.label")

  onCleanup(() => {
    lifetime.abort()
    dialog.close(id)
  })

  return (
    <Tooltip value={label()} placement="bottom" class="shrink-0 flex">
      <IconButton
        type="button"
        size="large"
        variant="ghost-muted"
        icon={<Icon name="checklist" />}
        aria-label={label()}
        aria-haspopup="dialog"
        onClick={(event) => {
          const session = props.session

          event.currentTarget.focus({ preventScroll: true })
          void dialog.show(() => <SessionWorkDialog session={session} />, undefined, id, lifetime.signal)
        }}
      />
    </Tooltip>
  )
}

function SessionWorkDialog(props: { session: MountedSession }) {
  const language = useLanguage()
  const session = props.session
  const data = session.server.data.session
  const info = () => data.get(session.id)

  const title = () => {
    const name = info()?.title

    return name && !isFallbackTitle(name) ? name : language.t("session.tab.session")
  }

  const messages = createMemo(() => {
    const all = data.message.list(session.id)
    const boundary = info()?.revert?.messageID
    const end = boundary ? all.findIndex((message) => message.id === boundary) : -1

    return end < 0 ? all : all.slice(0, end)
  })

  const plan = createMemo(() => {
    const message = messages().findLast(
      (item) =>
        item.type === "assistant" &&
        item.agent === "plan" &&
        item.content.some((part) => part.type === "text" && part.text.trim()),
    )

    if (message?.type !== "assistant") return

    return message.content.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n\n")
  })

  const todos = createMemo(() => sessionTodos(messages()))
  const lifetime = new AbortController()
  onCleanup(() => lifetime.abort())

  const older = () => (
    <Show when={data.message.more(session.id)}>
      <Button
        size="small"
        variant="neutral"
        class="self-start"
        disabled={data.message.loading(session.id)}
        onClick={() =>
          void data.message.loadMore(session.id, { signal: lifetime.signal }).catch(() => {
            if (!lifetime.signal.aborted) showToast({ variant: "error", title: language.t("common.requestFailed") })
          })
        }
      >
        {language.t(data.message.loading(session.id) ? "common.loading" : "session.work.older")}
      </Button>
    </Show>
  )

  return (
    <Dialog size="large" fit>
      <DialogHeader>
        <DialogTitleGroup title={language.t("session.work.label")} description={<bdi dir="auto">{title()}</bdi>} />
      </DialogHeader>
      <DialogBody>
        <Tabs variant="line" defaultValue="plan" class="min-h-0 flex-1">
          <Tabs.List aria-label={language.t("session.work.label")} class="shrink-0 px-4">
            <Tabs.Trigger value="plan">{language.t("session.work.plan")}</Tabs.Trigger>
            <Tabs.Trigger value="tasks">{language.t("session.work.tasks")}</Tabs.Trigger>
            <Tabs.Trigger value="artifacts">{language.t("session.work.artifacts")}</Tabs.Trigger>
          </Tabs.List>
          <Tabs.Content value="plan" class="min-h-0" data-scrollable>
            <div class="flex flex-col gap-3 p-4">
              <Show
                when={plan()}
                fallback={
                  <>
                    <p class="text-13-regular text-v2-text-text-muted">{language.t("session.work.planEmpty")}</p>
                    {older()}
                  </>
                }
              >
                {(text) => (
                  <>
                    <p class="text-13-regular text-v2-text-text-muted">{language.t("session.work.planDescription")}</p>
                    <Markdown text={text()} dir="auto" />
                  </>
                )}
              </Show>
            </div>
          </Tabs.Content>
          <Tabs.Content value="tasks" class="min-h-0" data-scrollable>
            <div class="flex flex-col gap-3 p-4">
              <Show
                when={todos().length}
                fallback={
                  <>
                    <p class="text-13-regular text-v2-text-text-muted">{language.t("session.work.tasksEmpty")}</p>
                    {older()}
                  </>
                }
              >
                <ul class="divide-y divide-v2-border-border-base">
                  <For each={todos()}>
                    {(todo) => (
                      <li class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-13-regular">
                        <bdi dir="auto" class="min-w-0 flex-1 break-words">
                          {todo.content}
                        </bdi>
                        <span class="shrink-0 text-12-regular text-v2-text-text-muted">
                          {language.t(`session.work.task.${todo.status}`)}
                        </span>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
            </div>
          </Tabs.Content>
          <Tabs.Content value="artifacts" class="min-h-0" data-scrollable>
            <SessionWorkArtifacts session={session} />
          </Tabs.Content>
        </Tabs>
      </DialogBody>
    </Dialog>
  )
}

function SessionWorkArtifacts(props: { session: MountedSession }) {
  const language = useLanguage()
  const dialog = useDialog()
  const host = usePluginHost()
  const platform = usePlatform()
  const session = props.session
  const lifetime = new AbortController()
  onCleanup(() => lifetime.abort())

  const [artifacts, actions] = createResource(async () => {
    const result = await session.server.client.experimental.artifacts
      .list({ sessionID: Session.ID.make(session.id) }, { signal: lifetime.signal })
      .catch(() => undefined)

    return result?.data
  })

  const open = (href: string) => {
    if (host.links.open({ href, session })) return dialog.close()

    if (/^https?:\/\//i.test(href) && URL.canParse(href)) {
      platform.openExternal(href)

      return dialog.close()
    }

    showToast({ variant: "error", title: language.t("session.work.artifactUnavailable") })
  }

  return (
    <div class="flex flex-col gap-3 p-4">
      <Show when={!artifacts.loading} fallback={<p role="status">{language.t("common.loading")}</p>}>
        <Show
          when={artifacts.latest}
          fallback={
            <>
              <p role="status" class="text-13-regular text-v2-text-text-muted">
                {language.t("session.work.artifactsError")}
              </p>
              <Button size="small" variant="neutral" class="self-start" onClick={() => void actions.refetch()}>
                {language.t("common.retry")}
              </Button>
            </>
          }
        >
          {(items) => (
            <Show
              when={items().length}
              fallback={
                <p class="text-13-regular text-v2-text-text-muted">{language.t("session.work.artifactsEmpty")}</p>
              }
            >
              <ul class="flex flex-col gap-1">
                <For each={items()}>
                  {(item) => (
                    <li>
                      <Button variant="ghost" class="w-full !justify-start" onClick={() => open(item.url)}>
                        <Icon name="file-document" />
                        <bdi dir="auto" class="min-w-0 truncate">
                          {item.title || item.entry}
                        </bdi>
                      </Button>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          )}
        </Show>
      </Show>
    </div>
  )
}
