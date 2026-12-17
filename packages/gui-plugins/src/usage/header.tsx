import { usePlugin } from "@opencode/plugin/gui"
import type { BuiltinSlotMap } from "@opencode/plugin/gui/builtin"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { HoverCard } from "@opencode/ui/hover-card"
import { createMemo, createSignal, createUniqueId, For, lazy, Show, Suspense } from "solid-js"
import type Usage from "./index"
import { quotaColor, remainingShare, rowID } from "./row"
import { rateLabel } from "./tariffs"

export function Header(props: {
  input: BuiltinSlotMap["session.header"]
  current?: { id: string; title: string; name: string }
  snapshot: UsageLimits.Snapshot
  run: () => void
}) {
  const ctx = usePlugin<typeof Usage>()
  const Preview = lazy(() => import("./preview"))
  const [open, show] = createSignal(false)
  const id = createUniqueId()
  const close = () => show(false)
  const display = ctx.stores.display
  const rows = ctx.stores.rows

  const compact = () => !!props.input.sharedHeader || props.input.compact

  const cards = createMemo(() => {
    const snapshot = props.snapshot
    const priority = [props.current?.id, ...ctx.stores.pins.value.ids]
    const order = compact() ? [...priority, ...display.value.order] : [...display.value.order, ...priority]

    const rank = (key: string) => {
      const index = order.indexOf(key)

      return index < 0 ? Infinity : index
    }

    const visible = snapshot.activity.filter((row) => !display.value.hidden.includes(row.connection.id))
    const counts = new Map(visible.map((row) => [row, limits(row).length]))

    return visible.sort(
      (a, b) => rank(a.connection.id) - rank(b.connection.id) || (counts.get(b) ?? 0) - (counts.get(a) ?? 0),
    )
  })

  const rings = createMemo(() => {
    const seen = new Set<string>()

    return cards().flatMap((row) =>
      limits(row).filter((ring) => {
        if (seen.has(ring.key)) return false
        seen.add(ring.key)

        return true
      }),
    )
  })

  const warning = (row: UsageLimits.Activity) => {
    const provider = row.connection.providerID

    if (!provider || display.value.mutedRates?.includes(provider)) return

    const rates = props.snapshot.tariffs?.filter((item) => item.providerID === provider)

    const rate =
      rates?.find((item) => item.peak) ??
      rates?.find((item) => rateLabel(item, props.snapshot.observedAt) === "peakSoon")

    if (rate) return `${ctx.t(rateLabel(rate, props.snapshot.observedAt))}: ${rate.modelID}`
  }

  const title = () =>
    [ctx.t("title"), ...rings().map((ring) => ring.label), ...new Set(cards().map(warning))].filter(Boolean).join(" · ")

  function limits(row: UsageLimits.Activity) {
    const result = []
    const name = row.connection.name + (row.connection.ordinal ? ` #${row.connection.ordinal}` : "")

    for (const owner of [row, ...props.snapshot.pools.filter((p) => p.connections.includes(row.connection.id))]) {
      for (const item of owner.measurements) {
        const left = remainingShare(item)

        if (left === undefined || item.source === "local" || item.resource === "access") continue
        const share = display.value.used ? 1 - left : left
        const key = rowID("id" in owner ? owner.id : row.connection.id, item)

        if (share <= 0 || rows.value.hidden.includes(key)) continue
        result.push({ key, left, share, label: `${name} · ${Math.round(share * 100)}%` })
      }
    }

    return result
  }

  function navigate() {
    close()
    props.run()
  }

  return (
    <Show when={rings().length > 0}>
      <div data-slot="usage-rings" class="flex min-w-0">
        <HoverCard
          placement="bottom-end"
          open={open()}
          onOpenChange={show}
          openDelay={250}
          trigger={
            <button
              type="button"
              data-usage-header
              class="flex min-w-0 items-center gap-1 overflow-x-auto rounded-[8px] border border-v2-border-border-muted bg-v2-background-bg-base px-1.5 hover:bg-v2-overlay-simple-overlay-hover [scrollbar-width:none]"
              classList={{
                "h-[34px] max-w-[35vw]": !!props.input.sharedHeader,
                "h-7 max-w-[min(22vw,168px)]": !props.input.sharedHeader,
              }}
              aria-label={title()}
              aria-expanded={open()}
              aria-controls={open() ? id : undefined}
              onClick={navigate}
              onFocus={(event) => {
                if (event.currentTarget.matches(":focus-visible")) show(true)
              }}
              onBlur={(event) => {
                if (
                  !(event.relatedTarget instanceof Node && document.getElementById(id)?.contains(event.relatedTarget))
                )
                  close()
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && open()) {
                  event.stopPropagation()
                  close()
                }

                if (event.key !== "ArrowDown" || !open()) return

                event.preventDefault()
                document.getElementById(id)?.focus({ preventScroll: true })
              }}
            >
              <For each={rings()}>
                {(ring) => (
                  <span class="flex size-5 shrink-0" aria-hidden="true" title={ring.label}>
                    <svg viewBox="0 0 20 20" fill="none" stroke-width="2.5">
                      <circle cx="10" cy="10" r="8" stroke="currentColor" opacity=".18" />
                      <circle
                        cx="10"
                        cy="10"
                        r="8"
                        transform="rotate(-90 10 10)"
                        pathLength="100"
                        stroke-dasharray={`${100 * ring.share} 100`}
                        stroke={quotaColor(ring.left)}
                      />
                    </svg>
                  </span>
                )}
              </For>
            </button>
          }
        >
          <Show when={open()}>
            <div
              id={id}
              role="region"
              aria-label={ctx.t("title")}
              data-floating-overlay
              class="w-[min(360px,92vw)] max-w-full p-2 text-12-regular"
              tabIndex={-1}
              onFocusOut={(event) => {
                if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) close()
              }}
            >
              <Suspense fallback={ctx.t("loading")}>
                <Preview cards={cards()} snapshot={props.snapshot} />
              </Suspense>
              {props.input.subscriptionAction?.(close, navigate)}
            </div>
          </Show>
        </HoverCard>
      </div>
    </Show>
  )
}
