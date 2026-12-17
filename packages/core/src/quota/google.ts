import { Model } from "@opencode/schema/model"
import { Schema } from "effect"
import { googlePlanModels, googlePlanUserAgent } from "../plugin/provider/google-plan-info.js"
import type { UsageSource } from "../usage/source.js"

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const percent = Schema.is(Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100 })))

export function plan(version: string): UsageSource.Adapter {
  return {
    provider: "google-ai-plan",
    recovery: true,
    packages: ["@opencode/ai/providers/google/interactions"],
    bases: ["https://generativelanguage.googleapis.com/v1beta"],
    auth: ["google"],
    endpoint: "https://generativelanguage.googleapis.com/v1alpha:getUsagePerUserQuota",
    headers: (token) => ({
      authorization: `Bearer ${token}`,
      accept: "application/json",
      "user-agent": googlePlanUserAgent(version),
    }),
    decode(body, _, connection) {
      if (!object(body) || !percent(body.remainingPercentage)) return []
      const reset =
        typeof body.resetTime === "string" && /(?:Z|[+-]\d\d:\d\d)$/.test(body.resetTime)
          ? Date.parse(body.resetTime)
          : NaN
      const common = {
        plan: "Google AI Ultra",
        unit: "percent",
        state: "known",
        window: { type: "unknown" },
        resetsAt: Number.isFinite(reset) && reset >= 0 ? reset : undefined,
      } as const
      const rows: UsageSource.Metric[] = [
        {
          ...common,
          meter: "monthly",
          resource: "quota",
          remaining: body.remainingPercentage,
          limit: 100,
        },
      ]
      // Shares partition consumed usage, not the remaining monthly allowance.
      if (body.remainingPercentage === 100 || !Array.isArray(body.modelUsages)) return rows
      for (const row of body.modelUsages) {
        if (
          !object(row) ||
          typeof row.modelId !== "string" ||
          !Object.hasOwn(googlePlanModels, row.modelId) ||
          !percent(row.usedPercentage)
        )
          continue
        rows.push({
          ...common,
          meter: "modelShare",
          resource: "spend",
          used: row.usedPercentage,
          scope: { type: "model", id: connection.id, modelID: Model.ID.make(row.modelId) },
        })
      }
      return rows
    },
  }
}
