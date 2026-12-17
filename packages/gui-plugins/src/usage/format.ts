import type { UsageLimits } from "@opencode/schema/usage-limits"

type Reading = UsageLimits.Measurement

// Keep separate products, pools and model-specific limits. A low balance is not a quota window.
export function tightest(items: readonly Reading[]) {
  const best = new Map<string, Reading>()
  const hidden = new Set<Reading>()

  for (const item of items) {
    if (
      item.resource !== "quota" ||
      item.unit !== "percent" ||
      item.remaining === undefined ||
      item.state !== "known" ||
      item.conflict ||
      item.error ||
      item.blocked ||
      item.custom ||
      item.window.type === "instant" ||
      item.window.type === "lifetime"
    )
      continue

    const meter =
      item.meter === "weekly" || item.meter === "monthly" || item.meter === "session" ? undefined : item.meter

    const key = JSON.stringify([
      item.scope.type,
      item.scope.id,
      item.scope.modelID,
      item.scope.family,
      item.source,
      item.plan,
      item.tier,
      meter,
    ])

    const previous = best.get(key)

    if (previous && item.remaining >= (previous.remaining ?? Infinity)) {
      hidden.add(item)
      continue
    }

    if (previous) hidden.add(previous)
    best.set(key, item)
  }

  return items.filter((item) => !hidden.has(item))
}

/** Project only to a confirmed full reset, from the measurement time rather than the render time. */
export function runway(item: Reading, now: number) {
  const at = item.successfulAt ?? item.observedAt
  const window = item.window
  const left = item.remaining

  if (
    item.state !== "known" ||
    item.conflict ||
    item.error ||
    item.blocked ||
    item.resource !== "quota" ||
    item.unit !== "percent" ||
    left === undefined ||
    left <= 0 ||
    left > 100 ||
    window.type !== "fixed" ||
    item.resetsAt !== window.end ||
    window.start >= at ||
    at > now ||
    now >= window.end ||
    (item.freshUntil !== undefined && item.freshUntil <= now)
  )
    return

  if (left === 100) return "enough"

  const until = at + ((at - window.start) * left) / (100 - left)

  if (until >= window.end) return "enough"

  if (until > now) return Math.ceil(until)
}

export function countdown(ms: number, locale: string, options: { decimals: number; spaced: boolean }) {
  if (ms <= 0) return ""

  const digits = options.decimals

  const format = (amount: number, unit: string, places = 0) =>
    amount.toLocaleString(locale, {
      style: "unit",
      unit,
      unitDisplay: digits < 0 && !options.spaced ? "narrow" : "short",
      minimumFractionDigits: places,
      maximumFractionDigits: places,
    })

  if (ms < 60_000) return format(Math.ceil(ms / 1000), "second")

  const minutes = Math.ceil(ms / 60_000)

  if (digits >= 0) {
    if (ms >= 86_400_000) return format(ms / 86_400_000, "day", digits)

    if (ms / 3_600_000 >= 0.5 * 10 ** -digits) return format(ms / 3_600_000, "hour", digits)

    return format(minutes, "minute")
  }

  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const rest = minutes % 60

  return [days && format(days, "day"), hours && format(hours, "hour"), rest && format(rest, "minute")]
    .filter(Boolean)
    .join(options.spaced ? " " : "")
}
