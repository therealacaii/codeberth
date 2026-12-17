export * as AlibabaUsage from "./alibaba.js"

import type { AIError } from "@opencode/ai/effect"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import type { UsageRegistry } from "./registry.js"

const hosts = new Map([
  ["alibaba", "dashscope-intl.aliyuncs.com"],
  ["alibaba-cn", "dashscope.aliyuncs.com"],
  ["alibaba-coding-plan", "coding-intl.dashscope.aliyuncs.com"],
  ["alibaba-coding-plan-cn", "coding.dashscope.aliyuncs.com"],
  ["alibaba-token-plan", "token-plan.maas.qwencloudapi.com"],
  ["alibaba-token-plan-cn", "token-plan.maas.qianwenaiapi.com"],
])

export function origin(route: UsageRegistry.Route, base: unknown) {
  if (route.provider?.id !== String(route.integrationID) || typeof base !== "string") return
  const host = hosts.get(route.integrationID)
  if (!host) return
  const root = `https://${host}`
  const paths = route.integrationID.includes("coding-plan")
    ? ["/v1"]
    : ["/compatible-mode/v1", "/api/v1", "/apps/anthropic/v1"]
  if (paths.some((path) => base.replace(/\/$/, "") === root + path)) return root
}

export function failure(
  route: UsageRegistry.Route,
  error: AIError,
): Pick<UsageLimits.Measurement, "window" | "meter"> | undefined {
  if (error.status !== 403 && error.status !== 429) return
  if (!origin(route, route.model?.settings?.baseURL ?? route.provider?.settings?.baseURL)) return
  const window = { type: "unknown" as const }
  if (error.status === 403)
    return error.code === "AllocationQuota.FreeTierOnly" ? { window, meter: "freeModels" } : undefined
  if (route.integrationID.includes("coding-plan")) {
    const unit = /\b(hour|week|month|usage|concurrency) allocated quota exceeded\b/i
      .exec(error.message)?.[1]
      ?.toLowerCase()
    if (unit === "hour") return { window: { type: "rolling", durationMs: 18_000_000 } }
    if (unit === "week") return { window, meter: "weekly" }
    if (unit === "month") return { window, meter: "monthly" }
    if (unit) return { window }
  }
  // The same code covers exhausted monthly credits and a purchased usage pack.
  if (error.code === "insufficient_quota" && route.integrationID.includes("token-plan")) return { window }
  if (error.code === "Throttling.RateQuota" || error.code === "Throttling.AllocationQuota") return { window }
}
