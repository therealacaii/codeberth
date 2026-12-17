import { usePlugin, type ComposerModel, type MountedSession } from "@opencode/plugin/gui"
import { usageConnection } from "@opencode/client/solid"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { createMemo, For, Show } from "solid-js"
import { countdown } from "./format"
import type Usage from "./index"
import { rowID } from "./row"
import { Tariffs } from "./tariffs"

export function Overview(props: {
  session: MountedSession
  snapshot: UsageLimits.Snapshot
  model?: ComposerModel
  now: number
}) {
  const ctx = usePlugin<typeof Usage>()
  const locale = () => (ctx.locale.locale() === "zht" ? "zh-TW" : ctx.locale.locale())

  const current = createMemo(() => {
    const model = props.model

    if (!model) return

    return usageConnection(props.snapshot, model.providerID, model.modelID)
  })

  const totals = createMemo(() => {
    const daily = props.snapshot.activity.flatMap((row) =>
      row.measurements.filter(
        (item) =>
          item.scope.type === "connection" &&
          item.window.type === "fixed" &&
          !item.custom &&
          (item.source === "local" || (item.source === "estimate" && item.resource === "spend")),
      ),
    )

    const sum = (
      resource: UsageLimits.Measurement["resource"],
      unit: UsageLimits.Measurement["unit"],
      source = "local",
      meter?: UsageLimits.Measurement["meter"],
    ) => {
      const values = daily
        .filter(
          (item) =>
            item.resource === resource &&
            item.unit === unit &&
            item.source === source &&
            item.meter === meter &&
            (unit !== "currency" || item.currency === "USD"),
        )
        .flatMap((item) => item.used ?? [])

      if (values.length) return values.reduce((a, b) => a + b, 0)
    }

    const money = (n: number | undefined) =>
      n?.toLocaleString(locale(), { style: "currency", currency: "USD", maximumFractionDigits: 6 })

    return [
      { label: ctx.t("requests"), value: (sum("requests", "requests") ?? 0).toLocaleString(locale()) },
      { label: ctx.t("reportedTokens"), value: sum("tokens", "tokens")?.toLocaleString(locale()) },
      { label: ctx.t("reportedCost"), value: money(sum("spend", "currency")) },
      { label: ctx.t("apiEstimate"), value: money(sum("spend", "currency", "estimate")) },
      {
        label: ctx.t("planRequests"),
        value: sum("spend", "requests", "local", "planRequests")?.toLocaleString(locale()),
      },
      { label: ctx.t("equivalent"), value: money(sum("spend", "currency", "estimate", "equivalent")) },
      {
        label: ctx.t("freeRequests"),
        value: sum("spend", "requests", "local", "freeRequests")?.toLocaleString(locale()),
      },
      { label: ctx.t("unpriced"), value: sum("spend", "requests")?.toLocaleString(locale()) },
    ].filter((item) => item.value !== undefined)
  })

  const issues = createMemo(() =>
    props.snapshot.activity.filter(
      (row) =>
        !ctx.stores.display.value.hidden.includes(row.connection.id) &&
        (row.connection.needsAuth ||
          row.measurements.some(
            (item) =>
              !ctx.stores.rows.value.hidden.includes(rowID(row.connection.id, item)) &&
              (item.error || item.blocked || item.state === "stale"),
          )),
    ),
  )

  const next = createMemo(() => {
    const rows = props.snapshot.activity
      .filter((row) => !ctx.stores.display.value.hidden.includes(row.connection.id))
      .map((row) => ({
        id: row.connection.id,
        name: row.connection.name + (row.connection.ordinal ? ` #${row.connection.ordinal}` : ""),
        values: row.measurements,
      }))

    const pools = props.snapshot.pools
      .filter((pool) => pool.connections.some((id) => !ctx.stores.display.value.hidden.includes(id)))
      .map((pool) => ({ id: pool.id, name: ctx.t("shared"), values: pool.measurements }))

    return [...rows, ...pools]
      .flatMap((row) =>
        row.values.flatMap((item) =>
          item.resetsAt &&
          item.resetsAt > props.snapshot.observedAt &&
          item.state === "known" &&
          !ctx.stores.rows.value.hidden.includes(rowID(row.id, item))
            ? [{ name: row.name, at: item.resetsAt }]
            : [],
        ),
      )
      .sort((a, b) => a.at - b.at)[0]
  })

  return (
    <div
      data-usage-overview
      class="border-b border-v2-border-border-base pb-3 text-12-regular [overflow-wrap:anywhere]"
    >
      <Show when={props.model}>
        {(model) => (
          <div class="pb-3">
            <div class="text-v2-text-text-muted">{ctx.t("currentModel")}</div>
            <div class="text-13-medium">
              <bdi>{model().modelID}</bdi>
            </div>
            <Tariffs snapshot={props.snapshot} provider={model().providerID} model={model().modelID} now={props.now} />
            <Show when={current()}>
              {(row) => (
                <div>
                  <bdi>{row().connection.name}</bdi>
                  <Show when={row().connection.ordinal}>{(n) => ` #${n()}`}</Show>
                  <Show when={row().measurements.find((item) => item.plan)?.plan}>{(plan) => ` · ${plan()}`}</Show>
                </div>
              )}
            </Show>
          </div>
        )}
      </Show>
      <Show when={props.snapshot.privacy?.analytics !== false}>
        <h3 class="font-medium">{ctx.t("today")} UTC</h3>
        <dl class="tabular-nums">
          <For each={totals()}>
            {(item) => (
              <div class="flex flex-wrap justify-between gap-x-2">
                <dt class="text-v2-text-text-muted">{item.label}</dt>
                <dd>{item.value}</dd>
              </div>
            )}
          </For>
        </dl>
      </Show>
      <Show when={next()}>
        {(reset) => (
          <div class="pt-2">
            {ctx.t("nextReset")}: <bdi>{reset().name}</bdi>,{" "}
            {new Date(reset().at).toLocaleString(locale(), { dateStyle: "medium", timeStyle: "medium" })}
            <Show when={reset().at > props.now}>
              <span role="timer">
                {" "}
                · {ctx.t("resetIn", { duration: countdown(reset().at - props.now, locale(), ctx.stores.rows.value) })}
              </span>
            </Show>
          </div>
        )}
      </Show>
      <Show when={issues().length}>
        <div class="pt-2">
          {ctx.t("attention")}:{" "}
          {issues()
            .map((row) => row.connection.name + (row.connection.ordinal ? ` #${row.connection.ordinal}` : ""))
            .join(", ")}
        </div>
      </Show>
    </div>
  )
}
