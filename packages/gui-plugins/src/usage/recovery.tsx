import { usePlugin, type MountedSession } from "@opencode/plugin/gui"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Button } from "@opencode/ui/button"
import { createSignal, For, onCleanup, Show } from "solid-js"
import { countdown } from "./format"
import type Usage from "./index"

export function Recovery(props: {
  session: MountedSession
  settings: UsageLimits.Recovery
  editing: boolean
  now: number
  reload: () => void
}) {
  const ctx = usePlugin<typeof Usage>()
  const controller = new AbortController()
  const [status, setStatus] = createSignal<"idle" | "saving" | "failed">("idle")
  const pending = () => props.settings.pending.find((item) => item.sessionID === props.session.id)
  const locale = () => (ctx.locale.locale() === "zht" ? "zh-TW" : ctx.locale.locale())

  onCleanup(() => controller.abort())

  async function change(input: UsageLimits.RecoveryInput) {
    const location = props.session.location

    if (status() === "saving") return

    if (!location || location.workspaceID !== undefined) return setStatus("failed")

    setStatus("saving")

    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)])

    const result = await props.session.server.client.experimental.usage
      .recovery({ location, change: input }, { signal })
      .catch(() => null)

    if (controller.signal.aborted) return

    setStatus(result?.data && result.location.directory === location.directory ? "idle" : "failed")
    props.reload()
  }

  return (
    <div class="text-12-regular [overflow-wrap:anywhere]">
      <Show keyed when={pending()?.id}>
        {(id) => (
          <div class="flex flex-col items-start gap-1 py-2">
            <p role="status">
              <Show when={pending()?.resumeAt} fallback={ctx.t("waitingForReset")}>
                {(at) => (
                  <>
                    {ctx.t("resumeTime")}{" "}
                    <bdi>{new Date(at()).toLocaleString(locale(), { dateStyle: "medium", timeStyle: "medium" })}</bdi>
                  </>
                )}
              </Show>
            </p>
            <Show when={(pending()?.resumeAt ?? 0) > props.now && pending()?.resumeAt}>
              {(at) => (
                <span class="text-v2-text-text-muted">
                  {ctx.t("resetIn", { duration: countdown(at() - props.now, locale(), ctx.stores.rows.value) })}
                </span>
              )}
            </Show>
            <Button
              size="small"
              variant="neutral"
              class="h-auto max-w-full whitespace-normal text-start"
              disabled={status() === "saving"}
              onClick={() => {
                const item = pending()

                if (item?.id === id) void change({ cancel: id, sessionID: item.sessionID })
              }}
            >
              {ctx.t("cancelResume")}
            </Button>
          </div>
        )}
      </Show>
      <Show when={props.editing}>
        <details class="border-b border-v2-border-border-base py-2">
          <summary class="cursor-pointer font-medium">{ctx.t("recoverySettings")}</summary>
          <fieldset disabled={status() === "saving"} class="flex min-w-0 flex-col gap-2 pt-2">
            <For each={["wait", "resume"] as const}>
              {(key) => (
                <label class="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name={key}
                    checked={props.settings[key]}
                    onChange={(event) => {
                      const checked = event.currentTarget.checked

                      event.currentTarget.checked = props.settings[key]
                      void change(key === "wait" ? { wait: checked } : { resume: checked })
                    }}
                  />
                  {ctx.t(key === "wait" ? "waitForReset" : "resumeOnReset")}
                </label>
              )}
            </For>
            <p class="text-v2-text-text-muted">{ctx.t("recoveryHint")}</p>
          </fieldset>
        </details>
      </Show>
      <Show when={status() === "failed"}>
        <p role="alert">{ctx.t("privacyError")}</p>
      </Show>
    </div>
  )
}
