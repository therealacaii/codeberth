/* Adapted from Quota GUI, src/ui/chart-geometry.ts and components/usage-chart.tsx.
MIT License
Copyright (c) 2026

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE. */
import { usePlugin } from "@opencode/plugin/gui"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import type Usage from "./index"

const series = [
  ["chartRead", "#51a2ff"],
  ["chartInput", "#a684ff"],
  ["chartReasoning", "#00d5be"],
  ["chartOutput", "#9ae600"],
  ["chartWrite", "#00d3f2"],
  ["allTokens", "var(--v2-icon-icon-muted)"],
] as const

// Usage includes cache in input and reasoning in output. Never stack them twice.
function split(row: UsageLimits.Aggregate) {
  const rest = [null, null, null, null, null, row.total]

  if (row.input === null || row.output === null || row.input + row.output !== row.total) return rest
  const input = row.input - (row.read ?? 0) - (row.write ?? 0)
  const output = row.output - (row.reasoning ?? 0)

  if (input < 0 || output < 0) return rest

  return [row.read, input, row.reasoning, output, row.write, null]
}

function compact(value: number) {
  if (value < 1000) return String(value)
  const unit = Math.min(4, Math.floor(Math.log10(value) / 3))
  const scaled = value / 1000 ** unit

  return scaled.toFixed(scaled >= 100 ? 0 : 1) + ["", "k", "M", "B", "T"][unit]
}

// Equal-width slots reduce the original monotone cubic to harmonic-mean tangents.
// End each run at missing input, including a one-point run between gaps.
function curve(values: (number | null)[], slot: number) {
  const slopes = values.map((y, i) => {
    const next = values[i + 1]

    return y == null || next == null ? null : next - y
  })

  const tangents = values.map((_, i) => {
    const a = slopes[i - 1]
    const b = slopes[i]

    if (a == null || b == null) return a ?? b ?? 0

    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })

  return values
    .map((y, i) => {
      if (y === null) return ""
      const x = (i + 0.5) * slot
      const prev = values[i - 1]

      if (prev == null) return `M${x},${y}${slopes[i] == null ? "h0" : ""}`

      return `C${x - (2 * slot) / 3},${prev + tangents[i - 1] / 3} ${x - slot / 3},${y - tangents[i] / 3} ${x},${y}`
    })
    .join(" ")
}

export function TokenChart(props: {
  data: UsageLimits.Analysis
  hourly: boolean
  locale: string
  zone: string
  bounds: readonly number[]
  drill: (index: number) => void
  project?: UsageLimits.Analysis
  projectName?: string
  groups?: readonly { key: string | null; name: string; total: UsageLimits.Aggregate; values: readonly number[] }[]
  onSelect?: (key: string) => void
}) {
  const ctx = usePlugin<typeof Usage>()
  const [width, resize] = createSignal(320)
  const [hover, inspect] = createSignal<number>()
  const [focus, select] = createSignal<number>()
  const [pin, lock] = createSignal<number>()
  const [over, highlight] = createSignal<number>()
  const [key, emphasize] = createSignal<number>()
  const active = () => hover() ?? focus()
  const accent = () => over() ?? key() ?? pin()

  const cost = (row: UsageLimits.Aggregate) =>
    row.estimate == null && row.equivalent == null ? null : (row.estimate ?? 0) + (row.equivalent ?? 0)

  const money = (row: UsageLimits.Aggregate) => {
    const value = cost(row)

    if (value === null) return ctx.t("unknown")

    return "≈ $" + value.toFixed(value > 0 && value < 0.01 ? 6 : 2)
  }

  const label = (i: number) => props.groups?.[i]?.name ?? ctx.t(series[i][0])

  const color = (i: number) =>
    props.groups?.[i]?.key === null ? "var(--v2-text-text-muted)" : props.groups && i === 4 ? "#00bc7d" : series[i][1]

  const exact = (n: number | null) => n?.toLocaleString(props.locale) ?? "—"
  const share = (row: UsageLimits.Aggregate) => (row.cacheShare == null ? "—" : `${(row.cacheShare * 100).toFixed(2)}%`)

  const rows = createMemo(() =>
    props.data.rows.map((row, i) => props.groups?.map((group) => group.values[i]) ?? split(row)),
  )

  const totals = createMemo(() => series.map((_, i) => rows().reduce((sum, row) => sum + (row[i] ?? 0), 0)))
  const visible = createMemo(() => series.flatMap((_, i) => (totals()[i] > 0 ? [i] : [])))
  const plot = () => Math.max(1, width() - 94)
  const slot = () => plot() / Math.max(1, rows().length)
  const height = 210

  const scale = createMemo(() => {
    const peak = Math.max(0, ...props.data.rows.map((row) => row.total ?? 0))
    const count = Math.max(1, ...rows().map((row) => row.filter(Boolean).length))
    const target = peak * (1 + (count + 7) / height)
    const unit = 10 ** Math.floor(Math.log10(Math.max(1, target / 8)))
    const step = [1, 2, 5, 10].map((n) => unit * n).find((n) => n >= target / 8) ?? unit * 10
    const ticks = Math.ceil(target / step)

    return { top: ticks * step || 1, ticks: Array.from({ length: ticks + 1 }, (_, i) => i * step) }
  })

  const prices = createMemo(() => props.data.rows.map(cost))

  const axis = createMemo(() => {
    if (!props.groups) return [0, 25, 50, 75, 100]
    const peak = Math.max(0, ...prices().map((n) => n ?? 0))

    if (!peak) return []
    const unit = 10 ** Math.floor(Math.log10(peak / 8))
    const step = unit * ([1, 2, 5, 10].find((n) => 8 * n * unit >= peak) ?? 10)

    return Array.from({ length: Math.ceil(peak / step) + 1 }, (_, i) => i * step)
  })

  const ceiling = () => axis().at(-1) ?? 1

  const ratios = createMemo(() =>
    props.data.rows.map((row, i) => {
      if (!props.groups) return row.cacheShare
      const value = prices()[i]

      return value == null ? null : value / (ceiling() || 1)
    }),
  )

  const line = createMemo(() =>
    curve(
      ratios().map((n) => (n == null ? null : height * (1 - n))),
      slot(),
    ),
  )

  const ticks = createMemo(
    () =>
      new Intl.DateTimeFormat(props.locale, {
        timeZone: props.zone,
        ...(props.hourly
          ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
          : { day: "numeric", month: "short" }),
      }),
  )

  const dates = createMemo(
    () =>
      new Intl.DateTimeFormat(props.locale, {
        timeZone: props.zone,
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
  )

  const range = (i: number) => dates().formatRange(props.bounds[i], props.bounds[i + 1])
  const current = () => props.data.rows[active() ?? -1]
  const slice = createMemo(() => props.project?.rows.map(split))

  function observe(el: HTMLDivElement) {
    const observer = new ResizeObserver(([entry]) => resize(entry.contentRect.width))
    observer.observe(el)

    const clear = (event: MouseEvent) => {
      if (event.target instanceof Node && !el.querySelector("ul")?.contains(event.target)) lock(undefined)
    }

    document.addEventListener("click", clear)
    onCleanup(() => {
      observer.disconnect()
      document.removeEventListener("click", clear)
    })
  }

  return (
    <section data-token-chart data-ranked={!!props.groups}>
      <Show when={!props.groups}>
        <h3>{ctx.t(props.hourly ? "chartHour" : "chartDay")}</h3>
      </Show>
      <div class="qg-frame">
        <div class="qg-summary">
          <div>
            <small>{ctx.t(props.groups ? "chartProcessed" : "allTokens")}</small>
            <strong>{exact(props.data.total.total)}</strong>
            <Show when={!props.groups && props.data.total.cacheShare != null}>
              <small class="block">
                {ctx.t("chartShare")}: <bdi>{share(props.data.total)}</bdi>
              </small>
            </Show>
          </div>
          <div>
            <small>
              {ctx.t("chartPrice")}{" "}
              <span title={ctx.t("chartNote")} aria-label={ctx.t("chartNote")}>
                ⓘ
              </span>
            </small>
            <bdi>{money(props.data.total)}</bdi>
            <Show when={props.data.total.unpriced}>
              <small>
                {ctx.t("unpriced")}: {exact(props.data.total.unpriced)}
              </small>
            </Show>
          </div>
        </div>
        <div class="qg-plot" ref={observe}>
          <div class="qg-axes">
            <small>{ctx.t("chartTokens")}</small>
            <small>{ctx.t(props.groups ? "chartCost" : "chartRate")}</small>
          </div>
          <div class="relative" dir="ltr">
            <svg width="100%" height={height + 26} aria-hidden="true" overflow="visible">
              <g transform="translate(48 0)">
                <For each={scale().ticks}>
                  {(n) => (
                    <g transform={`translate(0 ${height * (1 - n / scale().top)})`}>
                      <line x2={plot()} stroke="currentColor" opacity=".14" />
                      <text x="-8" y="3" text-anchor="end">
                        {compact(n)}
                      </text>
                    </g>
                  )}
                </For>
                <For each={axis()}>
                  {(n) => (
                    <text x={plot() + 5} y={height * (1 - n / ceiling()) + 3} fill="#ffb900">
                      {props.groups ? Number(n.toPrecision(3)).toString() : `${n}%`}
                    </text>
                  )}
                </For>
                <For each={rows()}>
                  {(row, index) => (
                    <g transform={`translate(${slot() * index()} 0)`}>
                      <For each={visible()}>
                        {(i) => {
                          const pixels = (value: number) => (value / scale().top) * height

                          const bottom = () =>
                            height - row.slice(0, i).reduce<number>((sum, n) => (n ? sum + pixels(n) + 1 : sum), 0)

                          const bar = () => pixels(row[i] ?? 0)
                          const part = () => Math.min(bar(), pixels(slice()?.[index()]?.[i] ?? 0))

                          return (
                            <Show when={bar() > 0}>
                              <g fill={color(i)} opacity={accent() == null || accent() === i ? 1 : 0.42}>
                                <rect
                                  x={slot() * 0.14}
                                  width={slot() * 0.72}
                                  y={bottom() - bar()}
                                  height={bar()}
                                  rx="1"
                                  opacity={slice() ? 0.25 : 1}
                                />
                                <Show when={part()}>
                                  <rect
                                    x={slot() * 0.14}
                                    width={slot() * 0.72}
                                    y={bottom() - part()}
                                    height={part()}
                                    rx="1"
                                  />
                                </Show>
                              </g>
                            </Show>
                          )
                        }}
                      </For>
                      <Show when={index() % Math.ceil(44 / slot()) === 0}>
                        <text x={slot() / 2} y={height + 16} text-anchor="middle">
                          {ticks().format(props.bounds[index()])}
                        </text>
                      </Show>
                    </g>
                  )}
                </For>
                <path d={line()} stroke="#ffb900" stroke-width="1.25" fill="none" stroke-linecap="round" />
                <Show when={ratios()[active() ?? -1] != null}>
                  <circle
                    cx={slot() * ((active() ?? 0) + 0.5)}
                    cy={height * (1 - (ratios()[active() ?? -1] ?? 0))}
                    r="3"
                    fill="#ffb900"
                  />
                </Show>
              </g>
            </svg>
            <div
              class="absolute top-0 left-[48px] right-[46px] flex"
              style={{ height: `${height}px` }}
              onPointerLeave={() => inspect(undefined)}
            >
              <For each={props.data.rows}>
                {(row, i) => (
                  <button
                    type="button"
                    class="min-w-0 flex-1 hover:bg-v2-overlay-simple-overlay-hover"
                    aria-label={`${range(i())}: ${exact(row.total)} · ${props.groups ? money(row) : `${ctx.t("chartShare")} ${share(row)}`}`}
                    onPointerEnter={() => inspect(i())}
                    onFocus={() => select(i())}
                    onBlur={() => select(undefined)}
                    onClick={() => props.drill(i())}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        inspect(undefined)
                        select(undefined)

                        return
                      }

                      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
                      event.preventDefault()
                      inspect(undefined)

                      const next =
                        event.key === "ArrowLeft"
                          ? event.currentTarget.previousElementSibling
                          : event.currentTarget.nextElementSibling

                      if (next instanceof HTMLElement) next.focus()
                    }}
                  />
                )}
              </For>
            </div>
            <Show when={current()}>
              {(row) => (
                <output
                  class="qg-chart-tip"
                  dir="auto"
                  style={{ [(active() ?? 0) < rows().length / 2 ? "right" : "left"]: "0" }}
                >
                  <strong>{range(active() ?? 0)}</strong>
                  <div>
                    {ctx.t("allTokens")}
                    <bdi>{exact(row().total)}</bdi>
                  </div>
                  <For each={visible()}>
                    {(i) => (
                      <div>
                        <span>
                          <i style={{ background: color(i) }} />
                          {label(i)}
                        </span>
                        <bdi>{exact(rows()[active() ?? 0][i])}</bdi>
                      </div>
                    )}
                  </For>
                  <Show when={props.project?.rows[active() ?? -1]}>
                    {(project) => (
                      <div>
                        {props.projectName}
                        <bdi>
                          {exact(project().total)} · {money(project())}
                        </bdi>
                      </div>
                    )}
                  </Show>
                  <div>
                    <span>
                      <i style={{ background: "#ffb900", height: "2px" }} />
                      {ctx.t(props.groups ? "chartPrice" : "chartShare")}
                    </span>
                    <bdi>{props.groups ? money(row()) : share(row())}</bdi>
                  </div>
                </output>
              )}
            </Show>
          </div>
          <ul>
            <For each={visible()}>
              {(i) => (
                <li>
                  <button
                    type="button"
                    aria-pressed={pin() === i}
                    title={exact(totals()[i])}
                    onPointerEnter={() => highlight(i)}
                    onPointerLeave={() => highlight(undefined)}
                    onFocus={() => emphasize(i)}
                    onBlur={() => emphasize(undefined)}
                    onClick={() => {
                      lock(pin() === i ? undefined : i)
                      highlight(undefined)
                      emphasize(undefined)
                    }}
                  >
                    <i style={{ background: color(i) }} />
                    {label(i)} <bdi>{compact(totals()[i])}</bdi>
                  </button>
                </li>
              )}
            </For>
          </ul>
        </div>
      </div>
      <Show when={props.groups?.length}>
        <section data-chart-projects>
          <h3>{ctx.t("chartBreakdown")}</h3>
          <For each={props.groups}>
            {(item, index) => (
              <button
                type="button"
                disabled={!item.key}
                onPointerEnter={() => highlight(index())}
                onPointerLeave={() => highlight(undefined)}
                onFocus={() => emphasize(index())}
                onBlur={() => emphasize(undefined)}
                onClick={() => {
                  if (item.key) props.onSelect?.(item.key)
                }}
              >
                <span>
                  <i style={{ background: color(index()) }} />
                  <bdi>{item.name}</bdi>
                </span>
                <span>
                  <bdi>{exact(totals()[index()])}</bdi> · <bdi>{money(item.total)}</bdi>
                </span>
              </button>
            )}
          </For>
        </section>
      </Show>
    </section>
  )
}
