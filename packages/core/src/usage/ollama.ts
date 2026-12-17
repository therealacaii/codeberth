export * as OllamaUsage from "./ollama.js"

import { Schema } from "effect"
import type { UsageSource } from "./source.js"

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const finite = Schema.is(Schema.Finite)
const utc = (value: unknown) => (typeof value === "string" && /T.*(?:Z|\+00:00)$/.test(value) ? Date.parse(value) : NaN)

// https://docs.ollama.com/api/balance — the operation overrides the local server in the OpenAPI root.
export const balance: UsageSource.Adapter = {
  provider: "ollama-cloud",
  packages: [
    "@opencode/ai/providers/openai-compatible",
    "@opencode/ai/providers/openai-compatible/responses",
    "@opencode/ai/providers/anthropic-compatible",
  ],
  bases: ["https://ollama.com/v1"],
  auth: "key",
  endpoint: "https://ollama.com/api/balance",
  decode(body, now) {
    if (!object(body)) return []
    const rows: UsageSource.Metric[] = []
    const included = body.included
    if (object(included) && object(included.period)) {
      const start = utc(included.period.from)
      const end = utc(included.period.until)
      if (start >= 0 && start <= now && now < end && finite(included.balance_usd)) {
        rows.push({
          meter: "monthly",
          resource: "balance",
          unit: "currency",
          currency: "USD",
          state: "known",
          remaining: included.balance_usd,
          limit: finite(included.allowance_usd) && included.allowance_usd >= 0 ? included.allowance_usd : undefined,
          window: { type: "fixed", start, end },
          resetsAt: end,
        })
      }
    } else if (object(included)) {
      for (const meter of ["session", "weekly"] as const) {
        const row = included[meter]
        if (!object(row)) continue
        const remaining = row.remaining_percent
        const resetsAt = utc(row.resets_at)
        if (!finite(remaining) || remaining < 0 || remaining > 100 || !(resetsAt > now)) continue
        rows.push({
          meter,
          resource: "quota",
          unit: "percent",
          state: "known",
          remaining,
          limit: 100,
          window: { type: "unknown" },
          resetsAt,
        })
      }
    }
    if (object(body.purchased) && finite(body.purchased.balance_usd))
      rows.push({
        meter: "toppedUp",
        resource: "balance",
        unit: "currency",
        currency: "USD",
        state: "known",
        remaining: body.purchased.balance_usd,
        window: { type: "instant" },
      })
    return rows
  },
}
