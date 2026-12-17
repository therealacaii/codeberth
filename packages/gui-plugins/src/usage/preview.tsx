import { usePlugin } from "@opencode/plugin/gui"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import type Usage from "./index"
import { Readings } from "./readings"
import { Tariffs } from "./tariffs"
import { ConnectionIcon } from "./connection-icon"
import { Icon } from "@opencode/ui/icon"

export default function Preview(props: { cards: UsageLimits.Activity[]; snapshot: UsageLimits.Snapshot }) {
  const ctx = usePlugin<typeof Usage>()
  const [tick, setTick] = createSignal(performance.now())
  const anchor = createMemo(() => ({ time: props.snapshot.observedAt, start: performance.now() }))
  const now = () => anchor().time + Math.max(0, tick() - anchor().start)
  const timer = setInterval(() => setTick(performance.now()), 1000)
  const visible = createMemo(() => new Map(props.cards.map((row) => [row.connection.id, row.connection.name])))
  const display = ctx.stores.display
  const [drag, grab] = createSignal<string>()
  const [target, mark] = createSignal<string>()

  const cards = createMemo(() => {
    const rank = new Map(display.value.order.map((id, index) => [id, index]))

    return [...props.cards].sort(
      (a, b) => (rank.get(a.connection.id) ?? Infinity) - (rank.get(b.connection.id) ?? Infinity),
    )
  })

  const first = createMemo(
    () =>
      new Map(
        cards()
          .map((row) => [row.connection.providerID, row] as const)
          .reverse(),
      ),
  )

  function move(id: string | undefined, to: number, handle?: HTMLElement) {
    grab(undefined)
    mark(undefined)
    const ids = cards().map((row) => row.connection.id)
    const from = ids.findIndex((key) => key === id)

    if (from < 0 || from === to || to < 0 || to >= ids.length) return
    ids.splice(to, 0, ...ids.splice(from, 1))
    // Keep focus inside the hover card while Solid moves the focused row.
    handle?.closest<HTMLElement>("[data-quota-preview]")?.focus({ preventScroll: true })
    display.update((draft) => {
      draft.order = [...draft.order.filter((key) => !ids.includes(key)), ...ids]
    })
    handle?.focus()
  }

  onCleanup(() => clearInterval(timer))

  return (
    <div
      data-scrollable
      data-quota-preview
      tabIndex={-1}
      class="flex max-h-[min(58vh,30rem)] flex-col gap-2 overflow-y-auto [overflow-wrap:anywhere]"
    >
      <For each={props.snapshot.pools.filter((pool) => pool.connections.some((id) => visible().has(id)))}>
        {(pool) => (
          <section class="pb-2">
            <div class="font-medium">
              {ctx.t("shared")}:{" "}
              {pool.connections
                .map((id) => visible().get(id))
                .filter(Boolean)
                .join(", ")}
            </div>
            <Readings compact owner={pool.id} editing={false} values={pool.measurements} now={now()} />
          </section>
        )}
      </For>
      <For each={cards()}>
        {(row, index) => (
          <section
            class="shrink-0 rounded-lg border border-v2-border-border-base bg-v2-background-bg-layer-02 p-3"
            classList={{
              "opacity-50": drag() === row.connection.id,
              "ring-1 ring-inset": target() === row.connection.id && drag() !== row.connection.id,
            }}
            onDragOver={(event) => {
              if (!drag()) return
              event.preventDefault()
              mark(row.connection.id)
            }}
            onDrop={(event) => {
              if (!drag()) return
              event.preventDefault()
              move(drag(), index())
            }}
          >
            <div
              class="flex items-center gap-2 border-b border-v2-border-border-base pb-2 text-13-medium"
              classList={{ "cursor-grab select-none": cards().length > 1 }}
              draggable={cards().length > 1}
              onDragStart={(event) => {
                event.dataTransfer?.setData("text/plain", row.connection.name)
                grab(row.connection.id)
              }}
              onDragEnd={() => {
                grab(undefined)
                mark(undefined)
              }}
            >
              <Show when={cards().length > 1}>
                <span
                  tabIndex={0}
                  role="group"
                  aria-label={`${row.connection.name} · ${ctx.t("up")} ↑ · ${ctx.t("down")} ↓`}
                  title={`${ctx.t("up")} ↑ · ${ctx.t("down")} ↓`}
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return
                    event.preventDefault()
                    event.stopPropagation()
                    move(row.connection.id, index() + (event.key === "ArrowUp" ? -1 : 1), event.currentTarget)
                  }}
                >
                  <Icon name="sort" size="small" />
                </span>
              </Show>
              <ConnectionIcon connection={row.connection} size={16} />
              <bdi class="min-w-0 flex-1">
                {row.connection.name}
                <Show when={row.connection.ordinal}>{(number) => ` #${number()}`}</Show>
                <Show when={row.measurements.find((value) => value.plan)?.plan}>
                  {(plan) => <span class="text-v2-text-text-muted"> · {plan()}</span>}
                </Show>
              </bdi>
              <span class="text-12-regular text-v2-text-text-muted">
                {row.connection.needsAuth ? ctx.t("auth") : ctx.t(row.connection.active ? "active" : "inactive")}
              </span>
            </div>
            <Readings compact owner={row.connection.id} editing={false} values={row.measurements} now={now()} />
            <Show
              when={
                first().get(row.connection.providerID) === row &&
                props.snapshot.tariffs?.some((rate) => rate.providerID === row.connection.providerID)
              }
            >
              <details class="mt-2">
                <summary class="cursor-pointer text-v2-text-text-muted">{ctx.t("models")}</summary>
                <Tariffs snapshot={props.snapshot} provider={row.connection.providerID} now={now()} />
              </details>
            </Show>
            <Show
              when={
                props.snapshot.privacy?.analytics !== false &&
                !row.measurements.some((item) => item.remaining !== undefined)
              }
            >
              <div class="mt-2 flex justify-between text-v2-text-text-muted" title={ctx.t("minute")}>
                <span>
                  {ctx.t("requests")} · {ctx.t("local")}
                </span>
                <bdi>
                  {row.requests.length} / {(60).toLocaleString(ctx.locale.locale(), { style: "unit", unit: "second" })}
                </bdi>
              </div>
            </Show>
          </section>
        )}
      </For>
    </div>
  )
}
