export * as MiMoUsage from "./mimo.js"

import { Schema } from "effect"
import type { UsageRegistry } from "./registry.js"
import { UsageSource } from "./source.js"

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const credits = Schema.is(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))

function cents(value: unknown) {
  if (typeof value !== "string" || !/^-?\d+\.\d{2}$/.test(value)) return
  const amount = Number(value.replace(".", ""))
  if (Number.isSafeInteger(amount)) return amount
}

function utc(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(value)) return
  const iso = value.replace(" ", "T") + ".000Z"
  const ms = Date.parse(iso)
  if (ms > 0 && new Date(ms).toISOString() === iso) return ms
}

function accepts(route: UsageRegistry.Route, prefix: string) {
  if (typeof route.provider?.settings?.baseURL !== "string") return false
  const key = route.credential?.type === "key" ? route.credential.key : (route.model ?? route.provider).settings?.apiKey
  return typeof key === "string" && key.startsWith(prefix) && key.length > prefix.length
}

export const cloud: UsageSource.Adapter = {
  provider: "xiaomi",
  packages: ["@opencode/ai/providers/openai-compatible"],
  bases: ["https://api.xiaomimimo.com/v1"],
  endpoint: "https://api.xiaomimimo.com/v1/platform/balance",
  auth: "key",
  accepts: (route) =>
    accepts(route, "sk-") && (route.connection?.type !== "env" || route.connection.name === "XIAOMI_API_KEY"),
  decode(body) {
    if (!object(body) || body.object !== "balance" || body.error || !Array.isArray(body.balance_infos)) return []
    const rows: UsageSource.Metric[] = []
    const window = { type: "instant" } as const
    if (typeof body.is_available === "boolean")
      rows.push({ resource: "access", unit: "status", state: "known", blocked: !body.is_available, window })
    for (const item of body.balance_infos) {
      if (!object(item) || typeof item.currency !== "string" || !/^[A-Z]{3}$/.test(item.currency)) continue
      const money = { unit: "currency", currency: item.currency, state: "known", window } as const
      const total = cents(item.total_available)
      const frozen = cents(item.frozen_balance)
      // The quoted total already includes gifts and available credit, before holds.
      if (frozen !== undefined && frozen >= 0) {
        if (total !== undefined)
          rows.push({ ...money, resource: "balance", meter: "account", remaining: (total - frozen) / 100 })
        if (frozen > 0) rows.push({ ...money, resource: "balance", meter: "frozen", used: frozen / 100 })
      }
      for (const [field, meter] of [
        ["cash_balance", "cash"],
        ["gift_balance", "granted"],
      ] as const) {
        const amount = cents(item[field])
        if (amount !== undefined) rows.push({ ...money, resource: "balance", meter, remaining: amount / 100 })
      }
      const limit = cents(item.credit_limit)
      const available = cents(item.credit_available)
      if (available !== undefined || (limit !== undefined && limit >= 0))
        rows.push({
          ...money,
          resource: "budget",
          meter: "creditLine",
          limit: limit !== undefined && limit >= 0 ? limit / 100 : undefined,
          remaining: available === undefined ? undefined : available / 100,
        })
    }
    return rows
  },
}

export function subscription(route: UsageRegistry.Route) {
  const region = route.integrationID.slice("xiaomi-token-plan-".length)
  if (region !== "cn" && region !== "sgp" && region !== "ams") return false
  // Team seats are subscriptions too, but the quota endpoint accepts only personal keys.
  return UsageSource.accepts({ ...plan(region), accepts: (r) => accepts(r, "tp-") || accepts(r, "ttp-") }, route)
}

export function plan(region: "cn" | "sgp" | "ams"): UsageSource.Adapter {
  const base = `https://token-plan-${region}.xiaomimimo.com/v1` as const
  return {
    provider: `xiaomi-token-plan-${region}`,
    recovery: true,
    packages: cloud.packages,
    bases: [base],
    endpoint: `${base}/platform/token_plan`,
    auth: "key",
    // All three catalog entries advertise the same environment variable; it does not select a region.
    envPath: "/chat/completions",
    accepts: (route) => accepts(route, "tp-"),
    decode(body) {
      if (!object(body) || body.object !== "token_plan" || body.error || !object(body.quota)) return []
      const quota = body.quota
      const limit = credits(quota.total_credits) ? quota.total_credits : undefined
      const used = credits(quota.used_credits) ? quota.used_credits : undefined
      const remaining = credits(quota.remaining_credits) ? quota.remaining_credits : undefined
      if (limit === undefined && used === undefined && remaining === undefined) return []
      const period = object(body.period) ? body.period : undefined
      const start = utc(period?.start_at)
      const end = utc(period?.end_at)
      return [
        {
          resource: "quota",
          unit: "credits",
          state: "known",
          limit,
          used,
          remaining,
          window: start && end && start < end ? { type: "fixed", start, end } : { type: "unknown" },
          resetsAt: body.auto_renew === true && start && end && start < end ? end : undefined,
        },
      ]
    },
  }
}
