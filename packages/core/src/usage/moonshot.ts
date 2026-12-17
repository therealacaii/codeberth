export * as MoonshotUsage from "./moonshot.js"

import { Schema } from "effect"
import type { UsageSource } from "./source.js"

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const finite = Schema.is(Schema.Finite)

export function balance(body: unknown, currency: "USD" | "CNY"): UsageSource.Metric[] {
  if (!object(body) || body.code !== 0 || body.status !== true || !object(body.data)) return []
  const rows: UsageSource.Metric[] = []
  // Cash may be negative without reducing the available vouchers.
  for (const [field, meter] of [
    ["available_balance", "account"],
    ["voucher_balance", "voucher"],
    ["cash_balance", "cash"],
  ] as const) {
    const remaining = body.data[field]
    if (!finite(remaining) || (meter === "voucher" && remaining < 0)) continue
    rows.push({
      resource: "balance",
      unit: "currency",
      currency,
      state: "known",
      meter,
      remaining,
      window: { type: "instant" },
      blocked: meter === "account" ? remaining <= 0 : undefined,
    })
  }
  return rows
}

function count(value: unknown) {
  const n = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value
  if (typeof n === "number" && Number.isSafeInteger(n) && n >= 0) return n
}

function duration(data: Record<string, unknown>) {
  const value = count(data.duration)
  const unit = data.timeUnit
  if (!value || typeof unit !== "string") return
  const scale = new Map([
    ["MINUTE", 60_000],
    ["HOUR", 3_600_000],
    ["DAY", 86_400_000],
    ["SECOND", 1000],
  ]).get(unit.replace(/^TIME_UNIT_/, ""))
  if (scale && Number.isSafeInteger(value * scale)) return value * scale
}

export function quota(body: unknown, now: number, id: string): UsageSource.Metric[] {
  if (!object(body) || body.error) return []
  const rows: UsageSource.Metric[] = []
  const items: unknown[] = [body.usage, ...(Array.isArray(body.limits) ? body.limits : [])]
  for (const [index, item] of items.entries()) {
    if (!object(item)) continue
    const detail = object(item.detail) ? item.detail : item
    const limit = count(detail.limit)
    if (!limit) continue
    const used = count(detail.used)
    const left = count(detail.remaining)
    if (used === undefined && left === undefined) continue
    if (left !== undefined && (left > limit || (used !== undefined && left !== Math.max(0, limit - used)))) continue
    const remaining = 100 * ((left ?? Math.max(0, limit - (used ?? 0))) / limit)
    const ms = (object(item.window) ? duration(item.window) : undefined) ?? duration(item) ?? duration(detail)
    const reset = detail.reset_at ?? detail.resetAt ?? detail.reset_time ?? detail.resetTime
    const absolute = typeof reset === "string" && /(Z|[+-]\d\d:\d\d)$/.test(reset) ? Date.parse(reset) : NaN
    const ttl = count(detail.reset_in ?? detail.resetIn ?? detail.ttl ?? detail.window)
    const resetsAt =
      absolute > 0 ? absolute : ttl && Number.isSafeInteger(now + ttl * 1000) ? now + ttl * 1000 : undefined
    // The CLI's historical weekly default does not apply to all memberships.
    const label = detail.name ?? detail.title ?? item.name ?? item.title
    const meter =
      typeof label === "string" && !ms
        ? /^(weekly|monthly)( limit| quota)?$/i.exec(label)?.[1]?.toLowerCase()
        : undefined
    rows.push({
      meter: meter === "weekly" || meter === "monthly" ? meter : undefined,
      scope: index && !ms && !meter ? { type: "group", id: `${id}:kimi-window-${index}` } : undefined,
      resource: "quota",
      unit: "percent",
      limit: 100,
      remaining,
      blocked: remaining === 0,
      state: "known",
      resetsAt,
      window: ms ? { type: ms === 18_000_000 ? "rolling" : "period", durationMs: ms } : { type: "unknown" },
    })
  }
  return rows
}

export function source(region: "ai" | "cn", plan: boolean): UsageSource.Adapter {
  const base = plan
    ? (`https://api.kimi.${region === "ai" ? "ai" : "com"}/coding/v1` as const)
    : (`https://api.moonshot.${region}/v1` as const)
  return {
    recovery: plan,
    provider: plan
      ? `kimi-code-plan-${region === "ai" ? "global" : "cn"}`
      : region === "ai"
        ? "moonshotai"
        : "moonshotai-cn",
    packages: ["@opencode/ai/providers/moonshot/chat"],
    auth: "key",
    bases: [base],
    envPath: "/chat/completions",
    endpoint: plan ? `${base}/usages` : `${base}/users/me/balance`,
    decode: plan
      ? (body, now, connection) => quota(body, now, connection.id)
      : (body) => balance(body, region === "ai" ? "USD" : "CNY"),
  }
}
