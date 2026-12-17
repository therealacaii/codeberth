import { createLatest, usePlugin, type ComposerModel, type MountedSession } from "@opencode/plugin/gui"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Button } from "@opencode/ui/button"
import { Loader } from "@opencode/ui/loader"
import { createSignal, For, Match, onCleanup, Show, Switch } from "solid-js"
import type Usage from "./index"

export function Price(props: { session: MountedSession; model: ComposerModel }) {
  const ctx = usePlugin<typeof Usage>()
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  const [revision, reload] = createSignal(0)
  const [status, update] = createSignal<"idle" | "saving" | "failed" | "saved">("idle")

  async function request(signal: AbortSignal, change?: UsageLimits.Price | null) {
    const location = props.session.location

    if (!location || location.workspaceID !== undefined) return null

    const result = await props.session.server.client.experimental.usage.price(
      { location, price: { providerID: props.model.providerID, modelID: props.model.modelID, change } },
      { signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) },
    )

    return result.location.directory === location.directory ? result.data : null
  }

  const current = createLatest(revision, (_, signal) => request(signal))

  async function save(change: UsageLimits.Price | null) {
    if (status() === "saving") return

    update("saving")
    const result = await request(controller.signal, change).catch(() => null)

    if (controller.signal.aborted) return

    update(result ? "saved" : "failed")

    if (result) reload((n) => n + 1)
  }

  function submit(form: HTMLFormElement) {
    const data = new FormData(form)
    const optional = (name: string) => (data.get(name) ? Number(data.get(name)) : undefined)

    void save({
      input: Number(data.get("input")),
      output: Number(data.get("output")),
      read: optional("read"),
      write: optional("write"),
      reasoning: optional("reasoning"),
    })
  }

  return (
    <details
      data-usage-price
      class="border-b border-v2-border-border-base py-2 text-12-regular [overflow-wrap:anywhere]"
    >
      <summary class="cursor-pointer font-medium">
        {ctx.t("prices")} · <bdi>{props.model.modelID}</bdi>
      </summary>
      <Switch>
        <Match when={current.loading}>
          <Loader />
        </Match>
        <Match when={current.error || !current.latest}>
          <p role="status">{ctx.t("unavailable")}</p>
          <Button size="small" variant="ghost" onClick={() => reload((n) => n + 1)}>
            {ctx.t("refresh")}
          </Button>
        </Match>
        <Match when={current.latest}>
          {(setting) => (
            <form
              class="flex flex-col gap-2 pt-2"
              onInput={() => update("idle")}
              onSubmit={(event) => {
                event.preventDefault()
                submit(event.currentTarget)
              }}
            >
              <p>{ctx.t("priceUnit")}</p>
              <p class="text-v2-text-text-muted">{ctx.t("priceHint")}</p>
              <For each={["input", "output", "read", "write", "reasoning"] as const}>
                {(field) => (
                  <label class="flex flex-wrap items-center justify-between gap-1">
                    {ctx.t(field)}
                    <input
                      type="number"
                      min="0"
                      max="1000000000"
                      step="any"
                      name={field}
                      required={field === "input" || field === "output"}
                      disabled={status() === "saving"}
                      class="w-24 max-w-full border-b border-v2-border-border-base py-1 text-end tabular-nums"
                      value={setting().price?.[field] ?? ""}
                    />
                  </label>
                )}
              </For>
              <div class="flex flex-wrap gap-1">
                <Button size="small" type="submit" disabled={status() === "saving"}>
                  {ctx.t("common.save")}
                </Button>
                <Show when={setting().price}>
                  <Button
                    size="small"
                    type="button"
                    variant="ghost"
                    disabled={status() === "saving"}
                    onClick={() => void save(null)}
                  >
                    {ctx.t("priceDefault")}
                  </Button>
                </Show>
              </div>
              <Show when={status() === "failed" || status() === "saved"}>
                <p role="status">{ctx.t(status() === "failed" ? "priceError" : "priceSaved")}</p>
              </Show>
            </form>
          )}
        </Match>
      </Switch>
    </details>
  )
}
