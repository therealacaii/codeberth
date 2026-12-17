export * as DeepSeekUsage from "./deepseek.js"

import { Schema } from "effect"
import type { UsageSource } from "./source.js"

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const window = { type: "instant" } as const

export const source: UsageSource.Adapter = {
  provider: "deepseek",
  packages: ["@opencode/ai/providers/deepseek"],
  bases: ["https://api.deepseek.com", "https://api.deepseek.com/v1"],
  auth: "key",
  endpoint: "https://api.deepseek.com/user/balance",
  decode(body) {
    if (!object(body)) return []
    const rows: UsageSource.Metric[] = []
    if (typeof body.is_available === "boolean")
      rows.push({ resource: "access", state: "known", unit: "status", blocked: !body.is_available, window })
    if (!Array.isArray(body.balance_infos)) return rows
    for (const info of body.balance_infos) {
      if (!object(info) || (info.currency !== "CNY" && info.currency !== "USD")) continue
      // The total already includes both components. Never infer a missing total.
      for (const [field, meter] of [
        ["total_balance", "account"],
        ["granted_balance", "granted"],
        ["topped_up_balance", "toppedUp"],
      ] as const) {
        const value = info[field]
        if (typeof value !== "string" || !/^-?\d+(\.\d+)?$/.test(value)) continue
        const remaining = Number(value)
        if (!Number.isFinite(remaining)) continue
        rows.push({
          resource: "balance",
          state: "known",
          unit: "currency",
          currency: info.currency,
          meter,
          remaining,
          window,
        })
      }
    }
    return rows
  },
}
