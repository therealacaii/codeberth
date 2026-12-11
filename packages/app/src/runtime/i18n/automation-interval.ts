const units = new Map([
  ["nano", "nanosecond"],
  ["micro", "microsecond"],
  ["milli", "millisecond"],
  ["second", "second"],
  ["minute", "minute"],
  ["hour", "hour"],
  ["day", "day"],
  ["week", "week"],
])

export function automationInterval(value: string, locale: string) {
  // Keep the existing English label ("Every hour") for stored values like "1 hour".
  if (locale.toLowerCase().split("-")[0] === "en") return value.replace(/^1 /, "")

  const [amount, name] = value.trim().split(/\s+/)
  const unit = units.get(name?.replace(/s$/, "") ?? "")
  const count = Number(amount)

  if (!unit || !Number.isFinite(count)) return value

  return new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "long" }).format(count)
}
