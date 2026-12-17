import { reloadUsage, usageConnection, watchUsage } from "@opencode/client/solid"
import { Plugin } from "@opencode/plugin/tui"
import { UsageLimits } from "@opencode/schema/usage-limits"
import ar from "@opencode/util/usage-i18n/ar"
import de from "@opencode/util/usage-i18n/de"
import en from "@opencode/util/usage-i18n/en"
import es from "@opencode/util/usage-i18n/es"
import fr from "@opencode/util/usage-i18n/fr"
import hi from "@opencode/util/usage-i18n/hi"
import it from "@opencode/util/usage-i18n/it"
import ja from "@opencode/util/usage-i18n/ja"
import ko from "@opencode/util/usage-i18n/ko"
import ru from "@opencode/util/usage-i18n/ru"
import tr from "@opencode/util/usage-i18n/tr"
import uk from "@opencode/util/usage-i18n/uk"
import zh from "@opencode/util/usage-i18n/zh"
import zht from "@opencode/util/usage-i18n/zht"
import { useTerminalDimensions } from "@opentui/solid"
import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import { useData } from "../../context/data"
import { useLocal } from "../../context/local"
import { useLocation } from "../../context/location"

const dictionaries: Record<string, typeof en> = { ar, de, en, es, fr, hi, it, ja, ko, ru, tr, uk, zh, zht }
const locale = new Intl.Locale(Intl.DateTimeFormat().resolvedOptions().locale)
const t = dictionaries[locale.language === "zh" && locale.maximize().script === "Hant" ? "zht" : locale.language] ?? en
export const quotaLabels = t
const date = (time: number) => new Date(time).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" })

function period(window: UsageLimits.Window) {
  if (window.type === "fixed") return `${date(window.start)} – ${date(window.end)}`
  if (window.type === "lifetime") return t.lifetime
  if (window.type === "unknown") return `${t.period}: ${t.unknown}`
  if (window.type === "instant") return
  if (!("durationMs" in window)) return
  const ms = window.durationMs
  const [size, unit] = [
    [86400000, "day"],
    [3600000, "hour"],
    [60000, "minute"],
    [1000, "second"],
  ].find(([size]) => ms % Number(size) === 0) ?? [1, "millisecond"]
  return `${window.type === "rolling" ? t.rolling : t.interval}: ${(ms / Number(size)).toLocaleString(locale, { style: "unit", unit: String(unit) })}`
}

function reading(item: UsageLimits.Measurement) {
  const amount = (value: number) => {
    if (item.unit === "percent")
      return (value / 100).toLocaleString(locale, { style: "percent", maximumFractionDigits: 2 })
    if (item.unit === "currency")
      return `${value.toLocaleString(locale, { maximumSignificantDigits: 8 })} ${item.currency}`
    if (item.unit === "seconds") return value.toLocaleString(locale, { style: "unit", unit: "second" })
    const unit = item.unit === "status" || item.unit === "count" ? "" : t[item.unit]
    return [value.toLocaleString(locale), unit].join(" ").trim()
  }
  const label = item.meter
    ? t[item.meter]
    : item.resource === "spend" && item.unit === "requests"
      ? t.unpriced
      : t[item.resource]
  const state = item.state === "known" ? undefined : item.state
  const status = item.error ?? state
  return [
    item.custom?.name,
    item.autoRecharge === undefined ? label : t.autoRecharge,
    item.autoRecharge !== undefined && (item.autoRecharge ? t.active : t.inactive),
    item.custom?.display,
    item.scope.modelID ?? item.scope.family,
    item.slot && t[item.slot],
    item.conflict && t.conflict,
    item.blocked && t.limited,
    status && (status === "denied" ? t.permission : status === "unavailable" ? t.unavailableMetric : t[status]),
    item.remaining !== undefined && `${t.left}: ${amount(item.remaining)}`,
    item.used !== undefined && `${t.used}: ${amount(item.used)}`,
    item.limit !== undefined && `${t.limit}: ${amount(item.limit)}`,
    period(item.window),
    t[item.source],
    date(item.observedAt),
    item.retryAt && `${t.retry}: ${date(item.retryAt)}`,
    item.refill &&
      item.refill.at > Date.now() &&
      `${t.refill}: ${date(item.refill.at)}${item.refill.percent === undefined ? "" : ` · +${amount(item.refill.percent)}`}`,
    item.resetsAt && `${t.reset}: ${date(item.resetsAt)}`,
  ]
    .filter(Boolean)
    .join(" · ")
}

function Page(props: { context: Plugin.Context; sessionID?: string; close: () => void }) {
  const data = useData()
  const local = useLocal()
  const location = useLocation()
  const ref = () => location.ref ?? data.location.default()
  const theme = props.context.theme
  const dimensions = useTerminalDimensions()
  const wide = () => dimensions().width >= 95
  const [snapshot, setSnapshot] = createSignal<UsageLimits.Snapshot | null>()
  const [failed, setFailed] = createSignal(false)
  const [editing, edit] = createSignal(false)
  const [status, setStatus] = createSignal<"idle" | "saving" | "failed">("idle")
  const incompatible = () =>
    (snapshot()?.contractVersion ?? UsageLimits.contractVersion) !== UsageLimits.contractVersion
  const recovery = () => (incompatible() ? undefined : snapshot()?.recovery)
  const pending = () => recovery()?.pending.find((item) => item.sessionID === props.sessionID)
  const [remaining, setRemaining] = createSignal("")
  createEffect(() => {
    const at = pending()?.resumeAt
    const now = snapshot()?.observedAt
    if (!at || now === undefined) return setRemaining("")
    const start = performance.now()
    const update = () => {
      const seconds = Math.ceil((at - now - (performance.now() - start)) / 1000)
      setRemaining(seconds > 0 ? seconds.toLocaleString(locale, { style: "unit", unit: "second" }) : "")
    }
    update()
    const timer = setInterval(update, 1000)
    onCleanup(() => clearInterval(timer))
  })
  const controller = createMemo(() => {
    ref()
    const current = new AbortController()
    onCleanup(() => current.abort())
    return current
  })
  createEffect(() => {
    setSnapshot(undefined)
    setFailed(false)
    setStatus("idle")
    edit(false)
    onCleanup(
      watchUsage(data, props.context.client, ref(), (value, error) => {
        setFailed(error)
        if (!error) setSnapshot(value)
      }),
    )
  })
  async function change(input: UsageLimits.RecoveryInput) {
    const location = ref()
    if (!recovery() || status() === "saving" || location.workspaceID !== undefined) return
    const owner = controller().signal
    setStatus("saving")
    const result = await props.context.client.experimental.usage
      .recovery({ location, change: input }, { signal: AbortSignal.any([owner, AbortSignal.timeout(15000)]) })
      .catch(() => null)
    if (owner.aborted) return
    setStatus(result?.data && result.location.directory === location.directory ? "idle" : "failed")
    reloadUsage(data, props.context.client, location)
  }
  props.context.keymap.layer(() => ({
    commands: [
      { bind: "escape", title: t.back, run: props.close },
      { bind: "r", title: t.refresh, run: () => reloadUsage(data, props.context.client, ref()) },
      { bind: "s", title: t.recoverySettings, enabled: !!recovery(), run: () => void edit((value) => !value) },
      {
        bind: "w",
        title: t.waitForReset,
        enabled: editing() && !!recovery(),
        run: () => change({ wait: !recovery()?.wait }),
      },
      {
        bind: "a",
        title: t.resumeOnReset,
        enabled: editing() && !!recovery(),
        run: () => change({ resume: !recovery()?.resume }),
      },
      {
        bind: "x",
        title: t.cancelResume,
        enabled: !!pending(),
        run() {
          const current = pending()
          if (current) return change({ cancel: current.id, sessionID: current.sessionID })
        },
      },
    ],
  }))
  const rows = createMemo(() => {
    const value = snapshot()
    if (!value) return []
    const model = local.model.current()
    const current = model && usageConnection(value, model.providerID, model.modelID)
    const name = (row: UsageLimits.Activity) =>
      row.connection.name + (row.connection.ordinal ? ` #${row.connection.ordinal}` : "")
    return [
      ...value.activity
        .toSorted((a, b) => Number(b === current) - Number(a === current))
        .map((row) => ({
          title: [
            name(row),
            row === current && model?.modelID,
            row.connection.needsAuth || row.measurements.some((item) => item.error === "auth")
              ? t.auth
              : row.connection.active
                ? t.active
                : t.inactive,
            row.connection.integrationID === "google-antigravity" &&
              row.measurements.some((item) => item.error) &&
              t.agyHelp,
          ]
            .filter(Boolean)
            .join(" · "),
          items: row.measurements,
        })),
      ...value.pools.map((pool) => ({
        title: `${t.shared}: ${value.activity
          .filter((row) => pool.connections.includes(row.connection.id))
          .map(name)
          .join(", ")}`,
        items: pool.measurements,
      })),
    ]
  })
  return (
    <box width="100%" height="100%" paddingX={1} backgroundColor={theme.background.base}>
      <text fg={theme.text.base}>
        <b>{t.title}</b>
      </text>
      <scrollbox flexGrow={1} focused contentOptions={{ gap: 1 }}>
        <Show when={incompatible()}>
          <text fg={theme.text.feedback.warning.base}>{t.versionMismatch}</text>
        </Show>
        <Show when={pending()}>
          <box flexShrink={0}>
            <text fg={theme.text.base} wrapMode="word">
              <Show when={pending()?.resumeAt} fallback={t.waitingForReset}>
                {(at) => [t.resumeTime, date(at()), remaining()].filter(Boolean).join(" · ")}
              </Show>
            </text>
            <text fg={theme.text.base} wrapMode="word">
              x {t.cancelResume}
            </text>
          </box>
        </Show>
        <Show when={status() === "failed"}>
          <text fg={theme.text.feedback.error.base}>{t.privacyError}</text>
        </Show>
        <Show when={editing() && recovery()}>
          {(settings) => (
            <box flexShrink={0}>
              <text fg={theme.text.base} wrapMode="word">
                w {settings().wait ? "[x]" : "[ ]"} {t.waitForReset}
              </text>
              <text fg={theme.text.base} wrapMode="word">
                a {settings().resume ? "[x]" : "[ ]"} {t.resumeOnReset}
              </text>
              <text fg={theme.text.muted} wrapMode="word">
                {t.recoveryHint}
              </text>
            </box>
          )}
        </Show>
        <Show when={failed()}>
          <text fg={theme.text.feedback.error.base}>{t.refreshFailed}</text>
        </Show>
        <Show when={!failed() && !snapshot()}>
          <text fg={theme.text.muted}>{snapshot() === null ? t.unavailable : t.loading}</text>
        </Show>
        <Show when={snapshot() && !rows().length}>
          <text fg={theme.text.muted}>{t.empty}</text>
        </Show>
        <For each={rows()}>
          {(row) => (
            <box flexDirection={wide() ? "row" : "column"} flexShrink={0} gap={wide() ? 2 : 0}>
              <text width={wide() ? 26 : "100%"} fg={theme.text.base} wrapMode="word">
                <b>{row.title}</b>
              </text>
              <box flexGrow={1} flexBasis={wide() ? 0 : "auto"}>
                <For each={row.items}>
                  {(item) => (
                    <text
                      wrapMode="word"
                      fg={item.error || item.blocked ? theme.text.feedback.warning.base : theme.text.muted}
                    >
                      {reading(item)}
                    </text>
                  )}
                </For>
              </box>
            </box>
          )}
        </For>
      </scrollbox>
      <Show when={recovery()}>
        <text fg={theme.text.muted} wrapMode="word">
          s {t.recoverySettings}
        </text>
      </Show>
      <text fg={theme.text.muted}>
        r {t.refresh} · esc {t.back}
      </text>
    </box>
  )
}

export default Plugin.define({
  id: "codeberth.quota",
  setup(context) {
    const [previous, setPrevious] = createSignal({ ...context.ui.router.current() })
    const sessionID = () => {
      const route = previous()
      return route.type === "session" ? route.sessionID : undefined
    }
    context.ui.router.register({
      name: "quota",
      render: () => (
        <Page context={context} sessionID={sessionID()} close={() => context.ui.router.navigate(previous())} />
      ),
    })
    context.ui.slot({
      append: "app",
      render() {
        const data = useData()
        context.keymap.layer(() => ({
          mode: "global",
          commands: data.location.flag("native_usage", context.location)
            ? [
                {
                  id: "quota.open",
                  title: t.title,
                  group: "System",
                  slash: { name: "quota" },
                  palette: true,
                  run() {
                    const current = context.ui.router.current()
                    if (current.type === "plugin" && current.name === "quota") return
                    setPrevious({ ...current })
                    context.ui.dialog.clear()
                    context.ui.router.navigate({ type: "plugin", name: "quota" })
                  },
                },
              ]
            : [],
        }))
        return null
      },
    })
  },
})
