import { For, Show } from "solid-js"
import { useGlobal } from "@/runtime/server/runtime"
import { useLanguage } from "@/runtime/i18n/language"
import { features, modes, type WorkPreferences, type WorkScope } from "@/runtime/work"

export function WorkSettings(props: { scope: WorkScope; changeFolder?: (value: WorkPreferences) => void }) {
  const language = useLanguage()
  const work = useGlobal().folders.work
  const local = () => (props.changeFolder ? props.scope.folder : work.get(props.scope))
  const inherited = () => !!(props.scope.project || props.scope.chat || props.changeFolder)

  const row = (feature?: (typeof features)[number]) => {
    const label = () => language.t(feature ? `session.work.${feature}` : "session.work.label")
    const value = () => local()?.[feature ?? "plan"] ?? (inherited() ? "" : "auto")
    const mixed = () => !feature && features.some((key) => local()?.[key] !== local()?.plan)
    const effective = () => work.resolve(props.scope, feature ?? "plan")

    const update = (selected: string) => {
      const mode = modes.find((item) => item === selected)
      const next = feature ? { ...local(), [feature]: mode } : { plan: mode, tasks: mode, artifacts: mode }

      if (props.changeFolder) return props.changeFolder(next)
      work.update(props.scope, next)
    }

    return (
      <label class="flex flex-wrap items-center justify-between gap-2 text-13-medium">
        <span class="min-w-0">
          {label()}
          <Show when={feature && !value()}>
            <span class="block text-12-regular text-v2-text-text-muted">
              {language.t(effective().source)} · {language.t(`session.work.${effective().value}`)}
            </span>
          </Show>
        </span>
        <select
          class="max-w-full rounded-md border border-v2-border-border-base bg-transparent px-2 py-1 text-13-regular"
          aria-label={label()}
          onChange={(event) => update(event.currentTarget.value)}
        >
          <Show when={mixed()}>
            <option disabled selected>
              {language.t("session.work.separate")}
            </option>
          </Show>
          <Show when={inherited()}>
            <option value="" selected={!mixed() && !value()}>
              {language.t("quota.strategy.inherit")}
            </option>
          </Show>
          <For each={modes}>
            {(mode) => (
              <option value={mode} selected={!mixed() && value() === mode}>
                {language.t(`session.work.${mode}`)}
              </option>
            )}
          </For>
        </select>
      </label>
    )
  }

  return (
    <section class="flex min-w-0 flex-col gap-2 py-3" aria-label={language.t("session.work.label")}>
      {row()}
      <p class="text-12-regular text-v2-text-text-muted">{language.t("session.work.cost")}</p>
      <details>
        <summary class="cursor-pointer text-12-medium">{language.t("session.work.separate")}</summary>
        <div class="flex flex-col gap-2 pt-2">
          <For each={features}>{row}</For>
        </div>
      </details>
    </section>
  )
}
