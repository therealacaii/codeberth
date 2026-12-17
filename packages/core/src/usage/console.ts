export * as ConsoleUsage from "./console.js"

import { createHmac } from "node:crypto"
import { Model } from "@opencode/schema/model"
import { Option, Schema } from "effect"
import { ConsoleAccess } from "../console-access.js"
import { UsageLimits } from "../usage-limits.js"
import { GoUsage } from "./go.js"
import type { UsageRegistry } from "./registry.js"
import type { UsageSource } from "./source.js"

export const bases = ["openai/v1", "anthropic/v1", "google/v1beta", "systemone/v1", "xai/v1"].map(
  (path) => `https://opencode.ai/inference/${path}`,
)

const budget = Schema.decodeUnknownOption(UsageLimits.ConsoleBudget)

function workspace(route: UsageRegistry.Route) {
  const auth = route.credential
  if (!auth || auth.type === "external" || ConsoleAccess.server(auth) !== ConsoleAccess.defaultServer) return
  if (auth.type === "key" && auth.key === "public") return
  const id = auth.metadata?.orgID
  if (typeof id !== "string" || !/^[\w.-]+$/.test(id)) return
  for (const layer of [route.provider, route.model]) {
    if (
      Object.entries(layer?.headers ?? {}).some(([name, value]) => /^x-(opencode-)?org-id$/i.test(name) && value !== id)
    )
      return
  }
  return id
}

const common = {
  provider: "opencode",
  packages: ["@opencode/ai/providers/openai-compatible"],
  bases,
  accepts: (route: UsageRegistry.Route) => !!workspace(route),
}

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))

function microCents(value: unknown) {
  const amount = typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value) ? Number(value) : value
  if (typeof amount === "number" && Math.abs(amount) <= Number.MAX_SAFE_INTEGER) return amount
}

// Console credit, workspace cost and member policies have different scopes. A credit
// line is not a monthly spending cap, and cost-by-day includes Go equivalents.
export function billing(
  path: "billing/status" | "billing/account" | "billing/auto-recharge" | "usage/cost-by-day",
): UsageSource.Adapter {
  const plan = "OpenCode Zen"
  const base = { plan, state: "known", window: { type: "instant" }, unit: "currency", currency: "USD" } as const
  return {
    ...common,
    auth: ["device"],
    endpoint: `https://opencode.ai/console/api/${path}`,
    plan,
    headers: (token, entry) => ({ authorization: `Bearer ${token}`, "x-org-id": workspace(entry.route)! }),
    decode(body, now) {
      if (path === "usage/cost-by-day") {
        if (!Array.isArray(body)) return []
        const month = new Date(now).toISOString().slice(0, 7)
        const start = Date.parse(`${month}-01T00:00:00Z`)
        const end = new Date(start).setUTCMonth(new Date(start).getUTCMonth() + 1)
        let total = 0
        for (const day of body) {
          if (!object(day) || typeof day.date !== "string" || !/^\d{4}-\d\d-\d\d(?:T|$)/.test(day.date)) return []
          const value = microCents(day.totalCostMicroCents)
          if (value === undefined) return []
          if (day.date.startsWith(month)) total += value
        }
        if (total < 0 || total > Number.MAX_SAFE_INTEGER) return []
        return [
          { ...base, resource: "spend", meter: "monthly", used: total / 1e8, window: { type: "fixed", start, end } },
        ]
      }
      if (!object(body)) return []
      if (path === "billing/auto-recharge") {
        if (typeof body.enabled !== "boolean") return []
        return [
          { plan, state: "known", resource: "access", unit: "status", window: base.window, autoRecharge: body.enabled },
        ]
      }
      if (path === "billing/account") {
        if (body.creditLimitMicroCents === null)
          return [{ ...base, resource: "balance", meter: "creditLine", state: "unknown" }]
        const limit = microCents(body.creditLimitMicroCents)
        return limit === undefined || limit < 0
          ? []
          : [{ ...base, resource: "balance", meter: "creditLine", limit: limit / 1e8 }]
      }
      const balance = microCents(body.balanceMicroCents)
      return balance === undefined ? [] : [{ ...base, resource: "balance", remaining: balance / 1e8 }]
    },
  }
}

export function go(route: UsageRegistry.Route): UsageSource.Adapter {
  return {
    ...common,
    recovery: true,
    auth: route.credential?.type === "key" ? "key" : ["device"],
    endpoint: "https://opencode.ai/zen/go/v1/usage",
    plan: "OpenCode Go",
    headers: (token, entry) => ({ authorization: `Bearer ${token}`, "x-opencode-org-id": workspace(entry.route)! }),
    decode: (body) => GoUsage.decode(body).map((row) => ({ ...row, plan: "OpenCode Go" })),
  }
}

export function budgets(route: UsageRegistry.Route, _version: string, scope: string): UsageSource.Adapter {
  return {
    ...common,
    auth: ["device"],
    endpoint: "https://opencode.ai/console/api/policies/current-budgets",
    plan: "OpenCode Console",
    headers: (token, entry) => ({ authorization: `Bearer ${token}`, "x-org-id": workspace(entry.route)! }),
    empty: (body) => Array.isArray(body) && !body.length,
    decode(body, _now, connection) {
      if (!Array.isArray(body)) return []
      const rows: UsageSource.Metric[] = []
      for (const item of body) {
        const rule = Option.getOrUndefined(budget(item))
        if (!rule?.ruleID || rule.limitDollars < 0) continue
        const combined = rule.scope === "combined"
        const models = rule.per === "model" ? rule.models : [undefined]
        for (const model of models) {
          const used = model ? model.spentDollars : rule.spentDollars
          if (used !== undefined && used < 0) continue
          const id = createHmac("sha256", scope)
            .update(
              JSON.stringify([
                "console",
                workspace(route),
                combined ? null : connection.id,
                rule.ruleID,
                model?.providerID,
                model?.modelID,
              ]),
            )
            .digest("hex")
          rows.push({
            scope: {
              type: combined ? "pool" : "account",
              id,
              modelID: model ? Model.ID.make(model.modelID) : undefined,
            },
            resource: "budget",
            unit: "currency",
            currency: "USD",
            meter: "monthly",
            state: "known",
            window: { type: "unknown" },
            resetsAt: rule.resetsAt.getTime(),
            limit: rule.limitDollars,
            used,
            remaining: used === undefined ? undefined : rule.limitDollars - used,
            blocked: used === undefined ? undefined : used >= rule.limitDollars,
          })
        }
      }
      return rows
    },
  }
}
