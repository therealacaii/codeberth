export * as SyntheticUsage from "./synthetic.js"

import { Schema } from "effect"
import type { UsageSource } from "./source.js"

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const count = Schema.is(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))
const percent = Schema.is(Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100 })))

function instant(value: unknown) {
  const at = typeof value === "string" && /(Z|[+-]\d\d:\d\d)$/.test(value) ? Date.parse(value) : NaN
  return at > 0 ? at : undefined
}

export const source: UsageSource.Adapter = {
  provider: "synthetic",
  packages: ["@opencode/ai/providers/openai-compatible"],
  bases: ["https://api.synthetic.new/openai/v1"],
  endpoint: "https://api.synthetic.new/v2/quotas",
  auth: "key",
  accepts: (route) =>
    typeof route.provider?.settings?.baseURL === "string" &&
    (route.connection?.type !== "env" || route.connection.name === "SYNTHETIC_API_KEY"),
  decode(body, now) {
    if (!object(body) || body.error) return []
    // The new response still carries a legacy subscription counter. It isn't the weekly allowance.
    if ("planWeeklyLimit" in body) {
      const weekly = body.planWeeklyLimit
      if (!object(weekly) || !percent(weekly.percentRemaining)) return []
      const at = instant(weekly.nextRegenAt)
      const rows: UsageSource.Metric[] = [
        {
          resource: "quota",
          unit: "percent",
          meter: "weekly",
          state: "known",
          remaining: weekly.percentRemaining,
          used: 100 - weekly.percentRemaining,
          limit: 100,
          window: { type: "rolling", durationMs: 604800000 },
          refill:
            at && at > now
              ? { at, percent: percent(weekly.nextRegenPercent) ? weekly.nextRegenPercent : undefined }
              : undefined,
        },
      ]
      const hourly = object(body.search) && body.search.hourly
      if (object(hourly) && count(hourly.requests))
        rows.push({
          resource: "requests",
          unit: "requests",
          meter: "searchRequests",
          state: "known",
          used: hourly.requests,
          limit: count(hourly.limit) ? hourly.limit : undefined,
          remaining: count(hourly.limit) ? Math.max(0, hourly.limit - hourly.requests) : undefined,
          resetsAt: instant(hourly.renewsAt),
          window: { type: "period", durationMs: 3600000 },
        })
      return rows
    }
    if (!object(body.subscription)) return []
    const data = body.subscription
    if (!count(data.requests)) return []
    return [
      {
        resource: "requests",
        unit: "requests",
        state: "known",
        used: data.requests,
        limit: count(data.limit) ? data.limit : undefined,
        resetsAt: instant(data.renewsAt),
        window: { type: "unknown" },
      },
    ]
  },
}
