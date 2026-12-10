import { For, Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import type { resultChecks } from "./result-checks"

export function ResultChecksView(props: { result: NonNullable<ReturnType<typeof resultChecks>> }) {
  const language = useLanguage()

  return (
    <section
      aria-label={language.t("session.checks.title")}
      class="flex flex-col gap-1 py-2 text-[13px] leading-5 text-v2-text-text-muted"
    >
      <div class="font-medium text-v2-text-text-base">{language.t("session.checks.title")}</div>
      <dl class="flex flex-col gap-1">
        <For each={["passed", "failed", "unknown"] as const}>
          {(status) => {
            const checks = () => props.result.recorded.filter((check) => check.status === status)

            return (
              <Show when={checks().length}>
                <div class="flex min-w-0 flex-wrap gap-x-2">
                  <dt>{language.t(`session.checks.${status}`)}</dt>
                  <For each={checks()}>
                    {(check) => (
                      <dd class="min-w-0 max-w-full [overflow-wrap:anywhere]" title={check.directory}>
                        <code dir="auto" class="text-v2-text-text-base">
                          {check.command}
                        </code>
                      </dd>
                    )}
                  </For>
                </div>
              </Show>
            )
          }}
        </For>
        <Show when={props.result.missing.length}>
          <div class="flex min-w-0 flex-wrap gap-x-2">
            <dt>{language.t("session.checks.missing")}</dt>
            <dd>{language.list(props.result.missing.map((kind) => language.t(`session.checks.kind.${kind}`)))}</dd>
          </div>
        </Show>
      </dl>
    </section>
  )
}
