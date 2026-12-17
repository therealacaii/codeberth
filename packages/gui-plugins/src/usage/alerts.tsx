import { usePlugin } from "@opencode/plugin/gui"
import { Button } from "@opencode/ui/button"
import { For, Show } from "solid-js"
import { categories } from "./alerts-machine"
import { windows } from "./row"
import type Usage from "./index"

export function Alerts() {
  const ctx = usePlugin<typeof Usage>()
  const store = ctx.stores.alerts
  const locale = () => (ctx.locale.locale() === "zht" ? "zh-TW" : ctx.locale.locale())

  const minutes = () =>
    new Intl.NumberFormat(locale(), { style: "unit", unit: "minute" })
      .formatToParts(1)
      .find((part) => part.type === "unit")?.value

  function duration(window: (typeof windows)[number]) {
    const unit = { daily: "day", weekly: "week", monthly: "month", yearly: "year", fiveHour: "hour", hourly: "hour" }[
      window
    ]

    return (window === "fiveHour" ? 5 : 1).toLocaleString(locale(), { style: "unit", unit, unitDisplay: "long" })
  }

  return (
    <details class="border-b border-v2-border-border-base py-2 text-12-regular [overflow-wrap:anywhere]">
      <summary class="cursor-pointer font-medium">{ctx.t("notifications")}</summary>
      <div class="flex flex-col gap-2 pt-2">
        <For each={categories}>
          {(kind) => (
            <label class="flex items-center gap-2">
              <input
                type="checkbox"
                name={kind}
                checked={store.value.enabled.includes(kind)}
                onChange={(event) => {
                  const checked = event.currentTarget.checked

                  store.update((draft) => {
                    draft.enabled = checked ? [...draft.enabled, kind] : draft.enabled.filter((value) => value !== kind)
                  })
                }}
              />
              {ctx.t(kind)}
            </label>
          )}
        </For>
        <Show when={store.value.enabled.includes("reset")}>
          <fieldset class="flex min-w-0 flex-wrap gap-2">
            <legend>{ctx.t("resetWindows")}</legend>
            <For each={windows}>
              {(window) => (
                <label class="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={(store.value.windows ?? windows).includes(window)}
                    onChange={(event) => {
                      const checked = event.currentTarget.checked

                      store.update((draft) => {
                        const selected = draft.windows ?? windows

                        draft.windows = checked ? [...selected, window] : selected.filter((item) => item !== window)
                      })
                    }}
                  />
                  {duration(window)}
                </label>
              )}
            </For>
          </fieldset>
        </Show>
        <form
          class="flex flex-col gap-1"
          onSubmit={(event) => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            const values = form.getAll("threshold").filter(Boolean).map(Number)

            store.update((draft) => {
              draft.thresholds = [...new Set(values)].sort((a, b) => b - a)
              draft.minutes = Number(form.get("quiet"))
            })
          }}
        >
          <fieldset class="flex min-w-0 flex-wrap items-center gap-1">
            <legend>{ctx.t("thresholds")} (%)</legend>
            <For each={[0, 1, 2]}>
              {(index) => (
                <input
                  class="w-12 border-b border-v2-border-border-base py-1 text-end tabular-nums"
                  name="threshold"
                  aria-label={`${ctx.t("thresholds")} ${index + 1} (%)`}
                  type="number"
                  step="1"
                  min="1"
                  max="100"
                  required={index === 0}
                  value={store.value.thresholds[index] ?? ""}
                />
              )}
            </For>
          </fieldset>
          <label class="flex flex-wrap items-center justify-between gap-1">
            {ctx.t("quiet")} ({minutes()})
            <input
              name="quiet"
              type="number"
              step="1"
              min="0"
              max={Number.MAX_SAFE_INTEGER}
              class="w-16 border-b border-v2-border-border-base py-1 text-end tabular-nums"
              required
              value={store.value.minutes}
            />
          </label>
          <Button size="small" type="submit" class="self-start">
            {ctx.t("common.save")}
          </Button>
        </form>
      </div>
    </details>
  )
}
