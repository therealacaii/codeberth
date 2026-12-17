import { createLatest, usePlugin, type ComposerModel, type MountedSession } from "@opencode/plugin/gui"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Button } from "@opencode/ui/button"
import { createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import type Usage from "./index"
import { Readings } from "./readings"

const modes = ["manual", "priority", "maximum", "reset", "balanced", "economy", "reserve"] as const

type Group = UsageLimits.RouteGroup

export function Routing(props: { session: MountedSession; model: ComposerModel; snapshot: UsageLimits.Snapshot }) {
  const ctx = usePlugin<typeof Usage>()
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  const [revision, reload] = createSignal(0)
  const [chatOnly, setChatOnly] = createSignal(true)
  const [draft, edit] = createSignal<Group>()
  const [grabbed, grab] = createSignal<string>()
  const [status, setStatus] = createSignal<"idle" | "saving" | "failed">("idle")

  async function request(signal: AbortSignal, change?: Group | null) {
    const location = props.session.location

    if (!location || location.workspaceID !== undefined) return null

    const result = await props.session.server.client.experimental.usage.route(
      {
        location,
        route: {
          providerID: props.model.providerID,
          modelID: props.model.modelID,
          sessionID: props.session.id,
          chatOnly: chatOnly(),
          change: change ? { ...change, members: [...change.members] } : change,
        },
      },
      { signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) },
    )

    return result.location.directory === location.directory ? result.data : null
  }

  const plan = createLatest(
    () =>
      [props.snapshot, revision(), chatOnly(), props.session.id, props.model.providerID, props.model.modelID] as const,
    (_, signal) => request(signal),
  )

  const options = createMemo(() => plan.latest?.options ?? [])
  const rows = createMemo(() => new Map(props.snapshot.activity.map((row) => [row.connection.id, row.connection])))
  const active = () => options().find((item) => rows().get(item.id)?.active)?.id

  const pinned = createMemo(() => {
    const group = plan.latest?.group

    if (group?.mode !== "manual" || plan.latest?.next) return

    return props.snapshot.activity.find((row) => row.connection.id === group.members[0])
  })

  const metered = () => options().some((item) => !item.included && draft()?.members.includes(item.id))
  const keys = () => options().filter((item) => !item.included)
  const backup = () => draft()?.backup

  const reset = createMemo(() => {
    const route = plan.latest

    if (route?.next?.reason !== "backup" || !route.group) return

    // Each subscription must clear all its exhausted windows. Only one subscription needs to recover.
    const times = route.group.members.flatMap((id) => {
      const row = props.snapshot.activity.find((item) => item.connection.id === id)

      const windows = row?.measurements.filter(
        (item) =>
          item.resource === "quota" &&
          item.scope.type === "connection" &&
          item.state === "known" &&
          !item.conflict &&
          !item.error &&
          !item.roundedRemaining &&
          item.remaining === 0 &&
          (item.source === "official" || item.source === "sdk"),
      )

      if (!windows?.length) return []
      const ends = windows.map((item) => item.resetsAt ?? 0)

      return ends.every((at) => at > props.snapshot.observedAt) ? [Math.max(...ends)] : []
    })

    if (times.length === route.group.members.length && times.length) return Math.min(...times)
  })

  const balance = () =>
    plan.latest?.spending?.find((row) => row.period === (draft() ?? plan.latest?.group)?.backup?.period)

  const money = (usd: number) =>
    usd.toLocaleString(ctx.locale.locale() === "zht" ? "zh-TW" : ctx.locale.locale(), {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 6,
    })

  const available = () =>
    Math.max(0, ((draft() ?? plan.latest?.group)?.backup?.limit ?? 0) - (balance()?.used ?? 0) - (balance()?.held ?? 0))

  function update(change: Partial<NonNullable<Group["backup"]>>) {
    const group = draft()

    if (!group?.backup) return
    edit({ ...group, backup: { ...group.backup, ...change } })
  }

  const valid = () =>
    (draft()?.mode === "priority" ? !!draft()?.members.length : draft()?.members.includes(active() ?? "")) &&
    (!metered() || draft()?.allowMetered) &&
    (!backup() || (!!plan.latest?.ceiling && backup()!.limit > 0 && keys().some((item) => item.id === backup()!.id))) &&
    draft()?.members.every((id) => options().some((item) => item.id === id))

  function label(id: string) {
    const row = rows().get(id)

    if (!row) return ctx.t("unavailableMetric")

    const name = row.ordinal ? `${row.name} #${row.ordinal}` : row.name

    return row.providerID === "openai" ? `${name} · ${ctx.t(row.method)}` : name
  }

  function reason(value: UsageLimits.RouteReason) {
    if (value === "priority") return ctx.t("importOrder")

    if (value === "reset") return ctx.t("soonest")

    return ctx.t(value === "retry" ? "routeRepeat" : value)
  }

  const ordered = createMemo(() => {
    const group = draft()

    const ids = options()
      .filter((option) => group?.mode === "manual" || !plan.latest?.spending || option.included)
      .map((option) => option.id)

    if (group?.mode !== "priority") return ids

    return [...group.members, ...ids.filter((id) => !group.members.includes(id))]
  })

  function move(id: string, index: number) {
    const group = draft()

    if (group?.mode !== "priority" || status() === "saving") return
    const members = [...group.members]
    const from = members.indexOf(id)

    if (from < 0 || index < 0 || index >= members.length || from === index) return
    members.splice(index, 0, ...members.splice(from, 1))
    edit({ ...group, members })
  }

  async function save(change: Group | null) {
    if (status() === "saving") return

    setStatus("saving")
    const result = await request(controller.signal, change).catch(() => null)

    if (controller.signal.aborted) return

    if (!result || result.rejected) {
      setStatus("failed")

      return
    }

    setStatus("idle")
    edit(undefined)
    setChatOnly(true)
    reload((n) => n + 1)
  }

  function open() {
    const group = plan.latest?.group
    const current = active()

    setStatus("idle")
    edit(
      group ?? {
        mode: plan.latest?.spending ? "priority" : "manual",
        members: plan.latest?.spending
          ? options()
              .filter((item) => item.included)
              .map((item) => item.id)
          : current
            ? [current]
            : [],
        allowMetered: false,
        reserve: 20,
      },
    )
  }

  return (
    <Show when={plan.latest && (options().length > 1 || plan.latest.group || plan.latest.rejected)}>
      <div data-usage-routing class="flex flex-col gap-1 pt-2">
        <div role="status">
          <Show when={plan.latest?.next} fallback={<p>{ctx.t("routeBlocked")}</p>}>
            {(next) => (
              <p data-route-next>
                {ctx.t("routeNext")}: <bdi>{label(next().id)}</bdi> · {reason(next().reason)}
                <Show when={reset()}>
                  {(at) => (
                    <span class="block">
                      {ctx.t("nextReset")}: {new Date(at()).toLocaleString(ctx.locale.locale() === "zht" ? "zh-TW" : ctx.locale.locale())}
                    </span>
                  )}
                </Show>
              </p>
            )}
          </Show>
          <Show when={pinned()}>
            {(row) => (
              <div>
                <bdi>{label(row().connection.id)}</bdi>
                <Readings
                  owner={row().connection.id}
                  editing={false}
                  now={props.snapshot.observedAt}
                  values={row().measurements.filter(
                    (item) =>
                      (!item.scope.modelID || item.scope.modelID === props.model.modelID) &&
                      item.state !== "stale" &&
                      (item.error || item.blocked || item.remaining === 0),
                  )}
                />
              </div>
            )}
          </Show>
          <Show when={plan.latest?.last}>
            {(last) => (
              <p data-route-last>
                {ctx.t("routeLast")}: <bdi>{label(last().id)}</bdi> · {reason(last().reason)}
              </p>
            )}
          </Show>
          <Show when={!draft() && plan.latest?.group?.backup}>
            {(saved) => (
              <section class="mt-2 flex flex-col gap-1 rounded-lg border border-v2-border-border-base p-2">
                <strong>
                  {ctx.t("backup")} · {ctx.t(saved().ask ? "backupAsk" : "backupAuto")}
                </strong>
                <span>
                  {label(saved().id)} · {ctx.t("left")}: {money(available())} / {money(saved().limit)}
                </span>
                <Show when={!keys().some((key) => key.id === saved().id)}>
                  <span>{ctx.t("key")}: {ctx.t("unavailableMetric")} · {props.model.modelID}</span>
                </Show>
                <Show
                  when={!plan.latest?.ceiling}
                  fallback={
                    <Show when={available() < (plan.latest?.ceiling ?? 0)}>
                      <span>
                        {ctx.t("limited")} · {ctx.t("perCall")} ≤ {money(plan.latest!.ceiling!)}
                      </span>
                    </Show>
                  }
                >
                  <span>{ctx.t("needPrice")}</span>
                </Show>
                <span class="text-v2-text-text-muted">{ctx.t("backupReturn")}</span>
              </section>
            )}
          </Show>
          <Show when={plan.error}>
            <p>{ctx.t("refreshFailed")}</p>
          </Show>
        </div>
        <Show
          when={draft()}
          fallback={
            <Button
              class="self-start"
              size="small"
              variant="outline"
              disabled={plan.loading || !!plan.error}
              onClick={open}
            >
              {ctx.t("routing")}
            </Button>
          }
        >
          {(group) => (
            <form
              onSubmit={(event) => {
                event.preventDefault()

                if (valid()) void save(group())
              }}
            >
              <fieldset disabled={status() === "saving"} class="min-w-0 flex flex-col gap-2">
                <legend class="font-medium">{ctx.t("routing")}</legend>
                <p class="text-v2-text-text-muted">{chatOnly() ? ctx.t("chat") : ctx.t("routeScope")}</p>
                <Show when={chatOnly()}>
                  <p class="text-v2-text-text-muted">
                    {plan.latest?.chatOverride ? ctx.t("chat") : ctx.t("common.default")} · {props.model.modelID}
                  </p>
                </Show>
                <select
                  class="w-full rounded-sm border border-v2-border-border-base p-1"
                  aria-label={ctx.t("routing")}
                  value={group().mode}
                  onChange={(event) => {
                    const mode = modes.find((value) => value === event.currentTarget.value)

                    if (mode === "priority") {
                      const members = [...new Set([...group().members, ...options().map((item) => item.id)])].filter(
                        (id) => !plan.latest?.spending || !keys().some((item) => item.id === id),
                      )

                      edit({ ...group(), mode, members, allowMetered: false, backup: undefined })

                      return
                    }

                    if (mode)
                      edit({
                        ...group(),
                        mode,
                        backup: undefined,
                        allowMetered: false,
                        members: [...new Set([...group().members, active() ?? ""])].filter(
                          (id) => !!id && (!plan.latest?.spending || !keys().some((item) => item.id === id)),
                        ),
                      })
                  }}
                >
                  <For each={modes}>{(mode) => <option value={mode}>{reason(mode)}</option>}</For>
                </select>
                <Show when={group().mode === "reserve"}>
                  <label class="flex flex-wrap items-center justify-between gap-1">
                    {ctx.t("reserve")} %
                    <input
                      required
                      type="number"
                      min="0"
                      max="100"
                      class="w-16 border-b border-v2-border-border-base"
                      value={group().reserve}
                      onInput={(event) => edit({ ...group(), reserve: event.currentTarget.valueAsNumber })}
                    />
                  </label>
                </Show>
                <For each={ordered()}>
                  {(id, index) => {
                    const movable = () => group().mode === "priority" && group().members.includes(id)

                    return (
                      <div
                        class="flex min-w-0 flex-col gap-1 rounded-lg border border-v2-border-border-base p-2"
                        classList={{ "cursor-grab": movable() }}
                        draggable={movable() && status() !== "saving"}
                        onDragStart={(event) => {
                          if (!movable()) return
                          event.dataTransfer?.setData("text/plain", label(id))
                          grab(id)
                        }}
                        onDragEnd={() => grab(undefined)}
                        onDragOver={(event) => {
                          if (grabbed() && movable()) event.preventDefault()
                        }}
                        onDrop={(event) => {
                          event.preventDefault()
                          const source = grabbed()

                          if (source && movable()) move(source, index())
                          grab(undefined)
                        }}
                      >
                        <div class="flex flex-wrap items-center gap-1">
                          <Show when={movable()}>
                            <span aria-hidden="true">⠿ {index() + 1}</span>
                          </Show>
                          <label class="flex min-w-0 flex-1 items-center gap-2">
                            <input
                              type={group().mode === "manual" ? "radio" : "checkbox"}
                              name="member"
                              disabled={group().mode !== "manual" && group().mode !== "priority" && active() === id}
                              checked={
                                group().mode === "manual" ? group().members[0] === id : group().members.includes(id)
                              }
                              onChange={(event) => {
                                const rest = group().members.filter((item) => item !== id)

                                const members =
                                  group().mode === "manual"
                                    ? [...new Set([id, active() ?? id])]
                                    : event.currentTarget.checked
                                      ? [...rest, id]
                                      : rest

                                edit({ ...group(), members, allowMetered: !!group().backup })
                              }}
                            />
                            <span>
                              <bdi>{label(id)}</bdi>
                              <Show
                                when={
                                  props.snapshot.activity
                                    .find((item) => item.connection.id === id)
                                    ?.measurements.find((item) => item.plan)?.plan
                                }
                              >
                                {(plan) => ` · ${plan()}`}
                              </Show>
                              {" · "}
                              {ctx.t(options().find((item) => item.id === id)?.included ? "planRequests" : "key")}
                              <Show when={active() === id}> · {ctx.t("active")}</Show>
                            </span>
                          </label>
                          <Show when={movable()}>
                            <For each={[-1, 1]}>
                              {(offset) => (
                                <Button
                                  type="button"
                                  size="small"
                                  variant="ghost"
                                  aria-label={`${ctx.t(offset < 0 ? "up" : "down")} · ${label(id)}`}
                                  disabled={index() + offset < 0 || index() + offset >= group().members.length}
                                  onClick={() => move(id, index() + offset)}
                                >
                                  {offset < 0 ? "↑" : "↓"}
                                </Button>
                              )}
                            </For>
                          </Show>
                        </div>
                        <Readings
                          owner={id}
                          editing={false}
                          now={props.snapshot.observedAt}
                          values={
                            props.snapshot.activity
                              .find((item) => item.connection.id === id)
                              ?.measurements.filter(
                                (item) =>
                                  (!item.scope.modelID || item.scope.modelID === props.model.modelID) &&
                                  item.meter !== "searchRequests",
                              ) ?? []
                          }
                        />
                      </div>
                    )
                  }}
                </For>
                <Show when={plan.latest?.spending && group().mode === "priority"}>
                  <section
                    data-api-backup
                    class="flex flex-col gap-2 rounded-lg border border-v2-border-border-base p-3"
                  >
                    <label class="flex flex-col gap-1 font-medium">
                      {ctx.t("backup")}
                      <select
                        class="w-full rounded-sm border border-v2-border-border-base p-1"
                        value={!backup() ? "stop" : backup()?.ask ? "ask" : "auto"}
                        onChange={(event) => {
                          const value = event.currentTarget.value
                          edit({
                            ...group(),
                            allowMetered: value !== "stop",
                            backup:
                              value === "stop"
                                ? undefined
                                : {
                                    id: backup()?.id ?? keys()[0].id,
                                    limit: backup()?.limit ?? 0,
                                    period: backup()?.period ?? "month",
                                    ask: value === "ask",
                                  },
                          })
                        }}
                      >
                        <option value="stop">{ctx.t("backupStop")}</option>
                        <option value="ask">{ctx.t("backupAsk")}</option>
                        <option value="auto">{ctx.t("backupAuto")}</option>
                      </select>
                    </label>
                    <Show when={backup()}>
                      {(policy) => (
                        <>
                          <label class="flex items-center justify-between gap-2">
                            {ctx.t("key")}
                            <select
                              class="min-w-0 max-w-[65%]"
                              value={policy().id}
                              onChange={(e) => update({ id: e.currentTarget.value })}
                            >
                              <For each={keys()}>{(item) => <option value={item.id}>{label(item.id)}</option>}</For>
                            </select>
                          </label>
                          <div class="flex flex-col gap-2 border-t border-v2-border-border-base pt-2">
                            <strong>
                              {ctx.t("budget")} · {ctx.t("budgetAll")}
                            </strong>
                            <div class="flex flex-wrap items-center justify-between gap-2">
                              <label>
                                USD{" "}
                                <input
                                  class="w-24 rounded-sm border border-v2-border-border-base p-1"
                                  type="number"
                                  required
                                  min="0.01"
                                  step="0.01"
                                  max="1000000000"
                                  value={policy().limit || ""}
                                  onInput={(e) => update({ limit: e.currentTarget.valueAsNumber })}
                                />
                              </label>
                              <select
                                aria-label={ctx.t("period")}
                                value={policy().period}
                                onChange={(e) => {
                                  const period = e.currentTarget.value

                                  if (period === "day" || period === "week" || period === "month") update({ period })
                                }}
                              >
                                <option value="day">{ctx.t("daily")}</option>
                                <option value="week">{ctx.t("weekly")}</option>
                                <option value="month">{ctx.t("monthly")}</option>
                              </select>
                            </div>
                            <Show when={balance()}>
                              {(row) => (
                                <>
                                  <progress class="w-full" max={policy().limit || 1} value={row().used + row().held} />
                                  <div class="flex flex-wrap justify-between gap-1">
                                    <span>
                                      {ctx.t("estimate")}: {money(row().used)}
                                    </span>
                                    <span>
                                      {ctx.t("held")}: {money(row().held)}
                                    </span>
                                  </div>
                                  <div class="flex flex-wrap justify-between gap-1">
                                    <strong>
                                      {ctx.t("left")}: {money(available() || 0)}
                                    </strong>
                                    <span>
                                      {ctx.t("reset")}: {new Date(row().resetAt).toLocaleDateString()}
                                    </span>
                                  </div>
                                </>
                              )}
                            </Show>
                            <Show when={plan.latest?.ceiling} fallback={<span role="alert">{ctx.t("needPrice")}</span>}>
                              {(amount) => (
                                <span classList={{ "text-v2-state-fg-warning": available() < amount() }}>
                                  {ctx.t("perCall")} ≤ {money(amount())}
                                </span>
                              )}
                            </Show>
                          </div>
                          <p class="text-v2-text-text-muted">{ctx.t("backupReturn")}</p>
                        </>
                      )}
                    </Show>
                  </section>
                </Show>
                <Show when={metered()}>
                  <label class="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={group().allowMetered}
                      onChange={(event) => edit({ ...group(), allowMetered: event.currentTarget.checked })}
                    />
                    {ctx.t("metered")}
                  </label>
                </Show>
                <Show when={status() === "failed"}>
                  <p role="alert">{ctx.t("routeFailed")}</p>
                </Show>
                <div class="flex flex-wrap gap-1">
                  <Button size="small" type="submit" disabled={!valid()}>
                    {ctx.t("common.save")}
                  </Button>
                  <Show when={(chatOnly() ? plan.latest?.chatOverride : plan.latest?.group) || plan.latest?.rejected}>
                    <Button size="small" variant="ghost" type="button" onClick={() => void save(null)}>
                      {ctx.t("common.reset")}
                    </Button>
                  </Show>
                  <Button
                    size="small"
                    variant="ghost"
                    type="button"
                    onClick={() => {
                      edit(undefined)
                      setChatOnly(true)
                    }}
                  >
                    {ctx.t("common.cancel")}
                  </Button>
                </div>
              </fieldset>
            </form>
          )}
        </Show>
        <Show when={!draft()}>
          <label class="flex items-center gap-2 text-v2-text-text-muted">
            <input
              type="checkbox"
              checked={!chatOnly()}
              onChange={(event) => setChatOnly(!event.currentTarget.checked)}
            />
            {ctx.t("routeScope")}
          </label>
        </Show>
      </div>
    </Show>
  )
}
