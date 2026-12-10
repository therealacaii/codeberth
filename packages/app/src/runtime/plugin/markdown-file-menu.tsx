import { createResource, For, Show } from "solid-js"
import { Portal } from "solid-js/web"
import { AppIcon } from "@opencode/ui/app-icon"
import { Menu } from "@opencode/ui/menu"
import type { MountedSession } from "@opencode/plugin/gui"
import type { MarkdownLocalFileMenu } from "@opencode/session-ui/context/markdown"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { showToast } from "@/shell/notifications/toast"

export type MarkdownFileMenuTarget = Parameters<MarkdownLocalFileMenu>[0] & { session: MountedSession }

export function MarkdownFileMenu(props: { target: MarkdownFileMenuTarget; onClose: () => void }) {
  const platform = usePlatform()
  const language = useLanguage()
  const target = props.target

  const [actions] = createResource(() => platform.fileActions?.(target.path).catch(() => null) ?? null, {
    initialValue: null,
  })

  const apps = () => actions.latest?.apps ?? []
  const vscode = () => apps().find((app) => app.id === "com.microsoft.VSCode")

  const failed = () =>
    showToast({ variant: "error", title: language.t("common.requestFailed"), description: target.path })

  const open = (app?: string) => void platform.openPath?.(target.path, app).catch(failed)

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
          <Show when={platform.openPath && actions.latest}>
            <Menu.Item onSelect={() => open()}>{language.t("session.fileMenu.open")}</Menu.Item>
            <Show when={vscode()}>
              {(app) => (
                <Menu.Item onSelect={() => open(app().path)}>
                  <AppIcon id="vscode" alt="" class="size-4" />
                  {language.t("session.fileMenu.openVSCode")}
                </Menu.Item>
              )}
            </Show>
            <Show when={apps().length}>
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
          <Show when={actions.latest && platform.saveFileCopy}>
            {(save) => (
              <Menu.Item onSelect={() => void save()(target.path).catch(failed)}>
                {language.t("session.fileMenu.saveAs")}
              </Menu.Item>
            )}
          </Show>
          <Menu.Item onSelect={() => void copy(target.path).catch(failed)}>
            {language.t("session.location.copyPath")}
          </Menu.Item>
          <Show when={actions.latest?.text}>
            <Menu.Item onSelect={() => void copyContents().catch(failed)}>
              {language.t("session.fileMenu.copyContents")}
            </Menu.Item>
          </Show>
          <Menu.Item
            onSelect={() =>
              void platform.revealPath?.(target.path).then((revealed) => {
                if (!revealed) failed()
              }, failed)
            }
          >
            {language.t("session.header.reveal.finder")}
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu>
  )
}
