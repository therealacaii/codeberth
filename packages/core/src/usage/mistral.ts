export * as MistralUsage from "./mistral.js"

import { Option, Schema } from "effect"
import type { UsageSource } from "./source.js"

// https://docs.mistral.ai/openapi.yaml — billing_api_public_get_budget, not the Admin API.
const budget = Schema.decodeUnknownOption(
  Schema.Struct({
    api_budget: Schema.Struct({
      usage_percentage: Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100 })),
      initial_budget: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
      currency: Schema.optional(Schema.NullOr(Schema.String)),
      reset_at: Schema.String,
    }),
  }),
)

export const source: UsageSource.Adapter = {
  provider: "mistral",
  packages: ["@opencode/ai/providers/mistral"],
  bases: ["https://api.mistral.ai/v1"],
  auth: "key",
  endpoint: "https://api.mistral.ai/v1/billing/budget",
  headers: (key) => ({ "x-api-key": key }),
  restricted: true,
  decode(body, _, connection) {
    const api = Option.getOrUndefined(budget(body))?.api_budget
    if (!api) return []
    const reset = /(Z|[+-]\d\d:\d\d)$/.test(api.reset_at) ? Date.parse(api.reset_at) : NaN
    const base = {
      scope: { type: "organization", id: connection.id },
      resource: "budget",
      window: { type: "unknown" },
      resetsAt: reset > 0 ? reset : undefined,
    } as const
    // Null means no budget was derived. Vibe's overage policy doesn't apply to API calls.
    if (!api.currency || !/^[A-Z]{3}$/.test(api.currency)) return [{ ...base, unit: "percent", state: "unknown" }]
    const rows: UsageSource.Metric[] = [
      { ...base, state: "known", unit: "currency", currency: api.currency, limit: api.initial_budget },
    ]
    if (api.initial_budget > 0)
      rows.push({
        ...base,
        state: "known",
        unit: "percent",
        used: api.usage_percentage,
        limit: 100,
        remaining: 100 - api.usage_percentage,
      })
    return rows
  },
}
