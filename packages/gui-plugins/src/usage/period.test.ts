import { expect, test } from "bun:test"
import { range } from "./period"

test("usage periods include the selected final date and reject ranges over 366 days", () => {
  expect(range(Date.UTC(2028, 2, 1), "previousMonth", false, "", "")).toHaveLength(30)
  expect(range(0, "customPeriod", false, "2028-01-01", "2028-12-31")).toHaveLength(367)
  expect(range(0, "customPeriod", false, "2028-01-01", "2029-01-01")).toEqual([])
  expect(range(0, "customPeriod", false, "2028-02-02", "2028-02-01")).toEqual([])
})

test("local day intervals follow the zone offset on each boundary", () => {
  for (const date of ["2026-03-08", "2026-11-01"]) {
    const points = range(0, "customPeriod", true, date, date)
    const start = new Date(`${date}T00:00:00`)
    const end = new Date(start)
    end.setDate(start.getDate() + 1)
    expect(points[0]).toBe(start.getTime())
    expect(points.at(-1)).toBe(end.getTime())
    expect(points.length - 1).toBe(Math.ceil((end.getTime() - start.getTime()) / 3600000))
  }
})

test("rolling periods keep partial edge buckets and exact elapsed time over a clock change", () => {
  const end = new Date("2026-11-01T13:13:59").getTime()

  for (const [period, days] of [
    ["last24", 1],
    ["rollingWeek", 7],
    ["rollingMonth", 30],
  ] as const) {
    const points = range(end, period, true, "", "")
    expect(points[0]).toBe(end - days * 86400000)
    expect(points.at(-1)).toBe(end)
    expect(new Date(points[1]).getMinutes()).toBe(0)
    expect(points.every((n, i) => !i || n > points[i - 1])).toBe(true)
  }

  const lifetime = range(end, "lifetime", true, "", "", 365)
  expect(lifetime[0]).toBe(end - 365 * 86400000)
  expect(lifetime.at(-1)).toBe(end + 1)
})
