export * as NanoGPTUsage from "./nanogpt.js"

import { Schema } from "effect"
import type { UsageRegistry } from "./registry.js"
import type { UsageSource } from "./source.js"

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const count = Schema.is(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))
const origins = ["https://nano-gpt.com/api", "https://api.nano-gpt.com/api"] as const
const common = {
  provider: "nano-gpt",
  packages: ["@opencode/ai/providers/openai-compatible"],
  auth: "key",
  accepts(route: UsageRegistry.Route) {
    return (
      typeof route.provider?.settings?.baseURL === "string" &&
      (route.connection?.type !== "env" || route.connection.name === "NANO_GPT_API_KEY")
    )
  },
} as const

function origin(route: UsageRegistry.Route) {
  return (
    origins.find(
      (url) => route.provider?.settings?.baseURL === `${url}/v1` || route.provider?.settings?.baseURL === `${url}/v1/`,
    ) ?? origins[0]
  )
}

export function balance(route: UsageRegistry.Route): UsageSource.Adapter {
  const url = origin(route)
  return {
    ...common,
    bases: [`${url}/v1`],
    endpoint: `${url}/check-balance`,
    method: "POST",
    meter: "account",
    headers: (token) => ({ "x-api-key": token }),
    decode(body) {
      if (!object(body) || body.error) return []
      const rows: UsageSource.Metric[] = []
      for (const [field, currency] of [
        ["usd_balance", "USD"],
        ["nano_balance", "XNO"],
      ] as const) {
        const value = body[field]
        if (typeof value !== "string" || !/^-?\d+(?:\.\d+)?$/.test(value) || !Number.isFinite(Number(value))) continue
        rows.push({
          resource: "balance",
          meter: "account",
          unit: "currency",
          currency,
          state: "known",
          remaining: Number(value),
          window: { type: "instant" },
        })
      }
      return rows
    },
  }
}

export function spend(route: UsageRegistry.Route): UsageSource.Adapter {
  const url = origin(route)
  return {
    ...common,
    bases: [`${url}/v1`],
    endpoint: `${url}/v1/usage`,
    decode(body) {
      if (!object(body) || body.error || body.timezone !== "UTC" || !object(body.totals)) return []
      const day = (value: unknown) => {
        if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value)) return NaN
        const time = Date.parse(value + "T00:00:00Z")
        return Number.isFinite(time) && new Date(time).toISOString().startsWith(value) ? time : NaN
      }
      const start = day(body.from)
      const end = day(body.to) + 86_400_000
      if (!(end > start)) return []
      // Refunds are already included. Model/day buckets can round differently.
      const used = body.totals.netCostUsd
      if (typeof used !== "number" || !Number.isFinite(used) || used < 0) return []
      const incomplete =
        object(body.source) && Array.isArray(body.source.missingRollupDays) && body.source.missingRollupDays.length > 0
      return [
        {
          resource: "spend",
          unit: "currency",
          currency: "USD",
          state: incomplete ? "unknown" : "known",
          used: incomplete ? undefined : used,
          window: { type: "fixed", start, end },
        },
      ]
    },
  }
}

export function subscription(route: UsageRegistry.Route): UsageSource.Adapter {
  const url = origin(route)
  return {
    ...common,
    bases: [`${url}/v1`],
    endpoint: `${url}/subscription/v1/usage`,
    empty: (body) => object(body) && !body.error && body.active === false && body.state === "inactive",
    decode(body) {
      if (!object(body) || body.error) return []
      const rows: UsageSource.Metric[] = []
      for (const field of ["dailyInputTokens", "weeklyInputTokens", "dailyImages", "tokens"] as const) {
        const item = body[field]
        if (!object(item)) continue
        const trial = field === "tokens"
        if (trial && body.usageUnits !== "tokens") continue
        const limits = trial ? body.tokenLimits : body.limits
        const limit = object(limits) ? limits[trial ? "total" : field] : undefined
        const degraded = item.degraded === true || body.degraded === true
        const used = !degraded && count(item.used) ? item.used : undefined
        const remaining = !degraded && count(item.remaining) ? item.remaining : undefined
        if (!degraded && used === undefined && remaining === undefined) continue
        const images = field === "dailyImages"
        rows.push({
          resource: images ? "media" : trial ? "tokens" : "input",
          unit: images ? "images" : "tokens",
          state: degraded ? "unknown" : "known",
          used,
          remaining,
          limit: !degraded && count(limit) ? limit : undefined,
          resetsAt: count(item.resetAt) && item.resetAt > 0 ? item.resetAt : undefined,
          window: trial
            ? { type: "unknown" }
            : { type: "period", durationMs: field === "weeklyInputTokens" ? 604_800_000 : 86_400_000 },
        })
      }
      return rows
    },
  }
}
