export * as ChutesUsage from "./chutes.js"

import { createHmac } from "node:crypto"
import { Schema } from "effect"
import type { UsageRegistry } from "./registry.js"
import type { UsageSource } from "./source.js"

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const finite = Schema.is(Schema.Finite)
const base = "https://llm.chutes.ai/v1"
const common = {
  provider: "chutes",
  packages: ["@opencode/ai/providers/openai-compatible"],
  bases: [base],
  auth: "key",
  // An invocation-only key gets 401 for account reads even when inference succeeds.
  restricted: true,
  accepts(route: UsageRegistry.Route) {
    return (
      typeof route.provider?.settings?.baseURL === "string" &&
      (route.connection?.type !== "env" || route.connection.name === "CHUTES_API_KEY")
    )
  },
} as const

export function balance(_route: UsageRegistry.Route, _version: string, scope: string): UsageSource.Adapter {
  return {
    ...common,
    endpoint: "https://api.chutes.ai/users/me",
    meter: "account",
    decode(body) {
      if (!object(body) || !finite(body.balance) || body.error) return []
      const owner = typeof body.user_id === "string" && body.user_id
      return [
        {
          resource: "balance",
          unit: "currency",
          currency: "USD",
          state: "known",
          meter: "account",
          remaining: body.balance,
          window: { type: "instant" },
          scope: owner
            ? {
                type: "pool",
                id: createHmac("sha256", scope)
                  .update(JSON.stringify(["chutes", owner]))
                  .digest("hex"),
              }
            : undefined,
        },
      ]
    },
  }
}

export const subscription: UsageSource.Adapter = {
  ...common,
  endpoint: "https://api.chutes.ai/users/me/subscription_usage",
  plan: "Chutes",
  empty: (body) => object(body) && !body.error && body.subscription === false,
  decode(body) {
    if (!object(body) || body.subscription !== true || body.error) return []
    const rows: UsageSource.Metric[] = []
    for (const field of ["four_hour", "monthly"] as const) {
      const item = body[field]
      if (!object(item)) continue
      const monthly = field === "monthly"
      const unlimited = monthly && item.uncapped === true
      const quantity = (value: unknown) => (finite(value) && value >= 0 ? value : undefined)
      const limit = quantity(item.cap)
      const used = quantity(item.usage)
      const remaining = quantity(item.remaining)
      if (!unlimited && limit === undefined && used === undefined && remaining === undefined) continue
      const reset =
        typeof item.reset_at === "string" && /(Z|[+-]\d\d:\d\d)$/.test(item.reset_at) ? Date.parse(item.reset_at) : NaN
      rows.push({
        resource: "budget",
        unit: "currency",
        currency: "USD",
        state: unlimited ? "unlimited" : "known",
        meter: monthly ? "monthly" : undefined,
        window: monthly ? { type: "unknown" } : { type: "period", durationMs: 14_400_000 },
        limit: unlimited ? undefined : limit,
        used,
        remaining: unlimited ? undefined : remaining,
        resetsAt: reset > 0 ? reset : undefined,
      })
    }
    return rows
  },
}
