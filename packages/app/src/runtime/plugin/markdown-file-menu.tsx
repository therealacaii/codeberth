import { createResource, For, Show } from "solid-js"
import { Portal } from "solid-js/web"
import { AppIcon } from "@opencode/ui/app-icon"
import { Menu } from "@opencode/ui/menu"
import type { MountedSession } from "@opencode/plugin/gui"
import type { MarkdownLocalFileMenu } from "@opencode/session-ui/context/markdown"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { showToast } from "@/shell/notifications/toast"

export type MarkdownFileMenuTarget = Parameters<MarkdownLocalFileMenu>[0] & {
  session: MountedSession
  web?: boolean
  selection?: string
}

export function MarkdownFileMenu(props: { target: MarkdownFileMenuTarget; onClose: () => void }) {
  const platform = usePlatform()
  const language = useLanguage()
  const target = props.target

  if (target.web && platform.fileMenu) {
    void platform
      .fileMenu({ kind: "link", path: target.path, selection: target.selection })
      .catch(() => showToast({ variant: "error", title: language.t("common.requestFailed") }))
      .finally(props.onClose)

    return null
  }

  const [actions] = createResource(() => platform.fileActions?.(target.path).catch(() => null) ?? null, {
    initialValue: null,
  })

  const available = () => (actions.state === "ready" || actions.state === "refreshing" ? actions.latest : null)
  const apps = () => available()?.apps ?? []
  const vscode = () => apps().find((app) => app.id === "com.microsoft.VSCode")

  const failed = () =>
    showToast({ variant: "error", title: language.t("common.requestFailed"), description: target.path })

  const open = (app?: string) => {
    if (!target.web || app) return void platform.openPath?.(target.path, app).catch(failed)

    if (!platform.openBrowser) return platform.openExternal(target.path)

    void platform.openBrowser(target.path).then((opened) => {
      if (!opened) failed()
    }, failed)
  }

  const copy = async (content: string) => {
    await (platform.writeClipboardText?.(content) ?? navigator.clipboard.writeText(content))
    showToast({ variant: "success", title: language.t("common.copied") })
  }

  const copyContents = async () => {
    const data = await target.session.server.client.file.read({
      path: target.path,
      location: target.session.location ?? { directory: target.session.directory },
    })

    const text = new TextDecoder("utf-8", { fatal: true }).decode(data)

    if (text.includes("\0")) throw new Error("Not a text file")
    await copy(text)
  }

  return (
    <Menu
      open
      modal={false}
      placement="bottom-start"
      gutter={2}
      onOpenChange={(open) => {
        if (!open) props.onClose()
      }}
    >
      <Portal>
        <Menu.Trigger
          as="span"
          aria-hidden="true"
          disabled
          class="pointer-events-none fixed size-px"
          style={{ left: `${target.x}px`, top: `${target.y}px` }}
        />
      </Portal>
      <Menu.Portal>
        <Menu.Content
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            target.focus?.focus({ preventScroll: true })
          }}
        >
          <Show when={target.web || (platform.openPath && available())}>
            <Menu.Item onSelect={() => open()}>
              {target.web ? language.t("session.linkMenu.open") : language.t("session.fileMenu.open")}
            </Menu.Item>
            <Show when={!target.web && vscode()}>
              {(app) => (
                <Menu.Item onSelect={() => open(app().path)}>
                  <AppIcon id="vscode" alt="" class="size-4" />
                  {language.t("session.fileMenu.openVSCode")}
                </Menu.Item>
              )}
            </Show>
            <Show when={platform.openPath && apps().length}>
              <Menu.Sub>
                <Menu.SubTrigger>{language.t("session.fileMenu.openWith")}</Menu.SubTrigger>
                <Menu.Portal>
                  <Menu.SubContent>
                    <For each={apps()}>
                      {(app) => <Menu.Item onSelect={() => open(app.path)}>{app.name}</Menu.Item>}
                    </For>
                  </Menu.SubContent>
                </Menu.Portal>
              </Menu.Sub>
            </Show>
            <Menu.Separator />
          </Show>
          <Show when={!target.web && available() && platform.saveFileCopy}>
            {(save) => (
              <Menu.Item onSelect={() => void save()(target.path).catch(failed)}>
                {language.t("session.fileMenu.saveAs")}
              </Menu.Item>
            )}
          </Show>
          <Menu.Item onSelect={() => void copy(target.path).catch(failed)}>
            {target.web ? language.t("session.linkMenu.copy") : language.t("session.location.copyPath")}
          </Menu.Item>
          <Show when={target.selection}>
            {(text) => (
              <Menu.Item onSelect={() => void copy(text()).catch(failed)}>
                {language.t("session.linkMenu.copySelection")}
              </Menu.Item>
            )}
          </Show>
          <Show when={!target.web && available()?.text}>
            <Menu.Item onSelect={() => void copyContents().catch(failed)}>
              {language.t("session.fileMenu.copyContents")}
            </Menu.Item>
          </Show>
          <Show when={!target.web}>
            <Menu.Item
              onSelect={() =>
                void platform.revealPath?.(target.path).then((revealed) => {
                  if (!revealed) failed()
                }, failed)
              }
            >
              {language.t("session.header.reveal.finder")}
            </Menu.Item>
          </Show>
        </Menu.Content>
      </Menu.Portal>
    </Menu>
  )
}
