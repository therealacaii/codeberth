export * as CustomMapping from "./custom-mapping.js"

import { Schema } from "effect"
import type { UsageSource } from "./source.js"

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const label = Schema.NonEmptyString.check(Schema.isMaxLength(80), Schema.isPattern(/^[^\p{Cc}\p{Bidi_Control}]+$/u))
const path = Schema.Array(
  Schema.NonEmptyString.check(
    Schema.isMaxLength(64),
    Schema.makeFilter((s) => !["__proto__", "prototype", "constructor"].includes(s) && !/^\d+$/.test(s)),
  ),
).check(Schema.isMinLength(1), Schema.isMaxLength(8))
const raw = Schema.Record(Schema.String, Schema.Unknown)
const mapping = Schema.Struct({
  resultType: Schema.Literals(["quota", "rate_limit", "usage", "spend", "budget", "balance", "status"]),
  name: label,
  label: Schema.optional(label),
  unit: Schema.optional(label.check(Schema.isMaxLength(32))),
  unitPosition: Schema.optional(Schema.Literals(["suffix", "prefix"])),
  resetTime: Schema.optional(raw),
  observedTime: Schema.optional(raw),
  metric: raw,
})
export const Adapter = Schema.Struct({
  rowsPath: Schema.optional(path),
  mappings: Schema.Array(mapping).check(Schema.isMinLength(1), Schema.isMaxLength(16)),
}).check(
  Schema.makeFilter((adapter) => {
    let objects = 0
    let fields = 0
    let elements = 0
    function valid(value: unknown, depth: number): boolean {
      if (!value || typeof value !== "object") return true
      if (depth > 8) return false
      if (Array.isArray(value))
        return (elements += value.length) <= 640 && value.every((item) => valid(item, depth + 1))
      if (++objects > 128 || (fields += Object.keys(value).length) > 384) return false
      if (object(value) && Object.hasOwn(value, "path") && !validPath(value.path)) return false
      return Object.values(value).every((item) => valid(item, depth + 1))
    }
    return valid(adapter, 1)
  }),
)
const validPath = Schema.is(path)

function select(row: unknown, keys: unknown) {
  if (!validPath(keys)) return
  for (const key of keys) {
    if (!object(row) || !Object.hasOwn(row, key)) return
    row = row[key]
  }
  return row
}

function resolve(row: unknown, source: unknown) {
  if (!object(source) || Object.hasOwn(source, "path") === Object.hasOwn(source, "literal")) return
  return Object.hasOwn(source, "literal") ? source.literal : select(row, source.path)
}

function numeric(row: unknown, source: unknown) {
  if (!object(source)) return
  const raw = resolve(row, source)
  const n = typeof raw === "string" && source.path && /^-?\d+(?:\.\d+)?$/.test(raw.trim()) ? Number(raw) : raw
  if (typeof n !== "number" || !Number.isFinite(n) || Math.abs(n) > 1e15) return
  if (source.divideBy === undefined) return n
  if (source.path && typeof source.divideBy === "number" && [100, 1000, 1000000].includes(source.divideBy))
    return n / source.divideBy
}

export function iso(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/.test(
      value,
    )
  )
    return
  const ms = Date.parse(value)
  const day = value.slice(0, 10)
  if (ms >= 0 && ms <= 253402300799999 && new Date(day).toISOString().startsWith(day)) return ms
}

function timestamp(row: unknown, source: typeof raw.Type | undefined) {
  if (!source) return
  if (source.encoding === "iso-8601") return iso(resolve(row, source))
  const n = numeric(row, source)
  if (n === undefined || source.divideBy !== undefined) return
  const ms = source.encoding === "unix-seconds" ? n * 1000 : source.encoding === "unix-milliseconds" ? n : NaN
  if (Number.isInteger(ms) && ms >= 0 && ms <= 253402300799999) return ms
}

function metric(row: unknown, m: typeof mapping.Type, name: string): UsageSource.Metric | undefined {
  const type = m.metric.type
  const quota = m.resultType === "quota" || m.resultType === "rate_limit"
  const resource = quota || m.resultType === "status" || m.resultType === "usage" ? "quota" : m.resultType
  const resetsAt = timestamp(row, m.resetTime)
  const observed = timestamp(row, m.observedTime)
  if ((m.resetTime && resetsAt === undefined) || (m.observedTime && observed === undefined)) return
  const base = {
    resource,
    window: { type: "unknown" },
    state: "known",
    custom: { name },
    resetsAt,
    reportedAt: observed,
  } as const
  if (type === "status" && m.resultType === "status") {
    const display = resolve(row, m.metric.value)
    if (
      typeof display === "string" &&
      display.trim() &&
      [...display].length <= 160 &&
      !/[\p{Cc}\p{Bidi_Control}]/u.test(display)
    )
      return { ...base, unit: "status", custom: { name, display } }
    return
  }
  if (type === "percentage" && (quota || resource === "budget")) {
    const n = numeric(row, m.metric.percentage)
    if (n === undefined || n < 0 || n > 100 || !["used", "remaining"].includes(String(m.metric.meaning))) return
    return { ...base, unit: "percent", remaining: m.metric.meaning === "used" ? 100 - n : n }
  }
  const unit = m.unit
  const currency = unit === "$" ? "USD" : unit && /^[A-Z]{3}$/.test(unit) ? unit : undefined
  const quantity = {
    ...base,
    currency,
    unit: currency
      ? "currency"
      : unit === "requests" || unit === "tokens" || unit === "credits" || unit === "images"
        ? unit
        : "status",
  } as const
  const format = (n: number) => (m.unitPosition === "prefix" ? `${unit ?? ""}${n}` : `${n}${unit ? " " + unit : ""}`)
  if (type === "value") {
    const n = numeric(row, m.metric.value)
    const field = m.metric.valueType
    if (n === undefined || typeof field !== "string") return
    if (
      !(
        (field === m.resultType && ["balance", "spend", "budget"].includes(field)) ||
        (quota && ["used", "remaining", "limit"].includes(field)) ||
        (field === "used" && m.resultType === "usage")
      )
    )
      return
    if (n < 0 && field !== "balance" && field !== "remaining") return
    return {
      ...quantity,
      custom: { name, display: format(n) },
      ...(field === "balance" || field === "remaining"
        ? { remaining: n }
        : field === "budget" || field === "limit"
          ? { limit: n }
          : { used: n }),
    }
  }
  const budget = resource === "budget" && (type === "spend-budget" || type === "remaining-budget")
  if (!budget && !(quota && (type === "remaining-limit" || type === "used-limit"))) return
  const limit = numeric(row, budget ? m.metric.budget : m.metric.limit)
  const remaining = type === "remaining-limit" || type === "remaining-budget"
  const n = numeric(row, remaining ? m.metric.remaining : budget ? m.metric.spend : m.metric.used)
  if (n === undefined || limit === undefined || limit < 0 || n < 0) return
  return {
    ...quantity,
    limit,
    ...(remaining ? { remaining: n } : { used: n }),
    custom: { name: unit ? `${name} (${unit})` : name },
  }
}

function bounded(value: unknown, depth = 0): boolean {
  if (!value || typeof value !== "object") return true
  return depth < 32 && Object.values(value).every((item) => bounded(item, depth + 1))
}

export function read(adapter: typeof Adapter.Type, body: unknown, label: string, key: string) {
  if (!bounded(body)) return []
  const data = adapter.rowsPath ? select(body, adapter.rowsPath) : body
  const rows = Array.isArray(data) ? data : [data]
  if (rows.length > 100) return []
  const result: UsageSource.Metric[] = []
  const issues = new Set<string>()
  for (const [index, row] of rows.entries()) {
    if (!object(row)) continue
    for (const m of adapter.mappings) {
      const name = [label, m.name, m.label, rows.length > 1 ? `#${index + 1}` : undefined].filter(Boolean).join(" · ")
      const item = metric(row, m, name)
      if (!item || item.custom?.display?.includes(key) || [...(item.custom?.name ?? "")].length > 160) {
        if (issues.size < 16) issues.add(name.slice(0, 160))
        continue
      }
      result.push(item)
      if (result.length > 100) return []
    }
  }
  if (result.length)
    for (const name of issues)
      result.push({
        resource: "access",
        unit: "status",
        state: "unavailable",
        window: { type: "unknown" },
        custom: { name },
        error: "invalid",
      })
  return result
}
