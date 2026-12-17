import { usePlugin } from "@opencode/plugin/gui"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { createMemo, For, Show } from "solid-js"
import type Usage from "./index"

export function rateLabel(rate: UsageLimits.TariffPeriod, now: number) {
  if (rate.peak) return "peakRate"

  if (rate.changesAt && rate.changesAt <= now + 3_600_000) return "peakSoon"

  return "offPeakRate"
}

export function Tariffs(props: { snapshot: UsageLimits.Snapshot; provider?: string; model?: string; now: number }) {
  const ctx = usePlugin<typeof Usage>()
  const locale = () => (ctx.locale.locale() === "zht" ? "zh-TW" : ctx.locale.locale())
  const date = createMemo(() => new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeStyle: "short" }))

  const groups = createMemo(() => {
    const provider = props.provider

    if (!provider || ctx.stores.display.value.mutedRates?.includes(provider)) return []

    const rates = (props.snapshot.tariffs ?? []).filter(
      (rate) => rate.providerID === provider && (!props.model || rate.modelID === props.model),
    )

    const periods = new Map<string, UsageLimits.TariffPeriod[]>()

    for (const rate of rates) {
      const key = `${rate.peak}:${rate.changesAt}:${rate.checkAt}`
      const group = periods.get(key)

      if (group) group.push(rate)
      else periods.set(key, [rate])
    }

    return [...periods.values()]
  })

  return (
    <For each={groups()}>
      {(group) => {
        const rate = group[0]
        const label = () => rateLabel(rate, props.now)

        return (
          <Show when={props.now < rate.checkAt}>
            <div data-usage-tariff class="pt-1 text-12-regular [overflow-wrap:anywhere]">
              <span class={label() === "offPeakRate" ? "text-v2-text-text-muted" : "text-v2-state-fg-warning"}>
                {ctx.t(label())}
              </span>
              <Show when={!props.model}>
                {": "}
                <bdi>{group.map((item) => item.modelID).join(", ")}</bdi>
              </Show>
              <Show when={rate.changesAt}>
                {(time) => (
                  <div class="text-v2-text-text-muted">
                    {ctx.t("rateChange")}: <bdi>{date().format(time())}</bdi>
                  </div>
                )}
              </Show>
            </div>
          </Show>
        )
      }}
    </For>
  )
}
