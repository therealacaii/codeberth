import type { MountedSession } from "@opencode/plugin/gui"
import { Button } from "@opencode/ui/button"
import { Icon } from "@opencode/ui/icon"
import { IconButton } from "@opencode/ui/icon-button"
import { Menu } from "@opencode/ui/menu"
import { Predicate } from "effect"
import { createEffect, createSignal, For, onCleanup } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { usePluginHost } from "@/runtime/plugin/host"
import { useServerSDK } from "@/runtime/server/client"
import { useData } from "@/runtime/server/current"
import { showToast } from "@/shell/notifications/toast"

import { restartable, transitionServers, type Server, type ServerState } from "./server-machine"

export function DevelopmentServers(props: { session: MountedSession; visible: boolean }) {
  const platform = usePlatform()
  const ports = platform.localServerPorts

  if (!ports) return null
  const data = useData()
  const api = useServerSDK().api.shell
  const plugins = usePluginHost()
  const language = useLanguage()
  const directory = props.session.directory
  const location = props.session.location ?? { directory }
  const sessionID = props.session.id
  const [state, setState] = createSignal<ServerState>({ type: "ready", items: [] })
  const busy = () => state().type !== "ready"
  const lifetime = new AbortController()
  onCleanup(() => {
    lifetime.abort()
    setState((value) => transitionServers(value, { type: "disposed" }))
  })
  const failed = () => showToast({ title: language.t("session.server.failed") })

  createEffect(() => {
    if (!props.visible) return

    const shells = data.shell.list(location).flatMap((shell) => {
      const callID = shell.metadata.callID

      return shell.status === "running" &&
        shell.metadata.sessionID === sessionID &&
        Predicate.isString(callID) &&
        shell.pid
        ? [{ ...shell, callID, pid: shell.pid }]
        : []
    })

    if (!shells.length) {
      setState((value) => transitionServers(value, { type: "scan", found: [] }))

      return
    }

    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>

    const scan = async (attempt: number) => {
      const found = await Promise.all(
        shells.map(async (shell) => {
          const listeners = await ports(shell.pid).catch(() => [])

          if (!listeners.length || controller.signal.aborted) return []

          const output = await api
            .output(
              { location, id: shell.id, limit: 16384 },
              { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]) },
            )
            .then(
              (result) => result.data.output,
              () => "",
            )

          return listeners.flatMap(({ host, port }) => {
            const site = output.match(
              new RegExp(`https?://(?:localhost|127\\.0\\.0\\.1|0\\.0\\.0\\.0|\\[::1\\]):${port}(?!\\d)`, "i"),
            )

            if (
              !site &&
              !/\b(vite|next|nuxt|astro|webpack|http\.server|http-server|serve|dev|flask|uvicorn|runserver|rails|svelte-kit|gatsby|parcel)\b/i.test(
                shell.command,
              )
            )
              return []
            const url = `${site?.[0].startsWith("https:") ? "https" : "http"}://${host}:${port}`

            return [{ id: shell.id, url, command: shell.command, cwd: shell.cwd, callID: shell.callID }]
          })
        }),
      )

      if (controller.signal.aborted) return
      setState((value) => transitionServers(value, { type: "scan", found: found.flat() }))

      if (attempt < 8 && found.some((list) => !list.length))
        timer = setTimeout(() => void scan(attempt + 1), Math.min(500 * 2 ** attempt, 8000))
      else if (found.some((list) => list.length)) timer = setTimeout(() => void scan(attempt + 1), 5000)
    }

    void scan(0)
    onCleanup(() => {
      controller.abort()
      clearTimeout(timer)
    })
  })

  const manage = async (item: Server, restart: boolean) => {
    if (restart && !restartable(item.command)) return
    const next = transitionServers(state(), { type: "manage", item })

    if (next === state()) return
    setState(next)
    const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(10000)])
    const current = data.shell.get(item.id)

    try {
      if (current) {
        if (
          current.metadata.sessionID !== sessionID ||
          current.metadata.callID !== item.callID ||
          current.command !== item.command ||
          current.cwd !== item.cwd
        )
          return failed()
        await api.remove({ location, id: item.id }, { signal })
      }

      if (!restart) return

      await api.create(
        {
          command: item.command,
          cwd: item.cwd,
          location,
          metadata: { sessionID, callID: item.callID, background: true },
        },
        { signal },
      )
    } finally {
      setState((value) => transitionServers(value, { type: "settled", item }))
    }
  }

  return (
    <For each={state().items.filter((item) => data.shell.get(item.id)?.status === "running")}>
      {(item) => {
        return (
          <div data-slot="development-server" data-composer-pill>
            <span
              class="size-1.5 shrink-0 rounded-full bg-v2-state-fg-success"
              role="img"
              aria-label={language.t("session.child.status.running")}
            />
            <span dir="ltr" class="min-w-0 flex-1 truncate" title={item.url}>
              {item.url}
            </span>
            <Button
              size="small"
              variant="ghost"
              onClick={() => {
                if (!plugins.links.open({ session: props.session, href: item.url, origin: "development-server" }))
                  failed()
              }}
            >
              {language.t("session.server.open")}
            </Button>
            <Menu placement="top-end">
              <Menu.Trigger
                as={IconButton}
                icon={<Icon name="outline-dots" />}
                variant="ghost"
                aria-label={language.t("common.moreOptions")}
                disabled={!!busy()}
              />
              <Menu.Portal>
                <Menu.Content>
                  <Menu.Item onSelect={() => platform.openExternal(item.url)}>
                    {language.t("session.linkMenu.open")}
                  </Menu.Item>
                  <Menu.Item
                    onSelect={() =>
                      void (
                        platform.writeClipboardText?.(item.url) ??
                        navigator.clipboard?.writeText(item.url) ??
                        Promise.reject()
                      ).catch(failed)
                    }
                  >
                    {language.t("session.linkMenu.copy")}
                  </Menu.Item>
                  <Menu.Separator />
                  <Menu.Item
                    disabled={!restartable(item.command)}
                    onSelect={() => void manage(item, true).catch(failed)}
                  >
                    {language.t("error.page.action.restart")}
                  </Menu.Item>
                  <Menu.Item onSelect={() => void manage(item, false).catch(failed)}>
                    {language.t("session.activity.shell.stop")}
                  </Menu.Item>
                </Menu.Content>
              </Menu.Portal>
            </Menu>
          </div>
        )
      }}
    </For>
  )
}
