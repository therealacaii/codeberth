export * as LocalAIUsage from "./localai.js"

import { Model } from "@opencode/schema/model"
import { Option, Schema } from "effect"
import type { UsageSource } from "./source.js"

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const count = Schema.is(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))
const model = Schema.decodeUnknownOption(Model.ID)

// LocalAI core/http/auth/quota.go: named day windows or Go duration strings.
function duration(value: unknown) {
  if (typeof value !== "string") return
  const days = /^(1|7|30)d$/.exec(value)
  if (days) return Number(days[1]) * 86_400_000
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value)
  if (!match) return
  const ms = (Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0)) * 1000
  if (Number.isSafeInteger(ms) && ms > 0) return ms
}

export function source(host: "localhost" | "127.0.0.1"): UsageSource.Adapter {
  const base = `http://${host}:8080/v1`
  return {
    provider: "localai",
    packages: ["@opencode/ai/providers/openai-compatible"],
    bases: [base],
    auth: "key",
    endpoint: `http://${host}:8080/api/auth/quota`,
    accepts(route) {
      const settings = (route.model ?? route.provider)?.settings
      const key = route.credential?.type === "key" ? route.credential.key : settings?.apiKey
      // Shared legacy keys have no user quotas. Never probe an implicit server.
      return (
        (settings?.baseURL === base || settings?.baseURL === base + "/") &&
        typeof key === "string" &&
        /^lai-[a-f0-9]{64}$/.test(key)
      )
    },
    empty: (body) => object(body) && Array.isArray(body.quotas) && body.quotas.length === 0,
    decode(body, _, connection) {
      if (!object(body) || !Array.isArray(body.quotas)) return []
      const rows: UsageSource.Metric[] = []
      for (const rule of body.quotas) {
        if (!object(rule) || typeof rule.model !== "string") continue
        const durationMs = duration(rule.window)
        if (!durationMs) continue
        const id = connection.id
        const modelID = rule.model ? Option.getOrUndefined(model(rule.model)) : undefined
        if (rule.model && !modelID) continue
        const scope: UsageSource.Metric["scope"] = modelID ? { type: "model", id, modelID } : { type: "account", id }
        // The upstream resets_at is windowStart + duration (= now), not a future reset.
        for (const [resource, limit, used] of [
          ["requests", rule.max_requests, rule.current_requests],
          ["tokens", rule.max_total_tokens, rule.current_total_tokens],
        ] as const) {
          if (!count(limit) || !count(used)) continue
          rows.push({
            scope,
            resource,
            unit: resource,
            state: "known",
            window: { type: "rolling", durationMs },
            limit,
            used,
            remaining: Math.max(0, limit - used),
          })
        }
      }
      return rows
    },
  }
}
