export const periods = [
  "today",
  "yesterday",
  "week",
  "month30",
  "last24",
  "rollingWeek",
  "rollingMonth",
  "thisMonth",
  "previousMonth",
  "lifetime",
  "customPeriod",
] as const

export type Period = (typeof periods)[number]

export function range(now: number, period: Period, local: boolean, from: string, to: string, retention = 365) {
  const date = new Date(now)
  const year = local ? date.getFullYear() : date.getUTCFullYear()
  const month = local ? date.getMonth() : date.getUTCMonth()
  const today = local ? date.getDate() : date.getUTCDate()
  const midnight = (y: number, m: number, d: number) => (local ? new Date(y, m, d).getTime() : Date.UTC(y, m, d))
  const day = (offset: number) => midnight(year, month, today + offset)

  const input = (value: string, offset: number) => {
    const [y, m, d] = value.split("-").map(Number)

    return midnight(y, m - 1, d + offset)
  }

  const [start, end] = {
    today: [day(0), day(1)],
    yesterday: [day(-1), day(0)],
    week: [day(-6), day(1)],
    month30: [day(-29), day(1)],
    last24: [now - 86400000, now],
    rollingWeek: [now - 7 * 86400000, now],
    rollingMonth: [now - 30 * 86400000, now],
    lifetime: [Math.max(0, now - retention * 86400000), now + 1],
    thisMonth: [midnight(year, month, 1), day(1)],
    previousMonth: [midnight(year, month - 1, 1), midnight(year, month, 1)],
    customPeriod: [input(from, 0), input(to, 1)],
  }[period]

  if (!(end > start) || start < 0) return []

  const points = [start]
  const hourly = end - start <= 25 * 3600000

  // Step by wall-clock days but elapsed hours: a DST transition can skip or repeat an hour.
  while (points.at(-1)! < end && points.length <= 366) {
    const last = points.at(-1)!
    const current = new Date(last)
    const offset = local ? current.getTimezoneOffset() * 60000 : 0

    const next = hourly
      ? last + 3600000 - ((last - offset) % 3600000)
      : local
        ? current.setHours(24, 0, 0, 0)
        : current.setUTCHours(24, 0, 0, 0)

    points.push(Math.min(end, next))
  }

  return points.at(-1) === end ? points : []
}
