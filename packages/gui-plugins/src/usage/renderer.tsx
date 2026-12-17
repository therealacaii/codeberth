import {
  Command,
  ComposerPill,
  createKeyed,
  MenuItem,
  Style,
  type MountedSession,
  type Plugin,
} from "@opencode/plugin/gui"
import { Portal } from "solid-js/web"
import { createRefresh } from "./refresh"
import css from "./quota.css?inline"
import cacheCSS from "./cache.css?inline"
import { usageConnection, usageIndicator, watchUsage } from "@opencode/client/solid"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { BuiltinPanel, type BuiltinPanelTab, BuiltinSlot, onIdle } from "@opencode/plugin/gui/builtin"
import { createMemo, createSignal, For, lazy, onCleanup, Show, Suspense } from "solid-js"
import { Hash } from "effect"
import { transition, type State } from "./alerts-machine"
import type Usage from "./index"
import type { ReturnView } from "./analytics"
import { Header } from "./header"
import { cacheClock, cacheReuse } from "./cache"

const setup: Plugin.Setup<typeof Usage> = (ctx) => {
  ctx.add(Style, css)
  ctx.add(Style, cacheCSS)
  const Panel = lazy(() => import("./panel"))
  const views = new Map<string, ReturnView>()
  const [report, openReport] = createSignal<{ key: string }>()

  createKeyed(
    () =>
      ctx.sessions
        .list()
        .map((session) => JSON.stringify([session.key, session.location?.directory, session.location?.workspaceID])),
    (keys) => {
      const open = new Set(keys)

      for (const key of views.keys()) {
        if (!open.has(key)) views.delete(key)
      }
    },
  )

  onCleanup(onIdle(() => void Panel.preload()))

  const tab: BuiltinPanelTab = {
    id: "overview",
    get title() {
      return ctx.t("title")
    },
    closable: "hover",
  }

  const key = `${ctx.id}:${tab.id}`
  const [snapshot, publish] = createSignal<UsageLimits.Snapshot | null>(null)
  const [paid, setPaid] = createSignal<{ sessionID: string; connectionID: string }>()

  const [updates, setUpdates] = createSignal<{
    data: MountedSession["server"]["data"]
    directory: string
    refresh: ReturnType<typeof createRefresh>
  }>()

  createKeyed(
    () => {
      const session = ctx.sessions.current()
      const location = session?.location
      const server = session?.server

      if (!location || !server?.connected || !server.data.location.flag("native_usage", location)) return

      return { data: server.data, client: server.client, location }
    },
    (source) => {
      const controller = new AbortController()
      const refresh = createRefresh(source, snapshot, controller.signal, () => true)
      setUpdates({ data: source.data, directory: source.location.directory, refresh })
      onCleanup(
        watchUsage(source.data, source.client, source.location, (value, failed) => {
          if (!failed) publish(value)
        }),
      )
      onCleanup(() => {
        controller.abort()
        setUpdates(undefined)
        publish(null)
      })

      const settings = ctx.stores.alerts
      onCleanup(
        source.data.on("usage.updated", (event) => {
          const change = event.data.switched

          if (
            event.location?.directory !== source.location.directory ||
            event.location.workspaceID !== undefined ||
            !change?.sessionID
          )
            return
          const returning = paid()?.sessionID === change.sessionID

          if (returning) setPaid(undefined)

          if (change.sessionID !== ctx.sessions.current()?.id) return
          const row = snapshot()?.activity.find((item) => item.connection.id === change.connectionID)?.connection
          const name = row && (row.ordinal ? `${row.name} #${row.ordinal}` : row.name)

          if (change.reason !== "backup") {
            if (returning) ctx.toast.show({ title: ctx.t("switched"), description: name })

            return
          }

          setPaid({ sessionID: change.sessionID, connectionID: change.connectionID })
          ctx.toast.show({
            title: ctx.t("backup"),
            description: [name, ctx.t("backupReturn")].filter(Boolean).join(" · "),
          })
        }),
      )

      // Start from the current snapshot when the user subscribes or changes thresholds.
      createKeyed(
        () =>
          settings.value.enabled.length
            ? JSON.stringify([settings.value, ctx.stores.display.value.hidden, ctx.stores.rows.value.hidden])
            : undefined,
        () => {
          let state: State = { status: "initial", levels: new Map(), muted: new Map() }

          function dispatch(event: Parameters<typeof transition>[1], sessionID?: string) {
            const result = transition(
              state,
              event,
              {
                ...settings.value,
                hidden: ctx.stores.display.value.hidden,
                hiddenRows: ctx.stores.rows.value.hidden,
              },
              Date.now(),
            )

            state = result.state

            if (!result.effects.length || typeof Notification === "undefined" || Notification.permission === "denied")
              return

            const session = ctx.sessions.current()

            if (
              !session ||
              session.server.data !== source.data ||
              session.location?.directory !== source.location.directory
            )
              return

            const server = session.server.id
            const locale = ctx.locale.locale() === "zht" ? "zh-TW" : ctx.locale.locale()

            for (const effect of result.effects) {
              const row = snapshot()?.activity.find((item) => item.connection.id === effect.connection)?.connection
              const name = row && (row.ordinal ? `${row.name} #${row.ordinal}` : row.name)

              const percent =
                effect.percent === undefined
                  ? undefined
                  : (effect.percent / 100).toLocaleString(locale, {
                      style: "percent",
                      maximumFractionDigits: 2,
                    })

              const label = effect.kind === "low" ? ctx.t("left") : ctx.t(effect.kind)

              void ctx.attention.notify({
                id: `${Hash.string(JSON.stringify([server, source.location.directory]))}:${effect.id}`,
                variant: "subscription",
                title: [ctx.t("title"), name].filter(Boolean).join(" · "),
                message: [label, percent].filter(Boolean).join(" · "),
                session: { server, id: sessionID ?? session.id },
                onActivate: () => {
                  const current = ctx.sessions.current()

                  if (current?.server.data === source.data && current.location?.directory === source.location.directory)
                    ctx.layout.open(key, current, { tab: "select" })
                },
              })
            }
          }

          onCleanup(
            watchUsage(source.data, source.client, source.location, (value, failed) => {
              if (value) dispatch({ type: "snapshot", snapshot: value })

              if (failed) dispatch({ type: "failure" })
            }),
          )
          onCleanup(
            source.data.on("usage.updated", (event) => {
              if (event.location?.directory !== source.location.directory || event.location.workspaceID !== undefined)
                return

              const change = event.data.switched

              if (change) dispatch({ type: "switched", connection: change.connectionID }, change.sessionID)
            }),
          )
        },
      )
    },
    {
      equals: (prev, next) =>
        prev.data === next.data &&
        prev.client === next.client &&
        prev.location.directory === next.location.directory &&
        prev.location.workspaceID === next.location.workspaceID,
    },
  )

  const current = createMemo(() => {
    const data = snapshot()
    const model = ctx.screen.current()?.composer.model()
    const session = ctx.sessions.current()

    if (!data || !model || !session) return

    const temporary = paid()

    const row =
      (temporary &&
        temporary.sessionID === session.id &&
        data.activity.find(
          (item) => item.connection.providerID === model.providerID && item.connection.id === temporary.connectionID,
        )) ||
      usageConnection(data, model.providerID, model.modelID)

    if (!row) return

    const connection = row.connection
    const name = connection.name + (connection.ordinal ? ` #${connection.ordinal}` : "")
    const indicator = usageIndicator(data, row, model.modelID)
    const quota = indicator.quota
    const failure = indicator.failure
    const locale = ctx.locale.locale() === "zht" ? "zh-TW" : ctx.locale.locale()

    const amount = () => {
      if (connection.needsAuth) return ctx.t("auth")

      if (failure) return ctx.t(failure.error === "unavailable" ? "unavailableMetric" : (failure.error ?? "limited"))

      if (data.privacy?.analytics === false && quota?.remaining === undefined) return ctx.t("unknown")

      if (!quota || quota.remaining === undefined)
        return `${row.requests.length.toLocaleString(locale)} / ${(60).toLocaleString(locale, { style: "unit", unit: "second" })}`

      if (quota.unit === "percent") {
        const used = ctx.stores.display.value.used
        const percent = (used ? (quota.used ?? 100 - quota.remaining) : quota.remaining) / 100
        const text = percent.toLocaleString(locale, { style: "percent", maximumFractionDigits: 2 })

        return ctx.stores.rows.value.bare ? text : `${ctx.t(used ? "used" : "left")}: ${text}`
      }

      const unit = quota.unit === "tokens" || quota.unit === "credits" ? quota.unit : "requests"
      const source = quota.source === "manual" ? `${ctx.t("manual")} · ` : ""

      return `${source}${ctx.t("left")}: ${quota.remaining.toLocaleString(locale)} ${ctx.t(unit)}`
    }

    const reset = indicator.reset

    const detail = reset
      ? `${ctx.t(failure ? "retry" : "reset")}: ${new Date(reset).toLocaleString(locale)}`
      : undefined

    const label = amount()

    const title = [ctx.t("title"), name, label, quota?.conflict && ctx.t("conflict"), detail]
      .filter(Boolean)
      .join(" · ")

    const run = () => ctx.layout.open(key, session, { tab: "select" })

    return {
      session,
      id: connection.id,
      oauth: connection.method === "oauth",
      name,
      title,
      run,
    }
  })

  // Cache reuse comes from the chat, including local models with no quota card.
  const cacheSession = createMemo(() => {
    const session = ctx.sessions.current()

    if (!session || !snapshot()) return

    return { session, oauth: current()?.oauth ?? false }
  })

  const cache = cacheClock(cacheSession)

  function metrics(value: ReturnType<typeof cache>, mismatch = false) {
    const reuse = cacheReuse(value?.share)
    const ttl = !value ? "TTL —" : value.expired ? ctx.t("cacheExpired", { time: value.text }) : `TTL ~${value.text}`
    const share = reuse ? `${reuse.percent} · ${ctx.t(reuse.band)}` : ctx.t("unknown")
    const label = `${ttl} · ${reuse ? `${ctx.t("cacheName")} ${share}` : ctx.t("cacheUnknown")}`
    const tone = mismatch || value?.expired ? "danger" : value?.low ? "warning" : value ? "success" : undefined

    return { ttl, share, label, tone } as const
  }

  ctx.add(ComposerPill, {
    id: "usage",
    show: (input) => {
      const item = cacheSession()

      if (!item || item.session.key !== input.session.key) return

      const last = cache()
      const selected = input.screen.composer.model()

      const mismatch =
        !!last && !!selected && (last.route.id !== selected.modelID || last.route.providerID !== selected.providerID)

      const view = metrics(last, mismatch)

      return {
        label: view.label,
        title: mismatch ? ctx.t("cacheMismatch") : view.label,
        icon: "server",
        tone: view.tone,
      }
    },
    menu(input) {
      const [detail, setDetail] = createSignal<string>()
      const [hover, setHover] = createSignal<string>()
      const [above, setAbove] = createSignal(true)
      let menu: HTMLDivElement | undefined

      function preview(id: string) {
        if (menu) {
          const box = menu.getBoundingClientRect()
          setAbove(box.top >= window.innerHeight - box.bottom)
        }

        setHover(id)
      }

      const data = input.session.server.data.session

      const rows = () =>
        data
          .list()
          .filter((row) => row.parentID === input.session.id && !row.time.archived)
          .sort((a, b) => a.time.updated - b.time.updated || a.id.localeCompare(b.id))

      const row = (id: string, child = false) => {
        const clock = child ? cacheClock(cacheSession, id) : cache

        const mismatch = () => {
          const selected = input.screen.composer.model()
          const last = clock()

          return (
            !child &&
            !!last &&
            !!selected &&
            (last.route.id !== selected.modelID || last.route.providerID !== selected.providerID)
          )
        }

        const view = () => metrics(clock(), mismatch())
        const title = () => data.get(id)?.title ?? ctx.t("unknown")
        const expanded = () => (detail() ?? hover()) === id

        function toggle() {
          if (detail() !== id) preview(id)
          setHover(undefined)
          setDetail(detail() === id ? undefined : id)
        }

        return (
          <div class="qg-cache-row">
            <div class="qg-cache-row-heading">
              <Show when={child}>
                <span class="qg-cache-busy" data-busy={data.status(id) === "running" ? "true" : "false"} />
              </Show>
              <button
                type="button"
                class={`qg-cache-indicator qg-cache-${view().tone ?? "neutral"}`}
                aria-label={`${ctx.t("cacheHeading")} · ${title()}`}
                aria-expanded={expanded()}
                onClick={toggle}
                onPointerEnter={() => preview(id)}
                onPointerLeave={() => setHover(undefined)}
              />
              <button
                type="button"
                class="qg-cache-identity"
                aria-label={`${ctx.t("cacheShare")} · ${title()} · ${view().label}`}
                onFocus={(event) => {
                  if (event.currentTarget.matches(":focus-visible")) preview(id)
                }}
                onBlur={() => setHover(undefined)}
                onClick={() => {
                  const session = input.session

                  const target = JSON.stringify([
                    session.key,
                    session.location?.directory,
                    session.location?.workspaceID,
                  ])

                  views.set(target, {
                    period: "week",
                    metric: "total",
                    from: "",
                    to: "",
                    connection: "",
                    dimension: "time",
                    filters: [{ field: "session", key: id }],
                    page: 0,
                    sort: "last",
                    ascending: false,
                    scroll: 0,
                    tree: false,
                    top: false,
                  })
                  openReport({ key: session.key })
                  ctx.layout.open(key, session, { tab: "select" })
                  input.close()
                }}
              >
                <span class="qg-cache-identity-text">
                  <span class="qg-cache-primary">
                    <Show when={data.get(id)?.agent}>{(agent) => <span class="qg-cache-agent">{agent()}</span>}</Show>
                    <span class="qg-cache-title">{title()}</span>
                  </span>
                  <span class="qg-cache-model">{clock()?.route.id ?? data.get(id)?.model?.id}</span>
                </span>
                <span
                  class="qg-cache-metrics"
                  onPointerEnter={() => preview(id)}
                  onPointerLeave={() => setHover(undefined)}
                >
                  <span classList={{ "qg-cache-elapsed": clock()?.expired }}>{view().ttl.replace(/^TTL /, "")}</span> ·{" "}
                  {view().share}
                </span>
              </button>
            </div>
            <Show when={expanded()}>
              <div class="qg-cache-tooltip" data-above={above()} role="tooltip">
                <Show when={mismatch()}>{ctx.t("cacheMismatch")}</Show>
                <strong>{view().label}</strong>
                <Show when={clock()}>
                  {(value) => (
                    <>
                      <span>{ctx.t("cacheExpiry", { time: new Date(value().expires).toLocaleTimeString() })}</span>
                      <span>
                        {ctx.t("read")}: {value().cache.read} · {ctx.t("write")}: {value().cache.write}
                      </span>
                    </>
                  )}
                </Show>
              </div>
            </Show>
          </div>
        )
      }

      return (
        <div class="qg-cache-menu" ref={menu}>
          <div class="qg-cache-heading">
            <span class="qg-cache-heading-title">{ctx.t("cacheHeading")}</span>
            <button
              type="button"
              class="qg-cache-info"
              aria-label={ctx.t("cacheInfo")}
              aria-expanded={detail() === "info"}
              onClick={() => setDetail(detail() === "info" ? undefined : "info")}
            >
              ⓘ
            </button>
          </div>
          <Show when={detail() === "info"}>
            <p>{ctx.t("cacheAbout")}</p>
            <p>{ctx.t("cachePrimary")}</p>
            <p>{ctx.t("cacheLegend")}</p>
          </Show>
          <div class="qg-cache-children">
            <For each={rows()}>{(item) => row(item.id, true)}</For>
          </div>
          <hr />
          <Show when={input.session.id}>{(id) => row(id())}</Show>
        </div>
      )
    },
  })

  ctx.add(BuiltinSlot, {
    at: "session.header",
    order: 9,
    render: (input) => (
      <Show when={input.active && ctx.sessions.current()?.key === input.session.key && snapshot()}>
        {(value) => {
          const header = () => (
            <Header
              input={input}
              current={current()}
              snapshot={value()}
              run={() => ctx.layout.open(key, input.session, { tab: "select" })}
            />
          )

          return (
            <Show when={input.sharedHeader} fallback={header()}>
              {(mount) => <Portal mount={mount()}>{header()}</Portal>}
            </Show>
          )
        }}
      </Show>
    ),
  })

  ctx.add(Command, (): Command | undefined => {
    const session = ctx.sessions.current()

    if (!session?.location || !session.server.data.location.flag("native_usage", session.location)) return

    return {
      id: "open",
      title: tab.title,
      group: ctx.t("command.category.view"),
      bind: "mod+shift+u",
      editable: true,
      run: () => ctx.layout.open(key, session, { tab: "select" }),
    }
  })

  ctx.add(BuiltinPanel, {
    id: "main",
    region: "side",
    list: (input) => (input.open.includes(tab.id) ? [tab] : []),
    render: (props) => (
      <Suspense>
        <Show keyed when={report()?.key === props.session.key ? report() : true}>
          {(_report) => (
            <Panel session={props.session} composer={props.screen.composer} views={views} updates={updates()} />
          )}
        </Show>
      </Suspense>
    ),
  })
  ctx.add(MenuItem, (): MenuItem | undefined => {
    const session = ctx.sessions.current()

    if (!session?.location) return undefined

    const flags = session.server.data.location.flags.list(session.location)

    if (!flags || flags.native_usage === false) return undefined

    return {
      menu: "session.panel",
      id: "open",
      title: tab.title,
      icon: "window-analytics",
      order: 60,
      opened: ctx.layout.state(key, session) !== "closed",
      run: () => ctx.layout.open(key, session, { tab: "select" }),
    }
  })
}

export default setup
