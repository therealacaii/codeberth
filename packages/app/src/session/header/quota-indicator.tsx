import type { QuotaStrip } from "@opencode/plugin/gui/builtin"
import { For, Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"

export function QuotaIndicator(props: QuotaStrip) {
  const language = useLanguage()
  const title = () => language.t("usage.quotaAndUsage")

  return (
    <div
      ref={(element) => props.rootRef(element)}
      data-component="quota-indicator"
      class="qg-native qg-slot-strip"
      role="group"
      aria-label={title()}
      style={{
        display: props.hidden ? "none" : undefined,
        "max-width": props.maxWidth === undefined ? undefined : `${props.maxWidth}px`,
      }}
      onPointerEnter={props.onPointerEnter}
      onPointerLeave={props.onPointerLeave}
      onFocusIn={props.onFocusIn}
      onFocusOut={props.onFocusOut}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !props.description) return
        event.preventDefault()
        props.onEscape()
      }}
    >
      <For each={props.cards}>
        {(card) => (
          <button
            type="button"
            class="qg-slot-token"
            data-provider-id={card.providerId}
            data-ring-count={card.rings.length}
            aria-label={card.ariaLabel}
            aria-describedby={props.description}
            onFocus={() => props.setRing(card.cardId)}
            onPointerEnter={() => props.setRing(card.cardId)}
            onClick={props.onOpenPanel}
          >
            <span class="qg-slot-token__rings" aria-hidden="true">
              <Show when={card.rings.length}>
                <svg class="qg-slot-token__svg" viewBox="0 0 28 28">
                  <For each={card.rings}>
                    {(ring) => {
                      // Missing windows leave a gap; a weekly ring must not move to the hourly track.
                      const radius = 12 - 2.5 * ring.slot

                      return (
                        <g transform="rotate(-90 14 14)" data-ring-slot={ring.slot}>
                          <circle cx="14" cy="14" r={radius} class="qg-slot-token__track" />
                          <circle
                            cx="14"
                            cy="14"
                            r={radius}
                            pathLength="100"
                            class="qg-slot-token__ring"
                            data-ring-slot={ring.slot}
                            data-row-id={ring.rowId}
                            data-severity={ring.severity}
                            stroke-dasharray={`${ring.percent} ${100 - ring.percent}`}
                          />
                        </g>
                      )
                    }}
                  </For>
                </svg>
              </Show>
              {props.logo(card.providerId)}
            </span>
            <Show when={card.peak}>
              {(peak) => (
                <span class="qg-slot-token__peak" data-peak={peak()} aria-hidden="true" title={props.peakLabel(peak())} />
              )}
            </Show>
          </button>
        )}
      </For>
      <Show when={props.overflow}>
        <button
          type="button"
          class="qg-slot-overflow"
          aria-label={`${title()} · +${props.overflow}`}
          aria-describedby={props.description}
          onPointerEnter={() => props.setRing()}
          onFocus={() => props.setRing()}
          onClick={props.onOpenPanel}
        >
          +{props.overflow}
        </button>
      </Show>
    </div>
  )
}
