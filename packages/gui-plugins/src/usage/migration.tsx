import { usePlugin, type MountedSession } from "@opencode/plugin/gui"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Button } from "@opencode/ui/button"
import { createSignal, For, onCleanup, Show } from "solid-js"
import type Usage from "./index"
import { resetWindow, rowID } from "./row"

type Plan = UsageLimits.Migration

type Preferences = NonNullable<Plan["preferences"]>

type State =
  | { status: "idle" | "loading" | "saving" }
  | { status: "preview"; plan: Plan; before: string }
  | {
      status: "notice"
      message: "importChanged" | "importDone" | "importMissing" | "privacySaved" | "privacyError" | "importInvalid"
    }

function resolve(snapshot: UsageLimits.Snapshot, preferences: Preferences) {
  let skipped = 0

  function match(rows: Preferences["hiddenRows"]) {
    return rows?.flatMap((row) => {
      const owner = snapshot.activity.find((item) => item.connection.id === row.connection)

      const readings = owner?.measurements.filter((item) => {
        if (item.source === "manual" || item.custom) return false

        if (row.kind === "openai:credits") return item.resource === "balance"

        if (row.kind === "openai:resets") return item.resource === "resets"

        if (row.kind === "named:status") return item.resource === "access"

        if (item.resource !== "quota") return false

        const period = resetWindow(item)

        return (
          row.kind === "aggregate" ||
          (row.kind === "window:five_hour" && period === "fiveHour") ||
          (row.kind === "window:week" && period === "weekly") ||
          (row.kind === "window:month" && period === "monthly") ||
          (row.kind === "window:day" && period === "daily")
        )
      })

      if (readings?.length === 1) return [rowID(row.connection, readings[0])]

      skipped++

      return []
    })
  }

  const hidden = match(preferences.hiddenRows) ?? []
  const order = match(preferences.rowOrder) ?? []
  const go = preferences.goWindows

  if (go) {
    for (const row of snapshot.activity) {
      if (row.connection.providerID !== "opencode-go" && row.connection.providerID !== "opencode") continue

      for (const item of row.measurements) {
        if (row.connection.providerID === "opencode" && item.plan !== "OpenCode Go") continue

        const period = resetWindow(item)
        const key = period === "fiveHour" ? "rolling" : period

        if (item.resource === "quota" && key && !go.includes(key)) hidden.push(rowID(row.connection.id, item))
      }
    }
  }

  return { hidden, order, skipped }
}

export function Migration(props: { session: MountedSession; snapshot: UsageLimits.Snapshot; reload: () => void }) {
  const ctx = usePlugin<typeof Usage>()
  const stores = ctx.stores
  const [state, set] = createSignal<State>({ status: "idle" })
  const controller = new AbortController()

  const version = () =>
    JSON.stringify([stores.display.value, stores.rows.value, stores.alerts.value, stores.updates.value])

  const busy = () => state().status === "loading" || state().status === "saving"

  const preview = () => {
    const current = state()

    return current.status === "preview" ? current : undefined
  }

  const notice = () => {
    const current = state()

    return current.status === "notice" ? ctx.t(current.message) : undefined
  }

  const label = (value: boolean) => ctx.t(value ? "active" : "inactive")
  const locale = () => (ctx.locale.locale() === "zht" ? "zh-TW" : ctx.locale.locale())

  onCleanup(() => controller.abort())

  function apply(plan: Plan) {
    const prefs = plan.preferences

    if (!prefs) return

    const rows = resolve(props.snapshot, prefs)
    const fresh = !stores.display.value.imported

    stores.rows.update((draft) => {
      if (fresh) {
        draft.bare = prefs.bare ?? draft.bare
        draft.single = prefs.single ?? draft.single
        draft.spaced = prefs.spaced ?? draft.spaced
        draft.decimals = prefs.decimals ?? draft.decimals
        draft.detailed = prefs.detailed ?? draft.detailed
        draft.projection = prefs.projection ?? draft.projection
      }

      draft.hidden = [...new Set([...draft.hidden, ...rows.hidden])]
      draft.order = [...new Set([...rows.order, ...draft.order])]
    })

    if (fresh && prefs.alerts) stores.alerts.set(prefs.alerts)

    if (fresh && plan.polling?.intervalMs) stores.updates.set({ minutes: -2 })

    stores.display.update((draft) => {
      if (plan.revision) draft.completed = [...(draft.completed ?? []), plan.revision]

      if (fresh) {
        draft.used = prefs.used ?? draft.used
        draft.zenMonthly = prefs.monthly ?? draft.zenMonthly

        if (prefs.mutedRates) draft.mutedRates = [...prefs.mutedRates]

        draft.imported = true
      }

      if (prefs.hidden) draft.hidden = [...new Set([...draft.hidden, ...prefs.hidden])]

      if (prefs.order) draft.order = [...new Set([...prefs.order, ...draft.order])]
    })
  }

  async function submit(confirm: boolean) {
    const current = preview()
    const location = props.session.location

    if (!location || location.workspaceID !== undefined || busy()) return

    const before = version()

    if (confirm && (!current?.plan.revision || before !== current.before))
      return set({ status: "notice", message: "importChanged" })

    if (confirm && current?.plan.status === "done") {
      apply(current.plan)
      props.reload()

      return set({ status: "notice", message: "privacySaved" })
    }

    set({ status: confirm ? "saving" : "loading" })

    const result = await props.session.server.client.experimental.usage
      .migration(
        { location, revision: confirm ? current?.plan.revision : undefined },
        { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) },
      )
      .catch(() => null)

    if (controller.signal.aborted) return

    const plan = result?.location.directory === location.directory ? result.data : undefined

    if (plan?.status === "preview") return set({ status: "preview", plan, before })

    if (plan?.status === "done" && plan.revision && !stores.display.value.completed?.includes(plan.revision))
      return set({ status: "preview", plan, before })

    if (plan?.status === "applied") {
      props.reload()

      if (before !== version()) return set({ status: "notice", message: "importChanged" })

      apply(plan)

      return set({ status: "notice", message: "privacySaved" })
    }

    const messages = {
      done: "importDone",
      changed: "importChanged",
      missing: "importMissing",
      invalid: "importInvalid",
      unavailable: "privacyError",
    } as const

    set({ status: "notice", message: messages[plan?.status ?? "unavailable"] })
  }

  return (
    <section data-usage-import class="py-2 text-12-regular [overflow-wrap:anywhere]">
      <Show
        when={preview()}
        fallback={
          <Button
            size="small"
            variant="outline"
            class="h-auto max-w-full whitespace-normal"
            disabled={busy()}
            onClick={() => void submit(false)}
          >
            {busy() ? ctx.t("loading") : ctx.t("importPreview")}
          </Button>
        }
      >
        {(value) => {
          const plan = () => value().plan
          const prefs = () => plan().preferences ?? {}
          const rows = () => resolve(props.snapshot, prefs())
          const skipped = () => (plan().skipped ?? 0) + rows().skipped

          const names = (ids: readonly string[]) =>
            ids
              .flatMap((id) =>
                props.snapshot.activity.filter((row) => row.connection.id === id).map((row) => row.connection.name),
              )
              .join(", ")

          return (
            <div class="flex flex-col gap-1">
              <strong>{ctx.t("importPreview")}</strong>
              <Show when={plan().status !== "done"} fallback={<p>{ctx.t("display")} · {ctx.t("notifications")}</p>}>
                <p>{ctx.t("importScope")}</p>
                <div>
                  {ctx.t("custom")}: {ctx.t("local")} {plan().local} · {ctx.t("remoteReads")} {plan().remote}
                </div>
              </Show>
              <Show when={!stores.display.value.imported}>
                <Show when={prefs().monthly !== undefined}>
                  <div>{ctx.t("zenMonthly")}: {prefs().monthly}</div>
                </Show>
                <Show when={prefs().used !== undefined}>
                  <div>
                    {ctx.t("display")}: {ctx.t(prefs().used ? "used" : "left")}
                  </div>
                </Show>
                <For each={["single", "detailed", "projection", "spaced", "bare"] as const}>
                  {(key) => (
                    <Show when={prefs()[key] !== undefined}>
                      <div>
                        {ctx.t(key)}: {label(!!prefs()[key])}
                      </div>
                    </Show>
                  )}
                </For>
                <Show when={prefs().decimals !== undefined}>
                  <div>
                    {ctx.t("decimals")}: {prefs().decimals}
                  </div>
                </Show>
                <Show when={prefs().alerts}>
                  {(alerts) => (
                    <div>
                      {ctx.t("notifications")}: {label(!!alerts().enabled.length)} · {alerts().thresholds.join(", ")}%
                    </div>
                  )}
                </Show>
              </Show>
              <Show when={prefs().hidden?.length || rows().hidden.length}>
                <div>
                  {ctx.t("importHidden")}: {names(prefs().hidden ?? [])} ({rows().hidden.length})
                </div>
              </Show>
              <Show when={prefs().order?.length || rows().order.length}>
                <div>
                  {ctx.t("importOrder")}: {names(prefs().order ?? [])} ({rows().order.length})
                </div>
              </Show>
              <Show when={plan().polling}>
                {(settings) => (
                  <>
                    <Show when={settings().providers}>
                      {(providers) => (
                        <div>
                          {ctx.t("remoteReads")}: {providers().join(", ") || label(false)}
                        </div>
                      )}
                    </Show>
                    <For each={["intervalMs", "claudeIntervalMs", "timeoutMs"] as const}>
                      {(key) => (
                        <Show when={settings()[key]}>
                          {(ms) => (
                            <div>
                              {ctx.t(key)}: {(ms() / 1000).toLocaleString(locale())}
                            </div>
                          )}
                        </Show>
                      )}
                    </For>
                  </>
                )}
              </Show>
              <Show when={plan().wait !== undefined}>
                <div>
                  {ctx.t("waitForReset")}: {label(!!plan().wait)}
                </div>
              </Show>
              <Show when={plan().resume !== undefined}>
                <div>
                  {ctx.t("resumeOnReset")}: {label(!!plan().resume)}
                </div>
              </Show>
              <Show when={skipped()}>
                <div>{ctx.t("importSkipped", { count: skipped() })}</div>
              </Show>
              <div class="flex flex-wrap gap-1">
                <Button size="small" variant="outline" onClick={() => set({ status: "idle" })}>
                  {ctx.t("back")}
                </Button>
                <Button size="small" class="h-auto max-w-full whitespace-normal" onClick={() => void submit(true)}>
                  {ctx.t("importApply")}
                </Button>
              </div>
            </div>
          )
        }}
      </Show>
      <div role="status">{notice()}</div>
    </section>
  )
}
