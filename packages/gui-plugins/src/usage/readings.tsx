import { usePlugin } from "@opencode/plugin/gui"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { createMemo, For, Show } from "solid-js"
import { IconButton } from "@opencode/ui/icon-button"
import { Icon } from "@opencode/ui/icon"
import { quotaColor, remainingShare, rowID } from "./row"
import { countdown, runway, tightest } from "./format"
import type Usage from "./index"

type Reading = UsageLimits.Measurement

export function Readings(props: {
  owner: string
  editing: boolean
  values: readonly Reading[]
  now: number
  compact?: boolean
}) {
  const ctx = usePlugin<typeof Usage>()
  const display = ctx.stores.display
  const rows = ctx.stores.rows
  const key = (item: Reading) => rowID(props.owner, item)
  const visible = (item: Reading) => !rows.value.hidden.includes(key(item))
  const locale = () => (ctx.locale.locale() === "zht" ? "zh-TW" : ctx.locale.locale())
  const date = createMemo(() => new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeStyle: "medium" }))

  const groups = createMemo(() => [
    ...new Set(props.values.filter((item) => item.scope.type === "group").map((item) => item.scope.id)),
  ])

  const items = createMemo(() => {
    const ranks = new Map(rows.value.order.map((id, i) => [id, i]))

    const sorted = props.values
      .filter(
        (item) =>
          (props.editing || visible(item)) &&
          (item.source !== "local" || item.error) &&
          !(item.source === "estimate" && item.resource === "spend" && !item.custom) &&
          (item.resource !== "access" || item.error || item.blocked || item.autoRecharge !== undefined),
      )
      .sort((a, b) => (ranks.get(key(a)) ?? Infinity) - (ranks.get(key(b)) ?? Infinity))

    const fresh = new Set(sorted.filter((item) => item.state === "known" && !item.error && !item.conflict).map(key))

    const distinct = props.editing
      ? sorted
      : sorted.filter((item) => item.state !== "stale" || item.error || item.conflict || !fresh.has(key(item)))

    return !props.editing && rows.value.single ? tightest(distinct) : distinct
  })

  function move(index: number, offset: number) {
    const order = items().map(key)

    order.splice(index + offset, 0, ...order.splice(index, 1))
    rows.update((draft) => {
      draft.order = [...draft.order.filter((id) => !order.includes(id)), ...order]
    })
  }

  function number(item: Reading, n: number) {
    if (item.currency)
      return n.toLocaleString(locale(), { style: "currency", currency: item.currency, maximumFractionDigits: 6 })

    if (item.unit === "percent")
      return (n / 100).toLocaleString(locale(), { style: "percent", maximumFractionDigits: 2 })

    return n.toLocaleString(locale(), { maximumFractionDigits: 6 })
  }

  function value(item: Reading) {
    if (item.custom?.display) return item.custom.display

    if (item.error === "spend") return `${ctx.t("budget")}: ${ctx.t("limited")}`

    if (item.resource === "access" && item.error)
      return ctx.t(item.error === "unavailable" ? "unavailableMetric" : item.error)

    if (item.state === "unknown") return ctx.t("unknown")

    if (item.autoRecharge !== undefined) return ctx.t(item.autoRecharge ? "active" : "inactive")

    if (item.meter === "frozen" && item.used !== undefined) return number(item, item.used)

    if (item.state === "unlimited") return ctx.t("unlimited")

    if (item.resource === "access") return ctx.t("limited")

    if (rows.value.detailed && item.state === "known") {
      const amounts = (["used", "limit", "remaining"] as const).flatMap((key) => {
        const n = item[key]

        if (n === undefined) return []

        return [
          `${ctx.t(key === "remaining" ? "left" : key)}: ${key === "remaining" && item.roundedRemaining ? "≈ " : ""}${number(item, n)}`,
        ]
      })

      if (amounts.length > 1) return amounts.join(" · ")
    }

    const used =
      item.used ??
      (item.unit === "percent" && item.remaining !== undefined && item.resource !== "spend"
        ? 100 - item.remaining
        : undefined)

    if (rows.value.bare && item.unit === "percent") {
      const percent = display.value.used ? used : item.remaining

      if (percent !== undefined) return number(item, percent)
    }

    if (display.value.used && used !== undefined) return `${ctx.t("used")}: ${number(item, used)}`

    if (item.remaining !== undefined)
      return `${ctx.t("left")}: ${item.roundedRemaining ? "≈ " : ""}${number(item, item.remaining)}`

    if (item.used !== undefined) return `${ctx.t("used")}: ${number(item, item.used)}`

    if (item.limit !== undefined) return `${ctx.t("limit")}: ${number(item, item.limit)}`

    return ctx.t("unknown")
  }

  function share(item: Reading) {
    const left = remainingShare(item)

    if (left !== undefined) return display.value.used ? 1 - left : left
  }

  function forecast(item: Reading) {
    const at = runway(item, props.now)

    if (at === "enough") return ctx.t("lastsUntilReset")

    if (at) return `${ctx.t("exhaustion")}: ${date().format(at)}`
  }

  function period(window: UsageLimits.Window) {
    if (window.type === "lifetime") return ctx.t("lifetime")
    const ms = "durationMs" in window ? window.durationMs : window.type === "fixed" ? window.end - window.start : 0

    if (!ms) return

    const format = (unit: string, divisor: number) =>
      (ms / divisor).toLocaleString(locale(), { style: "unit", unit, unitDisplay: "short" })

    if (ms % 86_400_000 === 0) return format("day", 86_400_000)

    if (ms % 3_600_000 === 0) return format("hour", 3_600_000)

    if (ms % 60_000 === 0) return format("minute", 60_000)

    return format("second", 1000)
  }

  function label(item: Reading) {
    if (item.resource === "resets") return ctx.t("resets")

    if (item.autoRecharge !== undefined) return ctx.t("autoRecharge")

    if (item.manualKind) return ctx.t(item.manualKind)

    if (item.custom && !item.meter && item.source !== "estimate") return item.custom.name

    const group =
      item.scope.type === "group"
        ? (item.scope.family ?? `${ctx.t("group")} ${groups().indexOf(item.scope.id) + 1}`)
        : undefined

    const resource =
      item.unit === "credits" || item.unit === "requests" || item.unit === "images" ? item.unit : item.resource

    const duration = period(item.window) ?? (item.slot && ctx.t(item.slot))

    const project = item.scope.type === "project" && ctx.t("project")
    const meter = item.meter && ctx.t(item.meter)

    const description =
      item.meter === "modelShare" ||
      item.meter === "searchRequests" ||
      item.meter === "frozen" ||
      item.meter === "creditLine" ||
      item.meter === "uncachedInput" ||
      item.meter === "adjustedInput" ||
      item.meter === "totalTokens"
        ? undefined
        : ctx.t(resource)

    const product = (item.plan?.startsWith("OpenCode ") || item.plan === "Vercel Token Pass") && item.plan

    return [item.custom?.name, product, item.scope.modelID, project, group, item.tier, meter, description, duration]
      .filter(Boolean)
      .join(" · ")
  }

  return (
    <For each={items()}>
      {(item, index) => (
        <div class="mt-2 text-12-regular tabular-nums [overflow-wrap:anywhere]" data-usage-resource={item.resource}>
          <Show when={props.editing}>
            <div class="flex items-center gap-1">
              <label class="flex flex-1 items-center gap-1">
                <input
                  type="checkbox"
                  checked={visible(item)}
                  aria-label={`${ctx.t("rowVisibility")}: ${label(item)}`}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked
                    const id = key(item)

                    rows.update((draft) => {
                      draft.hidden = checked ? draft.hidden.filter((value) => value !== id) : [...draft.hidden, id]
                    })
                  }}
                />
                {label(item)}
              </label>
              <For each={[-1, 1]}>
                {(offset) => (
                  <IconButton
                    size="small"
                    variant="ghost"
                    icon={<Icon class={offset > 0 ? "rotate-180" : ""} name="arrow-up" />}
                    disabled={!items()[index() + offset]}
                    aria-label={`${ctx.t(offset < 0 ? "up" : "down")}: ${label(item)}`}
                    onClick={() => move(index(), offset)}
                  />
                )}
              </For>
            </div>
          </Show>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <Show when={!props.editing}>
              <span>{label(item)}</span>
            </Show>
            <span
              class="font-medium"
              data-quota-badge={share(item) !== undefined ? "" : undefined}
              style={{ "--quota-color": quotaColor(remainingShare(item) ?? 1) }}
              title={forecast(item)}
            >
              {value(item)}
              <Show when={display.value.percent && item.unit !== "percent" && share(item) !== undefined}>
                {" "}
                ({share(item)?.toLocaleString(locale(), { style: "percent", maximumFractionDigits: 1 })})
              </Show>
            </span>
          </div>
          <Show when={!props.compact && item.resource === "resets" && item.resetCredits?.length}>
            <ol class="mt-1 flex flex-col gap-1 text-v2-text-text-muted">
              <For each={item.resetCredits}>
                {(credit, index) => (
                  <li class="flex flex-wrap justify-between gap-1">
                    <span>↻ {index() + 1}</span>
                    <bdi>
                      {credit.expiresAt === null
                        ? ctx.t("unlimited")
                        : credit.expiresAt === undefined
                          ? ctx.t("unknown")
                          : date().format(credit.expiresAt)}
                    </bdi>
                  </li>
                )}
              </For>
            </ol>
          </Show>
          <Show when={share(item) !== undefined}>
            <div
              class="my-2 flex h-2 w-full gap-0.5"
              role="meter"
              aria-valuenow={100 * (share(item) ?? 0)}
              aria-label={`${label(item)}: ${value(item)}`}
              title={forecast(item)}
            >
              <span
                class="rounded-xs"
                style={{ width: `${100 * (share(item) ?? 0)}%`, background: quotaColor(remainingShare(item) ?? 1) }}
              />
              <span class="flex-1 rounded-xs bg-current opacity-20" />
            </div>
          </Show>
          <Show
            when={
              item.limit !== undefined &&
              !(rows.value.detailed && item.state === "known" && !item.custom?.display) &&
              item.unit !== "percent" &&
              (item.remaining !== undefined || item.used !== undefined || item.state === "unknown")
            }
          >
            <div>
              {ctx.t("limit")}: {number(item, item.limit ?? 0)}
            </div>
          </Show>
          <Show when={item.refill && item.refill.at > props.now && item.refill}>
            {(step) => (
              <div>
                {ctx.t("refill")}: {date().format(step().at)}
                {step().percent !== undefined && ` · +${number(item, step().percent!)}`}
              </div>
            )}
          </Show>
          <Show when={item.resetsAt}>
            {(at) => (
              <div class="text-v2-text-text-muted" title={date().format(at())}>
                {ctx.t("reset")}:{" "}
                <Show when={at() > props.now} fallback={date().format(at())}>
                  <Show when={!props.compact}>{date().format(at())} · </Show>
                  {ctx.t("resetIn", { duration: countdown(at() - props.now, locale(), rows.value) })}
                </Show>
              </div>
            )}
          </Show>
          <Show
            when={
              item.plan === "OpenCode Zen" &&
              item.resource === "spend" &&
              item.used !== undefined &&
              display.value.zenMonthly !== undefined &&
              item.state === "known"
            }
          >
            <div>
              {ctx.t("zenMonthly")}: {number(item, display.value.zenMonthly!)} · {ctx.t("left")}:{" "}
              {number(item, display.value.zenMonthly! - item.used!)}
            </div>
          </Show>
          <Show when={rows.value.projection && forecast(item)}>{(text) => <div>{text()}</div>}</Show>
          <Show when={item.retryAt && item.retryAt > props.now && item.retryAt}>
            {(at) => (
              <div>
                {ctx.t("retry")}: {date().format(at())}
              </div>
            )}
          </Show>
          <div class="text-v2-text-text-muted" title={date().format(item.successfulAt ?? item.observedAt)}>
            <Show when={item.conflict}>{ctx.t("conflict")} · </Show>
            <Show when={item.state === "stale"}>{ctx.t("stale")} · </Show>
            <Show
              when={
                props.editing ||
                item.source === "manual" ||
                item.source === "estimate" ||
                (!props.compact && item.source !== "official" && item.source !== "sdk") ||
                item.state === "stale" ||
                item.error
              }
            >
              {ctx.t(item.source)} · {date().format(item.successfulAt ?? item.observedAt)}
            </Show>
          </div>
        </div>
      )}
    </For>
  )
}
