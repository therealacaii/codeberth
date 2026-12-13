import type { ExperimentalUsageResetInput, UsageLimitsResetStatus } from "@opencode/client/promise"
import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { createSignal, For, onCleanup, onMount, Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { useServerSDK } from "@/runtime/server/client"
import type { ProviderAccount } from "./accounts"
import { resetAction, transitionReset, type ResetEvent, type ResetState } from "./reset-machine"

export function DialogCodexReset(props: {
  account: ProviderAccount
  directory?: string
  region?: "zai" | "zhipu"
  choice?: ExperimentalUsageResetInput["choice"]
  number?: number
}) {
  const dialog = useDialog()
  const language = useLanguage()
  const sdk = useServerSDK()
  const [state, setState] = createSignal<ResetState>({ type: "idle" })
  const controller = new AbortController()

  const target = {
    zai: { provider: "Z.ai", integration: "zai-coding-plan" },
    zhipu: { provider: "Zhipu AI", integration: "zhipuai-coding-plan" },
    openai: { provider: "OpenAI", integration: "openai" },
  }[props.region ?? "openai"]

  const provider = target.provider

  const data = () => {
    const current = state()

    return current.type === "result" ? current.data : undefined
  }

  const date = (time: number) =>
    new Intl.DateTimeFormat(language.intl(), { dateStyle: "medium", timeStyle: "short" }).format(time)

  const label = (status: UsageLimitsResetStatus["status"], free?: boolean) => {
    if (props.region && status === "ready" && !free) return language.t("quota.reset.glmReady")

    if (props.region && status === "unavailable") return language.t("quota.strategy.loadError")

    if (props.region && status === "restored") return language.t("quota.reset.glmRestored")

    if (props.region && status === "limit") return language.t("quota.reset.glmLimit")

    if (props.region && status === "busy") return language.t("quota.reset.glmBusy")

    if (status === "pending" || status === "busy") return language.t("quota.reset.uncertain")

    if (status === "cancelled" || status === "duplicate") return language.t("quota.reset.denied")

    return language.t(`quota.reset.${status}`)
  }

  const dispatch = (event: ResetEvent) => {
    const previous = state()
    const next = transitionReset(previous, event)

    if (next === previous) return
    setState(next)

    if (next.type !== "waiting") return
    const attempt = next.attempt

    void sdk.api.experimental.usage
      .reset(
        {
          credentialID: props.account.id,
          location: props.directory ? { directory: props.directory } : undefined,
          action: next.action,
          choice: next.action === "review" ? props.choice : undefined,
          confirmation: next.confirmation,
        },
        { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(90_000)]) },
      )
      .then(
        (response) => dispatch({ type: "received", data: response.data, attempt }),
        () => dispatch({ type: "failed", attempt }),
      )
  }

  onCleanup(
    sdk.event.on("credential.switched", (event) => {
      if (event.data.integrationID === target.integration && event.data.credentialID !== props.account.id)
        dispatch({ type: "switched" })
    }),
  )

  onMount(() => dispatch({ type: "review" }))
  onCleanup(() => {
    dispatch({ type: "disposed" })
    controller.abort()
  })

  return (
    <Dialog fit>
      <DialogHeader>
        <DialogTitleGroup
          title={props.region ? `${provider} · ${language.t("quota.strategy.saved")}` : language.t("quota.reset.title")}
          description={props.number ? `${props.account.label} · № ${props.number}` : props.account.label}
        />
      </DialogHeader>
      <div class="flex flex-col gap-3 px-5 pb-3 text-[13px] leading-5 text-v2-text-text-base" aria-live="polite">
        <Show
          when={data()}
          fallback={
            <p>
              {state().type === "switched"
                ? language.t("settings.providers.account.switched.title", { provider })
                : language.t("common.loading")}
            </p>
          }
        >
          {(result) => (
            <>
              <Show when={result().window}>
                {(window) => (
                  <strong>
                    {language.t(window() === "week" ? "usage.go.window.weekly" : "usage.go.window.rolling")}
                  </strong>
                )}
              </Show>
              <p>{label(result().status, result().free)}</p>
              <Show when={result().available !== undefined}>
                <p>{language.t("quota.reset.available", { count: result().available ?? "" })}</p>
              </Show>
              <Show when={result().expiresAt}>
                {(at) => <p>{language.t("quota.reset.expires", { date: date(at()) })}</p>}
              </Show>
              <Show when={result().history.length}>
                <details>
                  <summary class="cursor-pointer">{language.t("quota.reset.history")}</summary>
                  <ul data-scrollable class="max-h-44 overflow-y-auto">
                    <For each={result().history}>
                      {(entry) => (
                        <li class="pt-2">
                          <div class="text-v2-text-text-muted">{date(entry.at)}</div>
                          {label(entry.outcome)}
                        </li>
                      )}
                    </For>
                  </ul>
                </details>
              </Show>
            </>
          )}
        </Show>
      </div>
      <DialogFooter>
        <Button variant="ghost" autofocus onClick={() => dialog.close()}>
          {language.t("common.close")}
        </Button>
        <Show when={data()}>
          {(result) => (
            <Show when={resetAction(result())}>
              {(action) => (
                <Button variant="neutral" disabled={dialog.closing} onClick={() => dispatch({ type: action() })}>
                  {action() === "confirm" ? language.t("quota.reset.confirm") : language.t("quota.reset.check")}
                </Button>
              )}
            </Show>
          )}
        </Show>
      </DialogFooter>
    </Dialog>
  )
}
