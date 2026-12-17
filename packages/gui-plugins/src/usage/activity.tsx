import { usePlugin } from "@opencode/plugin/gui"
import { UsageLimits } from "@opencode/schema/usage-limits"
import { Button } from "@opencode/ui/button"
import { createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import type Usage from "./index"

export function Activity(props: {
  readonly: boolean
  values: readonly UsageLimits.Measurement[]
  save: (kind: UsageLimits.ManualKind, limit: number | null) => Promise<boolean>
}) {
  const ctx = usePlugin<typeof Usage>()
  const locale = () => (ctx.locale.locale() === "zht" ? "zh-TW" : ctx.locale.locale())

  const local = createMemo(() =>
    props.values.filter((item) => item.source === "local" && item.scope.type === "connection"),
  )

  const models = createMemo(() =>
    props.values.filter(
      (item) => item.source === "local" && item.resource === "requests" && item.scope.type === "model",
    ),
  )

  const [kind, choose] = createSignal<UsageLimits.ManualKind>("rpm")

  const current = () =>
    props.values.find((item) => item.source === "manual" && (item.manualKind ?? "rpm") === kind())?.limit

  const [draft, edit] = createSignal<string>()
  const [state, setState] = createSignal<"idle" | "saving" | "failed">("idle")
  const controller = new AbortController()

  onCleanup(() => controller.abort())

  async function submit(value: number | null) {
    if (state() === "saving") return

    setState("saving")
    const saved = await props.save(kind(), value)

    if (controller.signal.aborted) return

    setState(saved ? "idle" : "failed")

    if (saved) edit(undefined)
  }

  function amount(resource: "tokens" | "requests", period: "rolling" | "fixed") {
    const item = local().find((row) => row.resource === resource && row.window.type === period)

    return item?.used?.toLocaleString(locale()) ?? "—"
  }

  return (
    <div class="mt-2 text-12-regular tabular-nums">
      <Show when={local().some((item) => item.window.type === "fixed")}>
        <table class="w-full text-start" data-usage-activity="">
          <thead>
            <tr class="text-v2-text-text-muted">
              <th class="text-start font-normal">{ctx.t("local")}</th>
              <th class="text-end font-normal">{(60).toLocaleString(locale(), { style: "unit", unit: "second" })}</th>
              <th class="text-end font-normal">{ctx.t("today")} UTC</th>
            </tr>
          </thead>
          <tbody>
            <For each={["requests", "tokens"] as const}>
              {(resource) => (
                <tr>
                  <th scope="row" class="text-start font-normal">
                    {ctx.t(resource === "tokens" ? "reportedTokens" : "requests")}
                  </th>
                  <td class="text-end">{amount(resource, "rolling")}</td>
                  <td class="text-end">{amount(resource, "fixed")}</td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
        <details class="my-1">
          <summary class="cursor-pointer">
            {ctx.t("models")} · {models().length.toLocaleString(locale())}
          </summary>
          <For each={models()}>
            {(item) => (
              <div class="flex flex-wrap justify-between gap-x-2">
                <bdi>{item.scope.modelID}</bdi>
                <span>
                  {item.used?.toLocaleString(locale())} ·{" "}
                  {new Date(item.successfulAt ?? item.observedAt).toLocaleTimeString(locale(), { timeZone: "UTC" })} UTC
                </span>
              </div>
            )}
          </For>
        </details>
      </Show>
      <Show
        when={!props.readonly && draft() !== undefined}
        fallback={
          <Button size="small" variant="ghost" disabled={props.readonly} onClick={() => edit(String(current() ?? ""))}>
            {ctx.t("manualLimits")}
          </Button>
        }
      >
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void submit(Number(draft()))
          }}
        >
          <select
            class="max-w-full my-1"
            aria-label={ctx.t("manualLimits")}
            disabled={state() === "saving"}
            value={kind()}
            onChange={(event) => {
              const value = UsageLimits.manualKinds.find((item) => item === event.currentTarget.value)

              if (!value) return

              choose(value)
              edit(String(current() ?? ""))
              setState("idle")
            }}
          >
            <For each={UsageLimits.manualKinds}>{(item) => <option value={item}>{ctx.t(item)}</option>}</For>
          </select>
          <label class="flex flex-wrap items-center justify-between gap-1">
            {ctx.t("limit")}
            <input
              class="w-24 rounded-sm border border-v2-border-border-base p-1"
              required
              type="number"
              min="1"
              max={Number.MAX_SAFE_INTEGER}
              step="1"
              disabled={state() === "saving"}
              value={draft() ?? ""}
              onInput={(event) => edit(event.currentTarget.value)}
            />
          </label>
          <p class="my-1 text-v2-text-text-muted">{ctx.t(kind() === "rpm" ? "advisory" : "resetHint")}</p>
          <div class="flex flex-wrap gap-1">
            <Button size="small" type="submit" disabled={state() === "saving"}>
              {ctx.t("common.save")}
            </Button>
            <Show when={current() !== undefined}>
              <Button
                size="small"
                type="button"
                variant="ghost"
                disabled={state() === "saving"}
                onClick={() => void submit(null)}
              >
                {ctx.t("common.reset")}
              </Button>
            </Show>
            <Button
              size="small"
              type="button"
              variant="ghost"
              disabled={state() === "saving"}
              onClick={() => {
                setState("idle")
                edit(undefined)
              }}
            >
              {ctx.t("common.cancel")}
            </Button>
          </div>
          <Show when={state() === "failed"}>
            <p role="alert">{ctx.t("saveFailed")}</p>
          </Show>
        </form>
      </Show>
    </div>
  )
}
