import { createMemo, createResource, createSignal, createUniqueId, For, onCleanup, Show } from "solid-js"
import type { MountedSession } from "@opencode/plugin/gui"
import { Schema } from "effect"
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
import { useGlobal } from "@/runtime/server/runtime"
import { WorkSettings } from "@/settings/work"
import { Textarea } from "@opencode/ui/textarea"
import { usePlatform } from "@/runtime/platform/platform"
import { usePluginHost } from "@/runtime/plugin/host"
import { showToast } from "@/shell/notifications/toast"
import { revealMatch } from "@/shell/navigation/reveal"
import { ServerConnection } from "@/runtime/server/registry"
import { sessionTodos } from "../composer/todos"
import { isFallbackTitle } from "@opencode/util/session-title-fallback"
import "./session-work.css"

const taskIcon = {
  completed: "circle-check",
  in_progress: "clock",
  pending: "clock",
  cancelled: "circle-ban-sign",
  failed: "circle-exclamation",
} as const

export function SessionWorkButton(props: { session: MountedSession }) {
  const language = useLanguage()
  const dialog = useDialog()
  const id = createUniqueId()
  const lifetime = new AbortController()

  const todos = createMemo(() => {
    const data = props.session.server.data.session

    return sessionTodos(data.message.list(props.session.id), data.get(props.session.id)?.revert?.messageID)
  })

  const done = createMemo(() => todos().filter((task) => task.status === "completed").length)

  const progress = () =>
    todos().length ? language.plural("session.todo.label", todos().length, { done: String(done()) }) : ""

  const label = () => [language.t("session.work.label"), progress()].filter(Boolean).join(" · ")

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
        icon={
          <Show when={todos().length} fallback={<Icon name="checklist" />}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <circle cx="8" cy="8" r="6" opacity=".22" />
              <circle
                cx="8"
                cy="8"
                r="6"
                pathLength="100"
                stroke-dasharray={`${(100 * done()) / todos().length} 100`}
                transform="rotate(-90 8 8)"
              />
            </svg>
          </Show>
        }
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
  const folders = useGlobal().folders
  const scope = () => folders.scope(session.server.id, session.id)
  const approved = () => folders.work.approved(scope().chat)
  const [draft, setDraft] = createSignal<string>()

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
    if (approved()) return approved()

    const update = messages().findLast(
      (item) =>
        item.type === "assistant" &&
        item.content.some(
          (part) => part.type === "tool" && part.name === "plan_update" && part.state.status === "completed",
        ),
    )

    const call =
      update?.type === "assistant" &&
      update.content.findLast(
        (part) => part.type === "tool" && part.name === "plan_update" && part.state.status === "completed",
      )

    if (
      call &&
      call.type === "tool" &&
      call.state.status === "completed" &&
      Schema.is(Schema.String)(call.state.input.plan)
    )
      return call.state.input.plan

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
  const done = createMemo(() => todos().filter((task) => task.status === "completed").length)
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
        <Tabs variant="line" defaultValue="plan" class="session-work min-h-0 flex-1">
          <Tabs.List aria-label={language.t("session.work.label")} class="shrink-0 px-4">
            <Tabs.Trigger value="plan">
              <Icon name="file-document" class="text-v2-state-fg-info" />
              {language.t("session.work.plan")}
            </Tabs.Trigger>
            <Tabs.Trigger value="tasks">
              <Icon name="checklist" class="text-v2-state-fg-success" />
              {language.t("session.work.tasks")}
              <Show when={todos().length}>
                <span class="work-count tabular-nums" dir="ltr">
                  {done()}/{todos().length}
                </span>
              </Show>
            </Tabs.Trigger>
            <Tabs.Trigger value="artifacts">
              <Icon name="archive" class="text-v2-state-fg-warning" />
              {language.t("session.work.artifacts")}
            </Tabs.Trigger>
          </Tabs.List>
          <Tabs.Content value="plan" class="min-h-0" data-scrollable>
            <div class="flex flex-col gap-3 p-4">
              <Show
                when={draft() === undefined}
                fallback={
                  <>
                    <Textarea
                      rows={9}
                      value={draft() ?? ""}
                      maxlength={12000}
                      aria-label={language.t("session.work.plan")}
                      onInput={(event) => setDraft(event.currentTarget.value)}
                    />
                    <div class="flex flex-wrap gap-2">
                      <Button
                        size="small"
                        variant="contrast"
                        disabled={!draft()?.trim()}
                        onClick={() => {
                          folders.work.approve(scope().chat, draft()?.trim() ?? "")
                          setDraft(undefined)
                        }}
                      >
                        {language.t("session.work.approve")}
                      </Button>
                      <Button size="small" variant="ghost" onClick={() => setDraft(undefined)}>
                        {language.t("common.cancel")}
                      </Button>
                    </div>
                  </>
                }
              >
                <Show
                  when={plan()}
                  fallback={
                    <>
                      <p class="text-13-regular text-v2-text-text-muted">{language.t("session.work.noPlan")}</p>
                      {older()}
                    </>
                  }
                >
                  {(text) => (
                    <>
                      <Show when={approved()}>
                        <p class="flex items-center gap-1 text-13-medium text-v2-state-fg-success">
                          <Icon name="circle-check" />
                          {language.t("session.work.approved")}
                        </p>
                      </Show>
                      <Markdown class="work-plan" text={text()} dir="auto" />
                    </>
                  )}
                </Show>
                <div class="flex flex-wrap gap-2">
                  <Button size="small" variant="neutral" onClick={() => setDraft(plan() ?? "")}>
                    <Icon name="edit" />
                    {language.t("common.edit")}
                  </Button>
                  <Show when={approved()}>
                    <Button size="small" variant="ghost" onClick={() => folders.work.approve(scope().chat, "")}>
                      {language.t("common.reset")}
                    </Button>
                  </Show>
                </div>
              </Show>
              <WorkSettings scope={scope()} />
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
                <div class="flex items-center gap-3">
                  <progress
                    class="work-progress"
                    aria-label={language.t("session.work.tasks")}
                    value={done()}
                    max={todos().length}
                  />
                  <span class="text-13-medium tabular-nums">{Math.round((done() / todos().length) * 100)}%</span>
                </div>
                <ul class="work-tasks">
                  <For each={todos()}>
                    {(todo) => (
                      <li data-status={todo.status} class="text-13-regular">
                        <Icon name={taskIcon[todo.status]} />
                        <bdi dir="auto" class="min-w-0 wrap-anywhere">
                          {todo.content}
                        </bdi>
                        <span class="work-status text-12-medium">
                          {language.t(
                            todo.status === "failed" ? "navigation.status.failed" : `session.work.task.${todo.status}`,
                          )}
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
      .list(
        { sessionID: Session.ID.make(session.id) },
        { signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(15000)]) },
      )
      .catch(() => undefined)

    if (!result?.data) return undefined
    const versions = new Map<string, number>()

    return result.data
      .toReversed()
      .map((item) => {
        const key = JSON.stringify([item.provider, item.title, item.entry])
        const version = (versions.get(key) ?? 0) + 1
        versions.set(key, version)

        return { ...item, version }
      })
      .reverse()
  })

  const unavailable = () => showToast({ variant: "error", title: language.t("session.work.artifactUnavailable") })

  const jump = (messageID: string) => {
    dialog.close()
    revealMatch({ server: ServerConnection.Key.make(session.server.id), id: session.id, messageID, query: "" })
  }

  const open = (href: string) => {
    if (host.links.open({ href, session })) return dialog.close()

    if (/^https?:\/\//i.test(href) && URL.canParse(href)) {
      platform.openExternal(href)

      return dialog.close()
    }

    unavailable()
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
              <ul class="divide-y divide-v2-border-border-base">
                <For each={items()}>
                  {(item) => (
                    <li class="flex min-w-0 flex-col gap-1 py-2">
                      <Button
                        variant="ghost"
                        class="w-full !justify-start"
                        title={item.entry}
                        onClick={() => open(item.url)}
                      >
                        <Icon name="file-document" class="text-v2-state-fg-warning" />
                        <bdi dir="auto" class="min-w-0 truncate">
                          {item.title || item.entry}
                        </bdi>
                        <span class="ms-auto shrink-0 text-12-regular text-v2-text-text-muted">
                          {language.t("settings.about.version", { version: String(item.version) })}
                        </span>
                      </Button>
                      <div class="flex flex-wrap gap-1">
                        <Show when={session.server.builtin && item.localPath} keyed>
                          {(path) => (
                            <>
                              <Show when={platform.saveFileCopy}>
                                <Button
                                  size="small"
                                  variant="ghost"
                                  onClick={() => void platform.saveFileCopy?.(path).catch(unavailable)}
                                >
                                  {language.t("session.fileMenu.saveAs")}
                                </Button>
                              </Show>
                              <Show when={platform.openPath}>
                                <Button
                                  size="small"
                                  variant="ghost"
                                  onClick={() => void platform.openPath?.(path).catch(unavailable)}
                                >
                                  {language.t("session.fileMenu.open")}
                                </Button>
                              </Show>
                              <Show when={platform.revealPath}>
                                <Button
                                  size="small"
                                  variant="ghost"
                                  onClick={() =>
                                    void platform.revealPath?.(path).then((ok) => {
                                      if (!ok) unavailable()
                                    }, unavailable)
                                  }
                                >
                                  {language.t("session.header.reveal.finder")}
                                </Button>
                              </Show>
                            </>
                          )}
                        </Show>
                        <Show when={item.messageID} keyed>
                          {(id) => (
                            <Button size="small" variant="ghost" onClick={() => jump(id)}>
                              {language.t("dialog.jump.title")}
                            </Button>
                          )}
                        </Show>
                      </div>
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
