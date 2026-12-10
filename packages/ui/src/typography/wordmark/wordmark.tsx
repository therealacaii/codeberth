import { createUniqueId, For, Show, type ComponentProps } from "solid-js"

// The original wordmark uses a four-column glyph, a one-column gap, and a five-row x-height.
const eGlyph = "M4 4H1V5H4V6H0V1H4ZM1 3H3V2H1Z"

export const codeberthGlyphs = [
  "M4 2H1V5H4V6H0V1H4Z", // c
  "M4 6H0V1H4ZM3 2H1V5H3Z", // o
  "M4 6H0V1H3V0H4ZM3 2H1V5H3Z", // d
  eGlyph,
  "M0 0H1V1H4V6H0ZM1 2V5H3V2Z", // b
  eGlyph,
  "M0 6V1H4V3H3V2H1V6Z", // r
  "M1 0H2V1H4V2H2V5H4V6H1V2H0V1H1Z", // t
  "M0 0H1V1H4V6H3V2H1V6H0Z", // h
]

export function Wordmark(
  props: Pick<ComponentProps<"svg">, "class"> & {
    fade?: boolean
    muted?: boolean
    outline?: boolean
    variant?: "codeberth"
  },
) {
  const mask = createUniqueId()
  const maskGradient = createUniqueId()
  const width = () => (props.variant === "codeberth" ? codeberthGlyphs.length * 5 - 1 : 720)
  const height = () => (props.variant === "codeberth" ? 7 : 129)

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${width()} ${height()}`}
      fill="none"
      classList={{
        [props.class ?? ""]: !!props.class,
        "overflow-visible [&_path]:[vector-effect:non-scaling-stroke]": props.outline,
      }}
    >
      <g opacity={props.muted === false ? 1 : 0.6} class="[[data-color-scheme=dark]_&]:opacity-100">
        <g mask={props.fade === false ? undefined : `url(#${mask})`}>
          <g
            opacity={props.muted === false ? 1 : 0.16 * 0.7}
            fill={props.outline ? "none" : "currentColor"}
            stroke={props.outline ? "currentColor" : undefined}
            stroke-width={props.outline ? 1 : undefined}
          >
            <Show when={props.variant === "codeberth"}>
              <For each={codeberthGlyphs}>
                {(glyph, index) => (
                  <path
                    d={glyph}
                    fill-rule="evenodd"
                    transform={`translate(${index() * 5} 0)`}
                    pathLength={props.outline ? 1 : undefined}
                  />
                )}
              </For>
            </Show>
            <Show when={props.variant !== "codeberth"}>
              <path
                pathLength={props.outline ? 1 : undefined}
                d="M55.3846 36.4286H18.4615V91.7143H55.3846V36.4286ZM73.8462 110.143H0V18H73.8462V110.143Z"
              />
              <path
                pathLength={props.outline ? 1 : undefined}
                d="M110.462 91.7143H147.385V36.4286H110.462V91.7143ZM165.846 110.143H110.462V128.571H92V18H165.846V110.143Z"
              />
              <path
                pathLength={props.outline ? 1 : undefined}
                d="M258.846 73.2857H203.462V91.7143H258.846V110.143H185V18H258.846V73.2857ZM203.462 54.8571H240.385V36.4286H203.462V54.8571Z"
              />
              <path
                pathLength={props.outline ? 1 : undefined}
                d="M332.385 36.4286H295.462V110.143H277V18H332.385V36.4286ZM350.846 110.143H332.385V36.4286H350.846V110.143Z"
              />
              <path
                pathLength={props.outline ? 1 : undefined}
                d="M442.846 36.4286H387.462V91.7143H442.846V110.143H369V18H442.846V36.4286Z"
              />
              <path
                pathLength={props.outline ? 1 : undefined}
                d="M517.385 36.4286H480.462V91.7143H517.385V36.4286ZM535.846 110.143H462V18H535.846V110.143Z"
              />
              <path
                pathLength={props.outline ? 1 : undefined}
                d="M609.385 36.8571H572.462V92.1429H609.385V36.8571ZM627.846 110.571H554V18.4286H609.385V0H627.846V110.571Z"
              />
              <path
                pathLength={props.outline ? 1 : undefined}
                d="M664.462 36.4286V54.8571H701.385V36.4286H664.462ZM719.846 73.2857H664.462V91.7143H719.846V110.143H646V18H719.846V73.2857Z"
              />
            </Show>
          </g>
        </g>
      </g>
      <defs>
        <mask id={mask} style="mask-type:alpha" maskUnits="userSpaceOnUse" x="0" y="0" width={width()} height={height()}>
          <rect width={width()} height={height()} fill={`url(#${maskGradient})`} />
        </mask>
        <linearGradient
          id={maskGradient}
          x1={width() / 2}
          y1={height() * (68 / 129)}
          x2={width() / 2}
          y2={height()}
          gradientUnits="userSpaceOnUse"
        >
          <stop stop-color="white" stop-opacity="0.7" />
          <stop offset="1" stop-color="white" stop-opacity="0" />
        </linearGradient>
      </defs>
    </svg>
  )
}
