import { useCommand, useLanguage, useSettings } from "@opencode/app/desktop"
import { Switch } from "@opencode/ui/switch"
import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { Icon } from "@opencode/ui/icon"
import { createResource, createSignal, For, onCleanup, onMount, Show } from "solid-js"
import type { ElectronAPI } from "./api-types"

const panes = ["disk", "notifications", "apps", "accessibility", "microphone", "camera", "network", "location"] as const

type Pane = (typeof panes)[number]

export function DesktopAccess(props: { api: ElectronAPI; version: string; onDone: () => void }) {
  const command = useCommand()
  const language = useLanguage()
  const dialog = useDialog()

  const key = `codeberth.macAccess.${props.version}`

  function show(resume: boolean, done?: () => void) {
    void dialog.push(() => <AccessPanel api={props.api} resume={resume} storageKey={key} />, done)
  }

  command.register("desktop-access", () => [
    {
      id: "desktop.access",
      title: language.t("macAccess.title"),
      category: language.t("command.category.settings"),
      onSelect: () => show(false),
    },
  ])

  onMount(() => {
    const marker = localStorage.getItem(key)

    if (marker === "seen") return props.onDone()

    localStorage.setItem(key, "seen")
    show(marker === "resume", props.onDone)
  })

  return null
}

export function AccessPanel(props: { api: ElectronAPI; resume?: boolean; storageKey: string }) {
  const language = useLanguage()
  const preferences = useSettings()
  const dialog = useDialog()
  const [access, { refetch }] = createResource(() => props.api.privacyAccess().catch(() => undefined))
  const [error, setError] = createSignal<Pane>()
  const [busy, setBusy] = createSignal<Pane>()
  const [folders, setFolders] = createSignal<string[]>([])
  const [tested, setTested] = createSignal(false)
  const [settings, setSettings] = createSignal(false)

  const refresh = () => {
    setTested(false)
    void refetch()
  }

  window.addEventListener("focus", refresh)
  onCleanup(() => window.removeEventListener("focus", refresh))

  const title = (pane: Pane) =>
    pane === "notifications" ? language.t("settings.tab.notifications") : language.t(`macAccess.${pane}`)

  const description = (pane: Pane) => {
    if (pane === "notifications") return language.t("settings.general.notifications.agent.description")

    if (pane === "microphone" || pane === "camera")
      return language.t(`desktop.${pane}Usage`).replaceAll("OpenCode", "Codeberth")

    return language.t(`macAccess.${pane}Hint`)
  }

  const actionLabel = (pane: Pane) => {
    if (pane === "disk") return language.t("dialog.directory.action.selectFolder")

    if (pane === "notifications") return language.t("macAccess.test")

    return language.t("macAccess.allow")
  }

  const status = (pane: Pane) => {
    if (access.state !== "ready" && access.state !== "refreshing") return
    const current = access.latest

    if (!current) return

    if (pane === "accessibility") return current.accessibility ? "granted" : "denied"

    if (pane === "microphone" || pane === "camera" || pane === "notifications" || pane === "location")
      return current[pane]
  }

  async function run(pane: Pane, action: () => Promise<void>) {
    if (busy()) return
    setBusy(pane)
    setError(undefined)
    await action().catch(() => setError(pane))
    setBusy(undefined)
  }

  async function request(pane: Pane) {
    if (pane === "disk") {
      const paths = await props.api.openDirectoryPicker({ multiple: true, title: actionLabel(pane) })

      if (paths) setFolders(Array.isArray(paths) ? paths : [paths])

      return
    }

    if (pane === "notifications") {
      setTested(false)
      const delivered = await props.api.testNotification(language.t("macAccess.test"))
      await refetch()
      setTested(delivered)

      if (!delivered) setError(pane)

      return
    }

    if (pane === "camera") await props.api.requestCamera()

    if (pane === "microphone") await props.api.requestMicrophone()
    await refetch()
  }

  const grid = () => (
    <div class="desktop-access-grid">
      <For each={panes}>
        {(pane) => (
          <section
            aria-label={title(pane)}
            class="flex min-w-0 flex-col gap-2 rounded-xl border border-v2-border-border-base bg-v2-background-bg-layer-01 p-3"
          >
            <div class="min-w-0 flex-1">
              <h3 class="text-14-medium">{title(pane)}</h3>
              <Show
                when={pane === "notifications"}
                fallback={<p class="mt-1 text-13-regular text-v2-text-text-secondary">{description(pane)}</p>}
              >
                <Switch
                  class="mt-1"
                  checked={preferences.notifications.agent()}
                  onChange={(checked) => preferences.notifications.setAgent(checked)}
                >
                  {language.t("notification.session.responseReady.title")}
                </Switch>
              </Show>
              <Show when={pane === "disk" && folders().length}>
                <p class="mt-1 text-12-regular text-v2-text-text-secondary" dir="auto">
                  {folders()
                    .map((path) => path.split("/").at(-1))
                    .join(", ")}
                </p>
              </Show>
              <Show when={error() === pane}>
                <p role="alert" class="text-13-regular text-v2-state-fg-danger">
                  {pane === "notifications" ? language.t("macAccess.unconfirmed") : language.t("common.requestFailed")}
                </p>
              </Show>
            </div>
            <div class="flex max-w-full flex-wrap items-center gap-2">
              <Show when={status(pane) === "granted"}>
                <span role="status" class="flex items-center gap-1 text-13-medium text-v2-state-fg-success">
                  <Icon name="circle-check" size="small" />
                  {language.t("macAccess.allowed")}
                </span>
              </Show>
              <Show when={["denied", "restricted", "not-determined"].includes(status(pane) ?? "")}>
                <span role="status" class="text-13-regular text-v2-text-text-secondary">
                  {language.t("usage.native.permission")}
                </span>
              </Show>
              <Show when={!status(pane) || status(pane) === "unknown"}>
                <span role="status" class="text-13-regular text-v2-text-text-secondary">
                  {language.t("macAccess.verify")}
                </span>
              </Show>
              <Show
                when={
                  pane === "disk" ||
                  pane === "notifications" ||
                  ((pane === "camera" || pane === "microphone") && status(pane) === "not-determined")
                }
              >
                <Button
                  variant="neutral"
                  size="small"
                  disabled={!!busy()}
                  onClick={() => void run(pane, () => request(pane))}
                >
                  <Show when={pane === "notifications" && tested()}>
                    <Icon name="check" size="small" />
                  </Show>
                  {pane === "notifications" && busy() === pane ? language.t("common.loading") : actionLabel(pane)}
                </Button>
              </Show>
              <Button
                size="small"
                variant="ghost"
                aria-label={`${language.t("desktop.backgroundNotice.openSettings")} · ${title(pane)}`}
                disabled={!!busy()}
                onClick={() =>
                  void run(pane, async () => {
                    if (await props.api.privacySettings(pane)) setSettings(true)
                    else setError(pane)
                  })
                }
              >
                {language.t("desktop.menu.settings")}
                <Icon name="arrow-up-right" size="small" />
              </Button>
            </div>
          </section>
        )}
      </For>
    </div>
  )

  const restart = () => (
    <Show when={settings()}>
      <Button
        variant="neutral"
        disabled={!!busy()}
        onClick={() => {
          localStorage.setItem(props.storageKey, "resume")
          props.api.relaunch()
        }}
      >
        {language.t("macAccess.restart")}
      </Button>
    </Show>
  )

  if (props.resume === undefined)
    return (
      <>
        <div class="settings-tab-header">
          <h2 class="settings-tab-title">{language.t("macAccess.title")}</h2>
        </div>
        <div class="settings-tab-body flex flex-col gap-3">
          {grid()}
          {restart()}
        </div>
      </>
    )

  return (
    <Dialog size="x-large" containerClass="desktop-access">
      <DialogHeader>
        <DialogTitleGroup
          title={language.t("macAccess.title")}
          description={language.t(props.resume ? "macAccess.resumed" : "macAccess.intro")}
        />
      </DialogHeader>
      <DialogBody>
        <div class="min-h-0 w-full overflow-y-auto px-4 pb-2" data-scrollable>
          {grid()}
        </div>
      </DialogBody>
      <DialogFooter>
        <div class="flex w-full flex-wrap items-center justify-end gap-2">
          {restart()}
          <Button variant="contrast" onClick={() => void dialog.close()}>
            {language.t("common.close")}
          </Button>
        </div>
      </DialogFooter>
    </Dialog>
  )
}
