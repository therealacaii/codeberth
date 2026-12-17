import { usePlugin } from "@opencode/plugin/gui"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { IconButton } from "@opencode/ui/icon-button"
import { Icon } from "@opencode/ui/icon"
import { For, Show } from "solid-js"
import type Usage from "./index"

export function Display(props: {
  ids: readonly string[]
  rows: ReadonlyMap<string, UsageLimits.Activity>
  remote: boolean
  tariffs: UsageLimits.Snapshot["tariffs"]
}) {
  const ctx = usePlugin<typeof Usage>()
  const display = ctx.stores.display
  const rows = ctx.stores.rows
  const pins = ctx.stores.pins
  const updates = ctx.stores.updates
  const intervals = [-1, 0, -2, 1, 5, 15, 30] as const

  function frequency(minutes: number) {
    if (minutes === -2) return ctx.t("providerSchedule")

    if (minutes < 0) return ctx.t("manualOnly")

    if (!minutes) return ctx.t("onReset")

    return minutes.toLocaleString(ctx.locale.locale() === "zht" ? "zh-TW" : ctx.locale.locale(), {
      style: "unit",
      unit: "minute",
      unitDisplay: "long",
    })
  }

  function move(id: string, offset: number) {
    const order = [...props.ids]
    const index = order.indexOf(id)

    order.splice(index, 1)
    order.splice(index + offset, 0, id)
    display.update((draft) => {
      draft.order = [...draft.order.filter((key) => !order.includes(key)), ...order]
    })
  }

  return (
    <section data-usage-block class="text-12-regular">
      <h3 class="font-medium">{ctx.t("display")}</h3>
      <Show
        when={
          display.value.zenMonthly !== undefined ||
          [...props.rows.values()].some((row) => row.connection.providerID === "opencode")
        }
      >
        <label class="flex flex-wrap items-center justify-between gap-1 pt-2">
          {ctx.t("zenMonthly")}
          <input
            type="number"
            min="0"
            step="any"
            class="w-24"
            value={display.value.zenMonthly ?? ""}
            onChange={(event) => {
              const input = event.currentTarget

              if (!input.validity.valid) return

              display.update((draft) => {
                draft.zenMonthly = input.value === "" ? undefined : input.valueAsNumber
              })
            }}
          />
        </label>
      </Show>
      <label class="flex flex-wrap items-center justify-between gap-1 pt-2">
        {ctx.t("updateFrequency")}
        <select
          class="max-w-full"
          value={String(updates.value.minutes)}
          disabled={!props.remote}
          onChange={(event) => {
            const minutes = intervals.find((item) => String(item) === event.currentTarget.value)

            if (minutes !== undefined)
              updates.update((draft) => {
                draft.minutes = minutes
              })
          }}
        >
          <For each={intervals}>{(minutes) => <option value={String(minutes)}>{frequency(minutes)}</option>}</For>
        </select>
      </label>
      <div class="flex flex-wrap gap-x-3 gap-y-1 py-2">
        <For each={["compact", "percent", "used", "groupProviders"] as const}>
          {(label) => {
            const key = label === "groupProviders" ? "group" : label

            return (
              <label class="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={display.value[key]}
                  onChange={() =>
                    display.update((draft) => {
                      draft[key] = !draft[key]
                    })
                  }
                />
                {ctx.t(label)}
              </label>
            )
          }}
        </For>
      </div>
      <div class="flex flex-wrap items-center gap-2 pb-2">
        <For each={["bare", "spaced", "single", "detailed", "projection"] as const}>
          {(key) => (
            <label class="flex items-center gap-1">
              <input
                type="checkbox"
                checked={!!rows.value[key]}
                disabled={key === "spaced" && rows.value.decimals >= 0}
                onChange={() =>
                  rows.update((draft) => {
                    draft[key] = !draft[key]
                  })
                }
              />
              {ctx.t(key)}
            </label>
          )}
        </For>
        <label class="flex flex-wrap items-center gap-1">
          {ctx.t("decimals")}
          <select
            value={rows.value.decimals}
            onChange={(event) => {
              const n = Number(event.currentTarget.value)

              rows.update((draft) => {
                draft.decimals = n
              })
            }}
          >
            <option value="-1">{ctx.t("common.default")}</option>
            <For each={[0, 1, 2, 3, 4]}>{(n) => <option value={n}>{n}</option>}</For>
          </select>
        </label>
      </div>
      <Show when={props.tariffs?.length}>
        <fieldset class="py-2">
          <legend class="pt-2">{ctx.t("showRates")}</legend>
          <For each={[...new Set(props.tariffs?.map((row) => row.providerID))]}>
            {(provider) => {
              const label = () => Array.from(props.rows.values()).find((row) => row.connection.providerID === provider)

              return (
                <label class="flex items-center gap-1 [overflow-wrap:anywhere]">
                  <input
                    type="checkbox"
                    checked={!display.value.mutedRates?.includes(provider)}
                    onChange={(event) => {
                      const enabled = event.currentTarget.checked

                      display.update((draft) => {
                        const muted = new Set(draft.mutedRates)

                        if (enabled) muted.delete(provider)
                        else muted.add(provider)

                        draft.mutedRates = [...muted]
                      })
                    }}
                  />
                  <bdi>{label()?.connection.name ?? provider}</bdi>
                </label>
              )
            }}
          </For>
        </fieldset>
      </Show>
      <p class="text-v2-text-text-muted">{ctx.t("visibility")}</p>
      <p class="text-v2-text-text-muted">{ctx.t("rowHint")}</p>
      <For each={props.ids}>
        {(id, index) => {
          const name = () => {
            const row = props.rows.get(id)?.connection

            return `${row?.name ?? ""}${row?.ordinal ? ` #${row.ordinal}` : ""}`
          }

          const disabled = (offset: number) => {
            const other = props.ids[index() + offset]

            return display.value.group || !other || pins.value.ids.includes(id) !== pins.value.ids.includes(other)
          }

          return (
            <div class="flex items-center gap-1 py-1">
              <label class="flex flex-1 min-w-0 items-center gap-1 [overflow-wrap:anywhere]">
                <input
                  type="checkbox"
                  checked={!display.value.hidden.includes(id)}
                  onChange={() =>
                    display.update((draft) => {
                      draft.hidden = draft.hidden.includes(id)
                        ? draft.hidden.filter((key) => key !== id)
                        : [...draft.hidden, id]
                    })
                  }
                />
                <bdi>{name()}</bdi>
              </label>
              <IconButton
                size="small"
                variant="ghost"
                icon={<Icon name="arrow-up" />}
                disabled={disabled(-1)}
                aria-label={`${ctx.t("up")}: ${name()}`}
                onClick={() => move(id, -1)}
              />
              <IconButton
                size="small"
                variant="ghost"
                icon={<Icon class="rotate-180" name="arrow-up" />}
                disabled={disabled(1)}
                aria-label={`${ctx.t("down")}: ${name()}`}
                onClick={() => move(id, 1)}
              />
            </div>
          )
        }}
      </For>
    </section>
  )
}
