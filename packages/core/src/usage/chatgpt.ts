export * as ChatGPTUsage from "./chatgpt.js"

import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Hash } from "@opencode/util/hash"
import { Schema } from "effect"
import type { UsageSource } from "./source.js"

type Metric = UsageSource.Metric
type Scope = UsageLimits.Measurement["scope"]
const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const plans = new Map([
  ["free", "Free"],
  ["go", "Go"],
  ["plus", "Plus"],
  ["pro", "Pro"],
  ["prolite", "Pro Lite"],
  ["promax", "Pro Max"],
  ["pro_lite", "Pro Lite"],
  ["pro_max", "Pro Max"],
  ["team", "Business"],
  ["business", "Business"],
  ["enterprise", "Enterprise"],
  ["ent26", "Enterprise"],
  ["enterprise_cbp_automation", "Enterprise"],
  ["enterprise_cbp_usage_based", "Enterprise"],
  ["edu", "Edu"],
  ["education", "Edu"],
  ["edu_plus", "Edu Plus"],
  ["edu_pro", "Edu Pro"],
  ["sci", "Sci"],
  ["sci_plus", "Sci Plus"],
  ["hc_consumption", "Healthcare"],
  ["law", "Law"],
  ["fin_serv", "Financial Services"],
  ["self_serve_business_pro_lite", "Business"],
  ["self_serve_business_usage_based", "Business"],
])

function amount(input: unknown) {
  const value = typeof input === "string" && /^\d+(\.\d+)?$/.test(input) ? Number(input) : input
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value
}

function seconds(input: unknown) {
  if (typeof input === "number" && Number.isSafeInteger(input) && input > 0 && input <= 8_640_000_000_000)
    return input * 1000
}

// Meter names are provider data, not public labels. Keep independently metered features distinct
// without reflecting untrusted account metadata or guessing which model shares the allowance.
function group(id: string, name: string): Scope {
  const key = name.trim().toLowerCase().replaceAll("-", "_")
  return { type: "group", id: Hash.sha256(`${id}:${key}`) }
}

function windows(value: unknown, scope: Scope, now: number, event = false): Metric[] {
  if (!object(value)) return []
  const result: Metric[] = []
  for (const slot of ["primary", "secondary"] as const) {
    const item = value[event ? slot : `${slot}_window`]
    if (!object(item)) continue
    const used = amount(item.used_percent)
    if (used === undefined || used > 100) continue
    const durationMs =
      event && typeof item.window_minutes === "number"
        ? seconds(item.window_minutes * 60)
        : seconds(item.limit_window_seconds)
    const after = seconds(item.reset_after_seconds)
    const resetsAt =
      seconds(item.reset_at) ??
      (item.reset_after_seconds === 0 ? now : after && now + after <= 8.64e15 ? now + after : undefined)
    result.push({
      resource: "quota",
      slot,
      scope,
      unit: "percent",
      state: "known",
      used,
      remaining: 100 - used,
      limit: 100,
      window: durationMs ? { type: "period", durationMs } : { type: "unknown" },
      resetsAt,
    })
  }
  if (typeof value.allowed === "boolean" || typeof value.limit_reached === "boolean")
    result.push({
      resource: "access",
      unit: "status",
      state: "known",
      window: { type: "instant" },
      scope,
      blocked: value.allowed === false || value.limit_reached === true,
    })
  return result
}

function credits(value: unknown, scope: Scope): Metric[] {
  if (!object(value)) return []
  const remaining = value.unlimited === true ? undefined : amount(value.balance)
  if (remaining === undefined && value.unlimited !== true && typeof value.has_credits !== "boolean") return []
  return [
    {
      resource: "balance",
      unit: "credits",
      scope,
      remaining,
      window: { type: "instant" },
      state: value.unlimited === true ? "unlimited" : remaining === undefined ? "unknown" : "known",
      blocked: typeof value.has_credits === "boolean" && value.unlimited !== true ? !value.has_credits : undefined,
    },
  ]
}

function observed(metrics: Metric[], source: "header" | "sdk", now: number, scope: Scope) {
  return metrics.map(
    (item): UsageLimits.Measurement => ({
      ...item,
      scope: item.scope ?? scope,
      source,
      observedAt: now,
      successfulAt: now,
      freshUntil: Math.min(now + 300_000, item.resetsAt ?? Infinity),
    }),
  )
}

export function notification(id: string, value: unknown, now: number) {
  if (!object(value) || value.type !== "codex.rate_limits") return []
  const name = value.metered_limit_name ?? value.limit_name
  const own = { type: "connection", id } as const
  const scope = typeof name === "string" && name && name !== "codex" ? group(id, name) : own
  const plan = typeof value.plan_type === "string" ? plans.get(value.plan_type) : undefined
  const metrics = [...windows(value.rate_limits, scope, now, true), ...credits(value.credits, own)]
  return observed(
    metrics.map((item) => ({ ...item, plan })),
    "sdk",
    now,
    own,
  )
}

export function headers(id: string, input: Readonly<Record<string, string>>, now: number) {
  const own = { type: "connection", id } as const
  const bool = (value: string | undefined) => {
    if (value === "1" || value?.toLowerCase() === "true") return true
    if (value === "0" || value?.toLowerCase() === "false") return false
  }
  const metrics = credits(
    {
      unlimited: bool(input["x-codex-credits-unlimited"]),
      has_credits: bool(input["x-codex-credits-has-credits"]),
      balance: input["x-codex-credits-balance"],
    },
    own,
  )
  const names = new Set<string>()
  for (const key of Object.keys(input)) {
    const name = /^x-([a-z0-9_-]{1,80})-(primary|secondary)-used-percent$/.exec(key)?.[1]
    if (name) names.add(name)
  }
  for (const name of names) {
    const read = (slot: string) => {
      const key = `x-${name}-${slot}`
      const used = amount(input[`${key}-used-percent`])
      const minutes = amount(input[`${key}-window-minutes`])
      const reset = amount(input[`${key}-reset-at`])
      // The service also sends all-zero placeholder windows.
      if (!used && !minutes && !reset) return
      return { used_percent: used, window_minutes: minutes, reset_at: reset }
    }
    metrics.push(
      ...windows(
        { primary: read("primary"), secondary: read("secondary") },
        name === "codex" ? own : group(id, name),
        now,
        true,
      ),
    )
  }
  return observed(metrics, "header", now, own)
}

function decode(body: unknown, now: number, connection: UsageLimits.Connection, account?: string) {
  if (!object(body) || (account && body.account_id != null && body.account_id !== account)) return []
  const scope = { type: "connection", id: connection.id } as const
  const metrics = [...windows(body.rate_limit, scope, now), ...credits(body.credits, scope)]
  if (body.code_review_rate_limit)
    metrics.push(...windows(body.code_review_rate_limit, group(scope.id, "code_review"), now))
  if (Array.isArray(body.additional_rate_limits)) {
    for (const item of body.additional_rate_limits.slice(0, 64)) {
      if (!object(item) || typeof item.metered_feature !== "string" || !item.metered_feature.trim()) continue
      metrics.push(...windows(item.rate_limit, group(scope.id, item.metered_feature), now))
    }
  }
  const bank = body.rate_limit_reset_credits
  if (object(bank)) {
    const count = amount(bank.available_count)
    if (count !== undefined && Number.isSafeInteger(count))
      metrics.push({
        resource: "resets",
        unit: "credits",
        state: "known",
        scope,
        remaining: count,
        window: { type: "instant" },
      })
  }
  const spend = body.spend_control
  if (object(spend)) {
    const individual = spend.individual_limit
    if (object(individual) && (individual.unit == null || individual.unit === "credit" || individual.unit === "usd")) {
      const limit = amount(individual.limit)
      const used = amount(individual.used)
      const remaining = amount(individual.remaining)
      if (limit !== undefined || used !== undefined || remaining !== undefined)
        metrics.push({
          resource: "budget",
          state: "known",
          scope,
          window: { type: "unknown" },
          ...(individual.unit === "usd"
            ? ({ unit: "currency", currency: "USD" } as const)
            : ({ unit: "credits" } as const)),
          limit,
          used,
          remaining,
          resetsAt: seconds(individual.reset_at),
          blocked: typeof spend.reached === "boolean" ? spend.reached : undefined,
        })
    }
  }
  const plan = typeof body.plan_type === "string" ? plans.get(body.plan_type) : undefined
  return plan ? metrics.map((item) => ({ ...item, plan })) : metrics
}

export const codexBase = "https://chatgpt.com/backend-api/codex"
export const apiBase = "https://api.openai.com/v1"

// openai/codex: codex-rs/backend-client/src/client/rate_limit_resets.rs (passive GET).
export const source: UsageSource.Adapter = {
  recovery: true,
  provider: "openai",
  packages: ["@opencode/ai/providers/openai/responses", "@opencode/ai/providers/openai"],
  auth: ["chatgpt-browser", "chatgpt-headless"],
  bases: [codexBase, apiBase],
  endpoint: "https://chatgpt.com/backend-api/wham/usage",
  headers: (token, entry) => {
    // The provider overlay belongs to the active login, which can differ from this one.
    const account = entry.route.credential?.metadata?.accountID
    return {
      authorization: `Bearer ${token}`,
      ...(typeof account === "string" && account ? { "chatgpt-account-id": account } : {}),
    }
  },
  decode,
}

// The count is authoritative even when this optional inventory is unavailable.
export const inventory: UsageSource.Adapter = {
  ...source,
  recovery: false,
  endpoint: "https://chatgpt.com/backend-api/wham/rate-limit-reset-credits",
  decode(body, now, _, account) {
    if (
      !object(body) ||
      !Array.isArray(body.credits) ||
      (account && body.account_id != null && body.account_id !== account)
    )
      return []
    const resetCredits = body.credits.flatMap<{ expiresAt?: number | null }>((credit) => {
      if (!object(credit) || credit.status !== "available") return []
      const expiry = credit.expires_at
      if (expiry === null) return [{ expiresAt: null }]
      const at = typeof expiry === "string" && /(?:Z|[+-]\d\d:\d\d)$/.test(expiry) ? Date.parse(expiry) : NaN
      if (!Number.isFinite(at)) return [{}]
      return at > now ? [{ expiresAt: at }] : []
    })
    const rank = (credit: (typeof resetCredits)[number]) =>
      credit.expiresAt === null ? Number.MAX_SAFE_INTEGER : (credit.expiresAt ?? Infinity)
    resetCredits.sort((a, b) => rank(a) - rank(b))
    return [
      {
        resource: "resets",
        unit: "credits",
        state: "known",
        window: { type: "instant" },
        resetCredits: resetCredits.slice(0, 100),
      },
    ]
  },
}
