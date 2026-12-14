import { createMemo, createSignal, onCleanup, Show, type JSX } from "solid-js"
import {
  createKeyed,
  MenuItem,
  Style,
  usePanel,
  type MountedSession,
  type Plugin,
  type SessionScreen,
} from "@opencode/plugin/gui"
import { BuiltinPanel } from "@opencode/plugin/gui/builtin"
import { VisualEditor } from "../visual"
import { Button } from "@opencode/ui/button"
import { Collapsible } from "@opencode/ui/collapsible"
import { Select } from "@opencode/ui/select"
import { TextField } from "@opencode/ui/text-field"
import { uuid } from "@opencode/util/uuid"
import { IOSVersionPattern, Simulator, type Device, type Inventory } from "./contract"
import type { Gesture } from "./action"
import styles from "./screen.css?inline"
import type definition from "./index"

const setup: Plugin.Setup<typeof definition> = (ctx) => {
  ctx.add(Style, styles)
  const available = ctx.use(Simulator)
  const key = `${ctx.id}:device`

  const tab = {
    id: "device",
    get title() {
      return ctx.t("title")
    },
  }

  ctx.add(MenuItem, (): MenuItem | undefined => {
    const session = ctx.sessions.current()

    if (!session?.local || !session.server.local || available().status !== "active") return undefined

    return {
      menu: "session.panel",
      id: "open",
      title: ctx.t("open"),
      opened: ctx.layout.state(key, session) !== "closed",
      icon: "globe",
      run: () => ctx.layout.open(key, session, { tab: "select" }),
    }
  })

  ctx.add(BuiltinPanel, {
    id: "device",
    region: "side",
    width: 380,
    list: (input) => (input.session.local && input.session.server.local && input.open.includes(tab.id) ? [tab] : []),
    render: (props) => (
      <Show when={`${props.session.key}\n${props.session.directory}`} keyed>
        {(_identity) => <DevicePicker session={props.session} screen={props.screen} />}
      </Show>
    ),
  })

  function DevicePicker(props: { session: MountedSession; screen: SessionScreen }) {
    const panel = usePanel()
    const saved = ctx.stores.device(props.session)
    const [inventory, setInventory] = createSignal<typeof Inventory.Type>()
    const [busy, setBusy] = createSignal(false)
    const [error, setError] = createSignal<"failed" | "stopped" | "controlFailed">()
    const [versionInput, setVersionInput] = createSignal("")
    const [downloadRequestFailed, setDownloadRequestFailed] = createSignal(false)

    const live = () => {
      const current = available()

      return current.status === "active" ? current.value : undefined
    }

    const devices = (): Device[] => {
      const current = inventory()

      return current?.status === "ready" ? [...current.devices] : []
    }

    const selected = () => devices().find((device) => device.id === saved.value?.id)

    const runtimes = createMemo(() =>
      [...new Set(devices().map((device) => device.runtime))].sort((a, b) =>
        b.localeCompare(a, undefined, { numeric: true }),
      ),
    )

    const runtime = () =>
      selected()?.runtime ?? runtimes().find((value) => value === saved.value?.runtime) ?? runtimes()[0]

    const download = () => live()?.state()

    const downloadStatus = () => {
      const state = download()

      if (!state || state.status === "idle") return

      return state.status === "installed" ? ctx.t("downloadInstalled", { runtime: state.runtime }) : ctx.t(state.status)
    }

    const downloadBusy = () => {
      const status = download()?.status

      return status === "downloading" || status === "installing" || status === "cancelling"
    }

    const invalidVersion = () => !!versionInput().trim() && !IOSVersionPattern.test(versionInput().trim())

    async function refresh() {
      const client = live()

      if (!client) return
      setBusy(true)
      setError(undefined)

      try {
        setInventory(await client.list())
      } catch {
        setError("failed")
      } finally {
        setBusy(false)
      }
    }

    async function boot() {
      const device = selected()
      const client = live()

      if (!device || !client) return
      setBusy(true)
      setError(undefined)

      try {
        await client.boot({ device: device.id })
        await refresh()
      } catch {
        setError("failed")
      } finally {
        setBusy(false)
      }
    }

    createKeyed(available, () => {
      if (download()?.status !== "installed") void refresh()
    })
    createKeyed(
      () => download()?.status === "installed",
      () => void refresh(),
    )

    return (
      <div class="flex size-full min-h-0 flex-col gap-2 overflow-y-auto p-2" data-scrollable data-simulator-panel>
        <div class="flex shrink-0 flex-wrap items-center gap-2">
          <Select
            aria-label={ctx.t("runtime")}
            placeholder={ctx.t("chooseRuntime")}
            options={runtimes()}
            current={runtime()}
            disabled={runtimes().length === 0}
            onSelect={(value) => {
              if (!value || value === runtime()) return

              setError(undefined)
              saved.set({ id: "", runtime: value })
            }}
          />
          <Select
            aria-label={ctx.t("device")}
            placeholder={ctx.t("choose")}
            options={devices().filter((device) => device.runtime === runtime())}
            current={selected()}
            disabled={!runtime()}
            value={(device) => device.id}
            label={(device) => `${device.name} · ${ctx.t(device.booted ? "online" : "offline")}`}
            onSelect={(device) => {
              setError(undefined)
              saved.set({ id: device?.id ?? "", runtime: device?.runtime ?? runtime() })
            }}
          />
          <Button size="small" variant="ghost" disabled={busy()} onClick={() => void refresh()}>
            {ctx.t("refresh")}
          </Button>
          <Show when={selected() && !selected()?.booted}>
            <Button size="small" variant="neutral" disabled={busy()} onClick={() => void boot()}>
              {ctx.t("boot")}
            </Button>
          </Show>
        </div>
        <div class="shrink-0" data-focus-scope>
          <Collapsible variant="ghost">
            <Collapsible.Trigger class="flex items-center gap-1">
              <Collapsible.Arrow />
              {ctx.t("downloadTitle")}
            </Collapsible.Trigger>
            <Collapsible.Content>
              <form
                class="flex flex-col items-start gap-2 p-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  const client = live()

                  if (!client || downloadBusy() || invalidVersion()) return

                  setDownloadRequestFailed(false)
                  void client.downloadRuntime({ version: versionInput().trim() || undefined }).catch(() => {
                    setDownloadRequestFailed(true)
                  })
                }}
              >
                <TextField
                  class="w-full"
                  label={ctx.t("runtime")}
                  description={ctx.t("downloadVersionHint")}
                  value={versionInput()}
                  onChange={setVersionInput}
                  readOnly={downloadBusy()}
                  validationState={invalidVersion() ? "invalid" : "valid"}
                  error={invalidVersion() ? ctx.t("downloadInvalidVersion") : undefined}
                />
                <Button
                  type="submit"
                  size="small"
                  variant="neutral"
                  disabled={!live() || downloadBusy() || invalidVersion()}
                >
                  {ctx.t("downloadInstall")}
                </Button>
              </form>
            </Collapsible.Content>
          </Collapsible>
          <Show when={downloadStatus()}>
            {(status) => (
              <div class="flex flex-wrap items-center gap-2">
                <p role="status" class="min-w-0 text-12-regular text-v2-text-text-secondary">
                  {status()}
                </p>
                <Show when={download()?.status === "downloading"}>
                  <Button
                    size="small"
                    variant="ghost"
                    onClick={() =>
                      void live()
                        ?.cancelRuntimeDownload()
                        .catch(() => setDownloadRequestFailed(true))
                    }
                  >
                    {ctx.t("downloadCancel")}
                  </Button>
                </Show>
              </div>
            )}
          </Show>
          <Show when={downloadRequestFailed()}>
            <p role="status">{ctx.t("downloadRequestFailed")}</p>
          </Show>
        </div>
        <Show when={error()}>{(reason) => <p role="status">{ctx.t(reason())}</p>}</Show>
        <Show
          when={inventory()}
          fallback={
            <Show when={!live()}>
              <p role="status">{ctx.t("missingTools")}</p>
            </Show>
          }
        >
          {(value) => {
            const status = () => value().status

            return (
              <Show
                when={status() === "ready"}
                fallback={
                  <div>
                    <p role="status">{ctx.t(status() === "ready" ? "unavailable" : status())}</p>
                    <Show when={status() === "missingXcode"}>
                      <Button
                        onClick={() =>
                          void live()
                            ?.openXcodeStore()
                            .catch(() => setError("failed"))
                        }
                      >
                        {ctx.t("getXcode")}
                      </Button>
                    </Show>
                    <Show when={status() === "missingTools"}>
                      <Button
                        disabled={busy()}
                        onClick={async () => {
                          setBusy(true)
                          setError(undefined)

                          try {
                            await live()?.installTools()
                            await refresh()
                          } catch {
                            setError("failed")
                          } finally {
                            setBusy(false)
                          }
                        }}
                      >
                        {ctx.t(busy() ? "settingUpTools" : "getTools")}
                      </Button>
                    </Show>
                  </div>
                }
              >
                <Show when={devices().length > 0} fallback={<p role="status">{ctx.t("empty")}</p>}>
                  <Show when={selected()?.booted && selected()?.id} keyed>
                    {(device) => (
                      <DeviceScreen
                        session={props.session}
                        screen={props.screen}
                        device={device}
                        source={`${selected()?.name} · iOS ${runtime()?.replace(/^iOS\s*/i, "")}`}
                        phone={selected()?.name.startsWith("iPhone") ?? false}
                        visible={panel.visible}
                        error={setError}
                      />
                    )}
                  </Show>
                </Show>
              </Show>
            )
          }}
        </Show>
      </div>
    )
  }

  function DeviceScreen(props: {
    session: MountedSession
    screen: SessionScreen
    device: string
    source: string
    phone: boolean
    visible: () => boolean
    error: (code: "failed" | "stopped" | "controlFailed" | undefined) => void
  }) {
    const [image, setImage] = createSignal("")
    const [ready, setReady] = createSignal(false)
    const [granted, setGranted] = createSignal(false)
    const [pending, setPending] = createSignal(false)
    let received: (() => void) | undefined
    const binding = uuid()
    let down: { pointer: number; x: number; y: number } | undefined

    const client = () => {
      const current = available()

      return current.status === "active" ? current.value : undefined
    }

    createKeyed(available, (current) => {
      let gone = false

      current.on("frame", (event) => {
        if (event.binding !== binding) return

        const consumed = () => {
          void current.frameConsumed({ binding, sequence: event.sequence }).catch(() => undefined)
        }

        const src = `data:image/jpeg;base64,${event.jpeg}`

        if (!props.visible() || src === image()) return consumed()
        received = consumed
        setImage(src)
      })
      current.on("stopped", (event) => {
        if (event.binding !== binding) return
        setImage("")
        props.error("stopped")
      })
      current.on("launched", (event) => {
        if (event.binding === binding) ctx.layout.open(key, props.session, { tab: "select" })
      })

      const bind = current.bind({
        binding,
        session: props.session.id,
        directory: props.session.directory,
        device: props.device,
      })

      void bind.then(
        () => {
          if (!gone) setReady(true)
        },
        () => {
          if (!gone) props.error("controlFailed")
        },
      )

      onCleanup(() => {
        gone = true
        setReady(false)
        setGranted(false)
        void bind.then(() => current.close({ binding })).catch(() => undefined)
      })
    })

    createKeyed(
      () => ready() && props.visible() && client(),
      (current) => {
        void current.show({ binding, visible: true }).catch(() => props.error("failed"))

        onCleanup(() => {
          received = undefined
          setImage("")
          void current.show({ binding, visible: false }).catch(() => undefined)
        })
      },
    )

    async function handoff() {
      const current = client()

      if (!current || !ready() || pending()) return
      setPending(true)
      props.error(undefined)

      try {
        const allow = !granted()
        const result = await current.grant({ binding, allowed: allow })
        setGranted(result)

        if (allow && !result) props.error("controlFailed")
      } catch {
        props.error("failed")
      } finally {
        setPending(false)
      }
    }

    const release: JSX.EventHandler<HTMLImageElement, PointerEvent> = (event) => {
      const start = down
      const current = client()

      if (!start || start.pointer !== event.pointerId) return
      down = undefined

      if (!current || !ready() || granted() || pending()) return

      const rect = event.currentTarget.getBoundingClientRect()

      const point = (x: number, y: number) => ({
        x: Math.max(0, Math.min(1, (x - rect.left) / rect.width)),
        y: Math.max(0, Math.min(1, (y - rect.top) / rect.height)),
      })

      const from = point(start.x, start.y)
      const to = point(event.clientX, event.clientY)

      const gesture: Gesture =
        Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8
          ? { type: "tap", at: to }
          : { type: "swipe", from, to }

      setPending(true)
      props.error(undefined)
      void current
        .gesture({ binding, gesture })
        .catch(() => props.error("failed"))
        .finally(() => setPending(false))
    }

    return (
      <>
        <div class="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            size="small"
            variant="neutral"
            disabled={!image()}
            onClick={() => {
              const screen = props.screen
              const session = props.session
              const src = image()
              const source = props.source

              if (!src) return
              ctx.dialogs.open((dialog) => (
                <VisualEditor
                  session={session}
                  screen={screen}
                  source={source}
                  t={(key) => ctx.t(key)}
                  close={() => dialog.close()}
                  load={async () => ({ src })}
                />
              ))
            }}
          >
            {ctx.t("visual.title")}
          </Button>
          <Button size="small" variant="neutral" disabled={!ready() || pending()} onClick={() => void handoff()}>
            {ctx.t(granted() ? "revoke" : "allow")}
          </Button>
          <Show when={granted()}>
            <span role="status">{ctx.t("controlling")}</span>
          </Show>
        </div>
        <div class="simulator-stage flex min-h-12 flex-1 items-center justify-center">
          <Show when={image()} fallback={<p role="status">{ctx.t("waiting")}</p>}>
            <div class="simulator-chassis" data-phone={props.phone}>
              <img
                src={image()}
                class="block touch-none select-none"
                onLoad={() => received?.()}
                onError={() => received?.()}
                alt={ctx.t("screen")}
                draggable={false}
                onPointerDown={(event) => {
                  if (event.button !== 0 || !event.isPrimary || granted() || pending()) return
                  down = { pointer: event.pointerId, x: event.clientX, y: event.clientY }
                  event.currentTarget.setPointerCapture(event.pointerId)
                }}
                onPointerUp={release}
                onPointerCancel={() => {
                  down = undefined
                }}
              />
            </div>
          </Show>
        </div>
      </>
    )
  }
}

export default setup
