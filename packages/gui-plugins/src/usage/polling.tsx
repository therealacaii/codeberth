import { usePlugin } from "@opencode/plugin/gui"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Button } from "@opencode/ui/button"
import { createMemo, createSignal, For, Show } from "solid-js"
import type Usage from "./index"

export function Polling(props: {
  settings: UsageLimits.Privacy
  activity: readonly UsageLimits.Activity[]
  save: (value: UsageLimits.Polling) => void
}) {
  const ctx = usePlugin<typeof Usage>()
  const saved = () => props.settings.polling

  const providers = createMemo(() => {
    const list = new Map<string, string>()

    for (const row of props.activity) {
      if (!row.remoteSource) continue

      const connection = row.connection

      list.set(connection.providerID ?? connection.integrationID, connection.name)
    }

    return list
  })

  const fields = ["intervalMs", "claudeIntervalMs", "timeoutMs"] as const
  const defaults = { intervalMs: 300, claudeIntervalMs: 300, timeoutMs: 10 }

  function submit(form: HTMLFormElement, selected?: readonly string[]) {
    const data = new FormData(form)
    const ms = (key: (typeof fields)[number]) => Math.round(Number(data.get(key)) * 1000)

    props.save({
      providers: selected,
      intervalMs: ms("intervalMs"),
      claudeIntervalMs: ms("claudeIntervalMs"),
      timeoutMs: ms("timeoutMs"),
    })
  }

  return (
    <details>
      <summary class="cursor-pointer font-medium">{ctx.t("providerSchedule")}</summary>
      <Show keyed when={JSON.stringify(saved() ?? {})}>
        {(_key) => {
          const [selected, select] = createSignal(saved()?.providers)

          return (
            <form
              class="flex flex-col gap-2 pt-2"
              onSubmit={(event) => {
                event.preventDefault()
                submit(event.currentTarget, selected())
              }}
              onReset={(event) => {
                event.preventDefault()

                for (const key of fields) {
                  const input = event.currentTarget.elements.namedItem(key)

                  if (input instanceof HTMLInputElement) input.valueAsNumber = defaults[key]
                }

                select(undefined)
                props.save({})
              }}
            >
              <p class="text-v2-text-text-muted">{ctx.t("pollHint")}</p>
              <fieldset disabled={!props.settings.remote} class="min-w-0 flex flex-col gap-2">
                <label class="flex gap-2 items-center">
                  <input
                    type="checkbox"
                    name="includeNew"
                    checked={!selected()}
                    onChange={(event) => select(event.currentTarget.checked ? undefined : [...providers().keys()])}
                  />
                  {ctx.t("allSources")}
                </label>
                <For each={[...providers().keys()]}>
                  {(id) => (
                    <label class="flex gap-2 items-center ps-3">
                      <input
                        type="checkbox"
                        name="provider"
                        value={id}
                        checked={selected()?.includes(id) ?? true}
                        onChange={(event) => {
                          const list = selected() ?? [...providers().keys()]

                          select(event.currentTarget.checked ? [...list, id] : list.filter((key) => key !== id))
                        }}
                      />
                      <bdi>{providers().get(id)}</bdi>
                    </label>
                  )}
                </For>
                <For each={fields}>
                  {(key) => (
                    <label class="flex flex-wrap gap-1 items-center justify-between">
                      {ctx.t(key)}
                      <input
                        type="number"
                        required
                        name={key}
                        min={key === "claudeIntervalMs" ? 60 : 0.001}
                        max={2147483.647}
                        step="0.001"
                        class="w-24 py-1 text-end tabular-nums border-b border-v2-border-border-base"
                        value={(saved()?.[key] ?? defaults[key] * 1000) / 1000}
                      />
                    </label>
                  )}
                </For>
                <div class="flex flex-wrap gap-2">
                  <Button type="submit" size="small">
                    {ctx.t("common.save")}
                  </Button>
                  <Button type="reset" size="small" variant="ghost">
                    {ctx.t("common.default")}
                  </Button>
                </div>
              </fieldset>
            </form>
          )
        }}
      </Show>
    </details>
  )
}
