export * as OpenRouterUsage from "./openrouter.js"

import { Schema } from "effect"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import type { UsageSource } from "./source.js"

const base = "https://openrouter.ai/api/v1"
const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const money = { unit: "currency", currency: "USD", state: "known" } as const
const day = 86_400_000

function amount(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value
}

function period(interval: unknown, now: number): UsageLimits.Window {
  const date = new Date(now)
  const midnight = Math.floor(now / day) * day
  if (interval === "daily") return { type: "fixed", start: midnight, end: midnight + day }
  if (interval === "weekly") {
    const start = midnight - ((date.getUTCDay() + 6) % 7) * day
    return { type: "fixed", start, end: start + 7 * day }
  }
  if (interval === "monthly") {
    const year = date.getUTCFullYear()
    const month = date.getUTCMonth()
    return { type: "fixed", start: Date.UTC(year, month), end: Date.UTC(year, month + 1) }
  }
  return { type: interval === null ? "lifetime" : "unknown" }
}

function timing(interval: unknown, now: number) {
  const window = period(interval, now)
  return { window, resetsAt: window.type === "fixed" ? window.end : undefined }
}

export const key: UsageSource.Adapter = {
  provider: "openrouter",
  packages: ["@opencode/ai/providers/openrouter"],
  bases: [base],
  auth: "key",
  endpoint: `${base}/key`,
  meter: "key",
  decode(body, now) {
    if (!object(body) || !object(body.data)) return []
    const data = body.data
    const rows: UsageSource.Metric[] = []
    const limit = amount(data.limit)
    const remaining = amount(data.limit_remaining)
    if (limit !== undefined || remaining !== undefined || data.limit === null)
      rows.push({
        ...money,
        ...timing(data.limit_reset, now),
        resource: "budget",
        meter: "key",
        limit,
        remaining,
        state: data.limit === null && remaining === undefined ? "unlimited" : "known",
      })
    for (const interval of [null, "daily", "weekly", "monthly"]) {
      const used = amount(data[interval ? `usage_${interval}` : "usage"])
      if (used !== undefined) rows.push({ ...money, ...timing(interval, now), resource: "spend", meter: "key", used })
    }
    // The enforcing budget can count BYOK and other keys. Never derive it from key usage.
    const budget = data.effective_budget
    if (
      object(budget) &&
      budget.scope !== "key_limit" &&
      typeof budget.remaining_usd === "number" &&
      Number.isFinite(budget.remaining_usd)
    ) {
      rows.push({
        ...money,
        ...timing(budget.reset_interval, now),
        resource: "budget",
        meter: "effective",
        limit: amount(budget.limit_usd),
        remaining: budget.remaining_usd,
        used: amount(budget.spend_usd),
      })
    }
    const free = data.free_model_daily_requests
    if (object(free) && amount(free.remaining) !== undefined)
      rows.push({
        ...timing("daily", now),
        resource: "requests",
        meter: "freeModels",
        state: "known",
        unit: "requests",
        limit: amount(free.limit),
        remaining: amount(free.remaining),
        used: amount(free.used),
      })
    return rows
  },
}

export const credits: UsageSource.Adapter = {
  ...key,
  endpoint: `${base}/credits`,
  meter: "account",
  decode(body) {
    if (!object(body) || !object(body.data)) return []
    const total = amount(body.data.total_credits)
    const used = amount(body.data.total_usage)
    if (total === undefined || used === undefined) return []
    const window = { type: "instant" } as const
    const rows: UsageSource.Metric[] = [
      { ...money, resource: "balance", meter: "account", window, remaining: total - used },
    ]
    // Active grants can be restricted to particular models. Usage includes reservations,
    // so neither add them to the cash balance nor infer spendable credit for routing.
    const grant = amount(body.data.grant_credits)
    const reserved = amount(body.data.grant_usage)
    if (grant !== undefined && reserved !== undefined)
      rows.push({ ...money, resource: "budget", meter: "granted", window, limit: grant, used: reserved })
    return rows
  },
}
