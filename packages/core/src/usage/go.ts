export * as GoUsage from "./go.js"

import { Schema } from "effect"
import type { UsageSource } from "./source.js"

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const root = "https://opencode.ai/inference/go"

export function decode(body: unknown): UsageSource.Metric[] {
  if (!object(body) || !object(body.usage)) return []
  const rows: UsageSource.Metric[] = []
  for (const field of ["rolling", "weekly", "monthly"] as const) {
    const meter = body.usage[field]
    if (!object(meter) || (meter.status !== "ok" && meter.status !== "rate-limited")) continue
    const used = meter.percent
    if (typeof used !== "number" || !Number.isInteger(used) || used < 0 || used > 100) continue
    const reset =
      typeof meter.resetsAt === "string" && /(?:Z|[+-]\d\d:\d\d)$/.test(meter.resetsAt)
        ? Date.parse(meter.resetsAt)
        : NaN
    const blocked = meter.status === "rate-limited"
    rows.push({
      resource: "quota",
      unit: "percent",
      state: "known",
      blocked,
      limit: 100,
      remaining: blocked ? 0 : 100 - used,
      meter: field === "rolling" ? undefined : field,
      window: field === "rolling" ? { type: "rolling", durationMs: 18_000_000 } : { type: "unknown" },
      resetsAt: Number.isFinite(reset) && reset >= 0 ? reset : undefined,
    })
  }
  return rows
}

export const source: UsageSource.Adapter = {
  recovery: true,
  provider: "opencode-go",
  packages: ["@opencode/ai/providers/openai-compatible"],
  bases: ["openai/v1", "anthropic/v1", "google/v1beta", "systemone/v1"].map((path) => `${root}/${path}`),
  endpoint: `${root}/v1/usage`,
  auth: "key",
  accepts: ({ credential, provider, model }) => {
    const key = credential?.type === "key" ? credential.key : (model ?? provider)?.settings?.apiKey
    return key !== "public" && credential?.metadata?.server === undefined
  },
  decode,
}
