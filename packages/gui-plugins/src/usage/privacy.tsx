import { usePlugin, type MountedSession } from "@opencode/plugin/gui"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Button } from "@opencode/ui/button"
import { Loader } from "@opencode/ui/loader"
import { createSignal, For, onCleanup, Show } from "solid-js"
import { dailyReport, intervals, transition, type Action, type Event, type State } from "./privacy-machine"
import type Usage from "./index"
import { Polling } from "./polling"

export function Privacy(props: {
  session: MountedSession
  settings: UsageLimits.Privacy
  metricsAvailable?: boolean
  activity: readonly UsageLimits.Activity[]
  now: number
  reload: () => void
}) {
  const ctx = usePlugin<typeof Usage>()
  const [state, update] = createSignal<State>({ status: "idle" })
  const controller = new AbortController()
  const days = [31, 90, 365] as const

  const duration = (value: number) =>
    value.toLocaleString(ctx.locale.locale() === "zht" ? "zh-TW" : ctx.locale.locale(), {
      style: "unit",
      unit: "day",
      unitDisplay: "long",
    })

  const confirmation = () => {
    const current = state()

    if (current.status !== "confirm") return

    return "days" in current.action ? { duration: duration(current.action.days) } : { duration: undefined }
  }

  const busy = () => state().status === "working"
  const choose = (action: Action) => dispatch({ type: "choose", action, days: props.settings.days })

  function dispatch(event: Event) {
    const previous = state()
    const next = transition(previous, event)

    if (previous === next) return

    update(next)

    if (next.status !== "working") return

    void submit(next.action).catch(() => {
      if (controller.signal.aborted) return

      props.reload()
      dispatch({ type: "finish", result: "failed" })
    })
  }

  async function submit(action: Action) {
    const location = props.session.location

    if (!location || location.workspaceID !== undefined) return dispatch({ type: "finish", result: "failed" })

    const api = props.session.server.client.experimental.usage
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])

    if (action === "export") {
      const boundaries = intervals(props.now, props.settings.days)
      const result = await api.analysis({ location, group: "time", boundaries }, { signal })

      if (controller.signal.aborted) return

      const content =
        result.location.directory === location.directory && result.data && dailyReport(boundaries, result.data)

      if (!content) return dispatch({ type: "finish", result: "failed" })

      const saved = await ctx.system.save({ name: "codeberth-usage.json", content })

      if (controller.signal.aborted) return

      return dispatch({ type: "finish", result: saved ? "saved" : "idle" })
    }

    const result = await api.privacy({ location, change: action }, { signal })

    if (controller.signal.aborted) return

    props.reload()
    dispatch({
      type: "finish",
      result: result.location.directory === location.directory && result.data ? "saved" : "failed",
    })
  }

  onCleanup(() => {
    controller.abort()
    dispatch({ type: "dispose" })
  })

  return (
    <details class="border-b border-v2-border-border-base py-2 text-12-regular [overflow-wrap:anywhere]">
      <summary class="cursor-pointer font-medium">{ctx.t("privacy")}</summary>
      <fieldset disabled={busy() || !!confirmation()} class="flex min-w-0 flex-col gap-2 pt-2">
        <For each={["remote", "analytics"] as const}>
          {(key) => (
            <label class="flex items-center gap-2">
              <input
                type="checkbox"
                name={key}
                checked={props.settings[key]}
                onChange={(event) => {
                  const checked = event.currentTarget.checked

                  event.currentTarget.checked = props.settings[key]
                  choose(key === "remote" ? { remote: checked } : { analytics: checked })
                }}
              />
              {ctx.t(key === "remote" ? "remoteReads" : "saveAnalytics")}
            </label>
          )}
        </For>
        <p class="text-v2-text-text-muted">{ctx.t("privacyHint")}</p>
        <Show when={props.metricsAvailable !== undefined}>
          <label class="flex items-center gap-2">
            <input
              type="checkbox"
              name="metrics"
              disabled={!props.metricsAvailable && !props.settings.metrics}
              checked={!!props.settings.metrics}
              onChange={(event) => {
                const metrics = event.currentTarget.checked

                event.currentTarget.checked = !!props.settings.metrics
                choose({ metrics })
              }}
            />
            {ctx.t("sendMetrics")}
          </label>
          <p class="text-v2-text-text-muted">{ctx.t(props.metricsAvailable ? "metricsHint" : "collectorMissing")}</p>
        </Show>
        <Polling activity={props.activity} settings={props.settings} save={(polling) => choose({ polling })} />
        <label class="flex flex-wrap items-center justify-between gap-1">
          {ctx.t("retention")}
          <select
            class="max-w-full"
            name="retention"
            value={String(props.settings.days)}
            onChange={(event) => {
              const value = days.find((n) => String(n) === event.currentTarget.value)

              event.currentTarget.value = String(props.settings.days)

              if (value) choose({ days: value })
            }}
          >
            <For each={days}>{(n) => <option value={n}>{duration(n)}</option>}</For>
          </select>
        </label>
        <div class="flex flex-wrap gap-1">
          <Button size="small" variant="ghost" onClick={() => choose("export")}>
            {ctx.t("exportDays")}
          </Button>
          <Button size="small" variant="ghost" onClick={() => choose({ clear: true })}>
            {ctx.t("clearStats")}
          </Button>
        </div>
      </fieldset>
      <Show when={confirmation()}>
        {(action) => (
          <div class="pt-2" role="alert">
            <p>{ctx.t(action().duration ? "confirmShorter" : "confirmClear")}</p>
            <Show when={action().duration}>{(value) => <p>{value()}</p>}</Show>
            <div class="flex flex-wrap gap-1 pt-1">
              <Button size="small" variant="ghost" onClick={() => dispatch({ type: "cancel" })}>
                {ctx.t("common.cancel")}
              </Button>
              <Button size="small" onClick={() => dispatch({ type: "confirm" })}>
                {ctx.t("common.delete")}
              </Button>
            </div>
          </div>
        )}
      </Show>
      <Show when={busy()}>
        <Loader />
      </Show>
      <Show when={state().status === "failed"}>
        <p role="alert">{ctx.t("privacyError")}</p>
      </Show>
      <Show when={state().status === "saved"}>
        <p role="status">{ctx.t("privacySaved")}</p>
      </Show>
    </details>
  )
}
