export * as GeminiUsage from "./gemini.js"
export { plan } from "../quota/google.js"

import type { Model } from "@opencode/schema/model"
import { Money } from "@opencode/schema/money"
import type { UsageRegistry } from "./registry.js"

export function developer(route: UsageRegistry.Route) {
  const model = route.model
  const api = model?.package ?? route.provider?.package
  const url = model?.settings?.baseURL ?? route.provider?.settings?.baseURL
  return (
    route.integrationID === "google" &&
    route.provider?.id === "google" &&
    (api === "@opencode/ai/providers/google/interactions" || api === "@opencode/ai/providers/google") &&
    (url === undefined || url === "https://generativelanguage.googleapis.com/v1beta")
  )
}

// https://ai.google.dev/gemini-api/docs/caching — Gemini 4, effective 2027-01-12.
export function rates(costs: Model.Info["cost"], model: string, started: number, write?: number) {
  if (!model.startsWith("gemini-4-") || started < Date.UTC(2027, 0, 12)) return costs
  // An absent write counter leaves the billable split unknown, even when reads are known.
  if (write === undefined) return []
  return costs.map((cost) => ({
    ...cost,
    cache: {
      read: Money.USDPerMillionTokens.make(cost.input * 0.05),
      write: Money.USDPerMillionTokens.make(cost.input * 1.25),
    },
  }))
}
