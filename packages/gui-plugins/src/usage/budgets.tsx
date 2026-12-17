import { usePlugin, type MountedSession } from "@opencode/plugin/gui"
import { reloadUsage } from "@opencode/client/solid"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Button } from "@opencode/ui/button"
import { createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import type Usage from "./index"

const periods = ["day", "week", "month"] as const

const names = { day: "daily", week: "weekly", month: "monthly" } as const

type Input = UsageLimits.BudgetInput

type Target = Pick<Input, "scope" | "connectionID"> & { label: string }

export function Budgets(props: { session: MountedSession; snapshot: UsageLimits.Snapshot; editing: boolean }) {
  const ctx = usePlugin<typeof Usage>()
  const locale = () => (ctx.locale.locale() === "zht" ? "zh-TW" : ctx.locale.locale())

  const money = (value: number) =>
    value.toLocaleString(locale(), {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 8,
    })

  const date = (value: number) => new Date(value).toLocaleString(locale(), { dateStyle: "medium", timeStyle: "short" })

  const periodName = (period: Input["period"]) => ctx.t(names[period])

  const controller = new AbortController()
  onCleanup(() => controller.abort())
  const [selected, select] = createSignal("total")
  const [period, choose] = createSignal<Input["period"]>("month")
  const [status, update] = createSignal<"idle" | "saving" | "saved" | "failed">("idle")

  const targets = createMemo(() => {
    const options = new Map<string, Target>([
      ["total", { scope: "total", label: ctx.t("budgetAll") }],
      ["project", { scope: "project", label: ctx.t("budgetProject") }],
    ])

    const accounts = new Set<string>()

    for (const row of props.snapshot.activity) {
      const item = row.connection
      const provider = item.providerID

      if (provider && !options.has(`provider:${provider}`))
        options.set(`provider:${provider}`, {
          scope: "provider",
          connectionID: item.id,
          label: `${ctx.t("provider")} · ${item.name}`,
        })

      if (accounts.has(item.accountID ?? item.id)) continue

      accounts.add(item.accountID ?? item.id)

      const name = [item.name, item.ordinal ? `#${item.ordinal}` : ctx.t(item.method), item.modelIDs?.join(", ")]
        .filter(Boolean)
        .join(" · ")

      options.set(`account:${item.id}`, {
        scope: "account",
        connectionID: item.id,
        label: `${ctx.t("account")} · ${name}`,
      })
    }

    return options
  })

  const target = () => targets().get(selected())

  const rules = createMemo(
    () =>
      new Map(props.snapshot.budgets?.map((row) => [JSON.stringify([row.scope, row.connectionID, row.period]), row])),
  )

  const current = () =>
    props.snapshot.budgets?.find(
      (row) => row.period === period() && row.scope === target()?.scope && row.connectionID === target()?.connectionID,
    )

  async function save(change: Input["change"]) {
    const item = target()
    const location = props.session.location
    const server = props.session.server

    if (!item || !location || location.workspaceID !== undefined || status() === "saving") return

    update("saving")
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])

    const result = await server.client.experimental.usage
      .budget({ location, scope: item.scope, connectionID: item.connectionID, period: period(), change }, { signal })
      .catch(() => null)

    if (controller.signal.aborted) return

    if (!result?.data || result.location.directory !== location.directory) {
      update("failed")

      return
    }

    update("saved")
    reloadUsage(server.data, server.client, location)
  }

  return (
    <Show when={props.editing || props.snapshot.budgets?.length}>
      <section
        data-usage-budgets
        class="border-b border-v2-border-border-base py-2 text-12-regular [overflow-wrap:anywhere]"
      >
        <Show when={props.editing} fallback={<h3 class="font-medium">{ctx.t("budgets")}</h3>}>
          <details>
            <summary class="cursor-pointer font-medium">{ctx.t("budgets")}</summary>
            <p class="pt-2 text-v2-text-text-muted">{ctx.t("budgetHint")}</p>
            <form
              onInput={() => update("idle")}
              onSubmit={(event) => {
                event.preventDefault()
                const data = new FormData(event.currentTarget)

                void save({ limit: Number(data.get("limit")), hard: data.has("hard") })
              }}
            >
              <fieldset disabled={status() === "saving"} class="flex min-w-0 flex-col gap-2 pt-2">
                <select
                  class="max-w-full"
                  name="scope"
                  aria-label={ctx.t("budget")}
                  value={selected()}
                  onChange={(event) => select(event.currentTarget.value)}
                >
                  <For each={[...targets().keys()]}>
                    {(key) => <option value={key}>{targets().get(key)?.label}</option>}
                  </For>
                </select>
                <div class="flex flex-wrap items-center justify-between gap-1">
                  <select
                    class="max-w-full"
                    name="period"
                    aria-label={ctx.t("period")}
                    value={period()}
                    onChange={(event) => {
                      const value = periods.find((item) => item === event.currentTarget.value)

                      if (value) choose(value)
                    }}
                  >
                    <For each={periods}>{(item) => <option value={item}>{periodName(item)} · UTC</option>}</For>
                  </select>
                  <Show keyed when={JSON.stringify([selected(), period(), current()?.limit, current()?.hard])}>
                    {(_key) => (
                      <label class="flex items-center gap-1">
                        {ctx.t("limit")} (USD)
                        <input
                          name="limit"
                          type="number"
                          step="any"
                          min="0.00000001"
                          max="1000000000"
                          required
                          class="w-24 max-w-full border-b border-v2-border-border-base py-1 text-end tabular-nums"
                          value={current()?.limit ?? ""}
                        />
                      </label>
                    )}
                  </Show>
                </div>
                <Show keyed when={JSON.stringify([selected(), period(), current()?.hard])}>
                  {(_key) => (
                    <label class="flex items-center gap-2">
                      <input type="checkbox" name="hard" checked={current()?.hard ?? false} />
                      {ctx.t("budgetHard")}
                    </label>
                  )}
                </Show>
                <div class="flex flex-wrap gap-1">
                  <Button
                    size="small"
                    type="submit"
                    disabled={!target() || props.session.location?.workspaceID !== undefined}
                  >
                    {ctx.t("common.save")}
                  </Button>
                  <Show when={current()}>
                    <Button size="small" variant="ghost" type="button" onClick={() => void save(null)}>
                      {ctx.t("budgetRemove")}
                    </Button>
                  </Show>
                </div>
                <Show when={status() === "failed" || status() === "saved"}>
                  <p role="status">{ctx.t(status() === "failed" ? "saveFailed" : "budgetSaved")}</p>
                </Show>
              </fieldset>
            </form>
          </details>
        </Show>
        <For each={[...rules().keys()]}>
          {(key) => (
            <Show when={rules().get(key)}>
              {(row) => {
                const label = () =>
                  [...targets().values()].find(
                    (item) => item.scope === row().scope && item.connectionID === row().connectionID,
                  )?.label

                return (
                  <details data-budget={row().scope} class="pt-2 tabular-nums">
                    <summary class="cursor-pointer">
                      <bdi>{label()}</bdi> · {periodName(row().period)}
                      <div class="font-medium">
                        {money(row().used)} / {money(row().limit)}
                        <Show when={row().used >= row().limit}>
                          {" "}
                          · <span class="text-v2-state-fg-danger">{ctx.t("limited")}</span>
                        </Show>
                      </div>
                    </summary>
                    <Show when={row().hard}>
                      <p>{ctx.t("budgetHard")}</p>
                    </Show>
                    <p>
                      {ctx.t("reportedCost")}: {money(row().used)}
                    </p>
                    <Show when={row().unconfirmed}>
                      <p>
                        {ctx.t("noCharge")}: {row().unconfirmed.toLocaleString(locale())}
                      </p>
                    </Show>
                    <p>
                      {ctx.t("reset")}: {date(row().resetAt)}
                    </p>
                    <Show when={row().previous !== undefined}>
                      <p>
                        {ctx.t("previousPeriod")}: {money(row().previous ?? 0)} (Δ{" "}
                        {money(row().used - (row().previous ?? 0))})
                      </p>
                    </Show>
                    <Show when={row().hourly !== undefined && row().daily !== undefined}>
                      <p>
                        {ctx.t("hourlyRate")}: {money(row().hourly ?? 0)} · {ctx.t("dailyRate")}:{" "}
                        {money(row().daily ?? 0)}
                      </p>
                      <Show when={row().exhaustedAt}>
                        {(at) => (
                          <p>
                            {ctx.t("forecastLimit")}: {date(at())}
                          </p>
                        )}
                      </Show>
                    </Show>
                    <p class="text-v2-text-text-muted">{ctx.t("forecastHint")}</p>
                  </details>
                )
              }}
            </Show>
          )}
        </For>
      </section>
    </Show>
  )
}
