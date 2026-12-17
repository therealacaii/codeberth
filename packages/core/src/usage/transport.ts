export * as UsageTransport from "./transport.js"

import type { AIError, HttpMiddleware } from "@opencode/ai/effect"
import type { Model } from "@opencode/schema/model"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Context, type Effect } from "effect"
import { ClaudeUsage } from "./claude.js"
import { AsyncLocalStorage } from "node:async_hooks"
import { createHash } from "node:crypto"

type Headers = Readonly<Record<string, string>>
type Reading = UsageLimits.Measurement
type Target = { id: string; modelID: Model.ID }

// AI SDK providers may use the SDK fetch bridge or their own non-HTTP transport.
export interface Observer {
  accounts?: () => AccountObserver
  preflight: Effect.Effect<void, AIError>
  http: HttpMiddleware
  sdk: (info: unknown) => Effect.Effect<void>
  opened: (headers?: Headers) => Effect.Effect<void>
  failed: (error: unknown) => Effect.Effect<void>
}
export interface AccountObserver {
  select: (folder: string) => Effect.Effect<void, AIError>
  rejected: (info: unknown, status?: number) => Effect.Effect<void>
}
// The built-in Claude SDK starts its own Effect runtime inside doStream.
export const accounts = new AsyncLocalStorage<() => AccountObserver>()
export const Current = Context.Reference<Observer | undefined>("@opencode/UsageTransport/Current", {
  defaultValue: () => undefined,
})

function quantity(value: string | undefined) {
  if (!value || !/^\d+$/.test(value)) return
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) ? parsed : undefined
}

function after(now: number, ms: number) {
  const time = now + Math.ceil(ms)
  return ms >= 0 && Number.isSafeInteger(time) && time < 8.64e15 ? time : undefined
}

export function retryAt(headers: Headers, now: number) {
  const ms = quantity(headers["retry-after-ms"])
  if (ms !== undefined && after(now, ms) !== undefined) return after(now, ms)
  const value = headers["retry-after"]?.trim()
  if (!value) return
  if (/^\d+(?:\.\d+)?$/.test(value)) return after(now, Number(value) * 1000)
  if (!/^[A-Za-z]{3}, .+ GMT$/.test(value)) return
  const date = Date.parse(value)
  if (Number.isFinite(date)) return Math.max(date, now)
}

function duration(value: string | undefined, now: number) {
  if (!value || value.length > 64) return
  const match = /^(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?(?:(\d+)ms)?$/.exec(value)
  if (!match) return
  const [, days, hours, minutes, seconds, millis] = match
  return after(
    now,
    Number(days ?? 0) * 86400000 +
      Number(hours ?? 0) * 3600000 +
      Number(minutes ?? 0) * 60000 +
      Number(seconds ?? 0) * 1000 +
      Number(millis ?? 0),
  )
}

function iso(value: string | undefined) {
  if (!value || !/^\d{4}-\d\d-\d\dT.+(?:Z|[+-]\d\d:\d\d)$/.test(value)) return
  const date = Date.parse(value)
  if (Number.isFinite(date)) return date
}

export function failure(status: number): Reading["error"] {
  if (status === 401) return "auth"
  if (status === 403) return "permission"
  if (status === 402) return "payment"
  if (status === 429) return "limited"
  if (status === 408 || status === 504) return "timeout"
  if (status === 503 || status === 529) return "overloaded"
  if (status >= 500) return "unavailable"
}

export function failed(
  target: Target,
  error: AIError,
  now: number,
  received: boolean,
  reason?: Reading["error"],
): Reading[] {
  const kind = error.details.kind
  const network = kind === "network" || kind === "timeout"
  if (!reason && !network && kind !== "quota-exceeded" && kind !== "rate-limit") return []
  const retry =
    error.retryAfterMs === undefined || reason === "permission" || reason === "payment"
      ? undefined
      : after(now, error.retryAfterMs)
  return [
    {
      resource: "access",
      unit: "status",
      source: network ? "local" : received ? "header" : "sdk",
      state: reason === "permission" ? "denied" : "unavailable",
      scope: { type: "model", ...target },
      window: { type: "unknown" },
      error:
        reason ??
        (kind === "network"
          ? "offline"
          : kind === "timeout"
            ? "timeout"
            : kind === "quota-exceeded"
              ? error.code === "enforced_spend_limit_reached"
                ? "spend"
                : "payment"
              : "limited"),
      observedAt: now,
      freshUntil: retry ?? now + 60_000,
      retryAt: retry,
    },
  ]
}

/** Compatible gateways can return the same field names with different periods. */
export function vendor(integration: string, url?: string) {
  if (integration === "chutes" && url?.startsWith("https://llm.chutes.ai/v1/")) return "chutes" as const
  if (
    (integration === "cloudflare-workers-ai" || integration === "cloudflare-ai-gateway") &&
    url &&
    /^https:\/\/api\.cloudflare\.com\/client\/v4\/accounts\/[\w-]+\/ai\/(?:v1|run)\//.test(url)
  )
    return "cloudflare" as const
  if (
    integration === "amazon-bedrock" &&
    url &&
    /^https:\/\/bedrock-runtime\.[a-z0-9-]+\.amazonaws\.com(?:\.cn)?\/model\//.test(url)
  )
    return "bedrock" as const
  if (
    integration === "azure" &&
    url &&
    /^https:\/\/[a-z0-9-]+\.openai\.azure\.com\/openai\/(?:v1|deployments\/[^/]+)\//i.test(url)
  )
    return "azure" as const
  if (integration === "fireworks-ai" && url && /^https:\/\/(?:us\.)?api\.fireworks\.ai\/inference\/v1\//.test(url))
    return "fireworks" as const
  if (integration === "groq" && url?.startsWith("https://api.groq.com/openai/v1/")) return "groq" as const
  if (integration === "mistral" && url?.startsWith("https://api.mistral.ai/v1/")) return "mistral" as const
  if (integration === "cerebras" && url?.startsWith("https://api.cerebras.ai/v1/")) return "cerebras" as const
}

export function cerebras(error: AIError): Pick<Reading, "window" | "meter"> | undefined {
  if (error.status !== 429) return
  const label = /\b(uncached|total)\s+(?:tpm|tokens per minute)\b/i.exec(error.message)?.[1]?.toLowerCase()
  if (!label && error.code !== "token_quota_exceeded") return
  const minute = label || /\b(?:tpm|tokens per minute)\b/i.test(error.message)
  return {
    meter: label === "uncached" ? "uncachedInput" : label === "total" ? "totalTokens" : undefined,
    window: minute ? { type: "period", durationMs: 60000 } : { type: "unknown" },
  }
}

/** Called on the raw response, before classification and without touching its body. */
export function response(
  target: Target,
  status: number,
  headers: Headers,
  now: number,
  provider?: ReturnType<typeof vendor>,
): Reading[] {
  const base = {
    scope: { type: "model", ...target },
    source: "header",
    observedAt: now,
    window: { type: "unknown" },
  } as const
  const result: Reading[] = []
  const error = failure(status)
  const retry = error === "limited" || error === "overloaded" ? retryAt(headers, now) : undefined
  if (error)
    result.push({
      ...base,
      resource: "access",
      unit: "status",
      state: status === 401 || status === 403 ? "denied" : "unavailable",
      error,
      retryAt: retry,
      freshUntil: retry ?? now + 60_000,
    })
  const add = (
    resource: "requests" | "tokens" | "input" | "output",
    limit?: number,
    remaining?: number,
    resetsAt?: number,
    seconds?: number,
    scope: Reading["scope"] = base.scope,
    metadata?: Pick<Reading, "tier" | "roundedRemaining" | "meter">,
  ) => {
    if (limit === undefined && remaining === undefined) return
    result.push({
      ...base,
      ...metadata,
      scope,
      resource,
      unit: resource === "requests" ? "requests" : "tokens",
      window:
        seconds && Number.isSafeInteger(seconds * 1000) ? { type: "period", durationMs: seconds * 1000 } : base.window,
      state: "known",
      limit,
      remaining,
      resetsAt,
      successfulAt: now,
      freshUntil: Math.min(now + 60_000, resetsAt ?? Infinity),
    })
  }
  if (provider === "chutes") {
    const limit = quantity(headers["x-chutes-quota-total"])
    const used = quantity(headers["x-chutes-quota-used"])
    const remaining = quantity(headers["x-chutes-quota-remaining"])
    // Chutes truncates weighted invocation counts independently for each header.
    if (limit !== undefined || used !== undefined || remaining !== undefined)
      result.push({
        ...base,
        resource: "quota",
        unit: "credits",
        state: "known",
        limit,
        used,
        remaining,
        roundedRemaining: remaining !== undefined,
        window: { type: "period", durationMs: 86_400_000 },
        successfulAt: now,
        freshUntil: now + 60_000,
      })
  }
  if (provider === "fireworks") {
    for (const [suffix, resource, meter] of [
      ["prompt", "input", undefined],
      ["uncached-prompt", "input", "uncachedInput"],
      ["cache-adjusted-prompt", "input", "adjustedInput"],
      ["generated", "output", undefined],
    ] as const) {
      const limit = quantity(headers[`x-ratelimit-limit-tokens-${suffix}`])
      add(resource, limit, undefined, undefined, 60, base.scope, { meter })
    }
  }
  if (provider === "mistral")
    add(
      "requests",
      quantity(headers["x-ratelimit-limit-req-minute"]),
      quantity(headers["x-ratelimit-remaining-req-minute"]),
      undefined,
      60,
    )
  for (const resource of ["requests", "tokens", "project-tokens"] as const) {
    add(
      resource === "project-tokens" ? "tokens" : resource,
      quantity(headers[`x-ratelimit-limit-${resource}`]),
      quantity(headers[`x-ratelimit-remaining-${resource}`]),
      duration(headers[`x-ratelimit-reset-${resource}`], now),
      resource === "project-tokens"
        ? undefined
        : provider === "azure"
          ? 60
          : provider === "groq"
            ? resource === "requests"
              ? 86400
              : 60
            : undefined,
      resource === "project-tokens" ? { type: "project", ...target } : base.scope,
    )
  }
  for (const resource of ["requests", "tokens", "input", "output"] as const) {
    const name = resource === "input" || resource === "output" ? `${resource}-tokens` : resource
    const key = `anthropic-ratelimit-${name}`
    add(
      resource,
      quantity(headers[`${key}-limit`]),
      quantity(headers[`${key}-remaining`]),
      iso(headers[`${key}-reset`]),
      undefined,
      base.scope,
      resource === "requests" ? undefined : { roundedRemaining: true },
    )
  }
  for (const resource of ["input", "output"] as const) {
    const key = `anthropic-priority-${resource}-tokens`
    add(
      resource,
      quantity(headers[`${key}-limit`]),
      quantity(headers[`${key}-remaining`]),
      iso(headers[`${key}-reset`]),
      undefined,
      base.scope,
      { tier: "Priority Tier", roundedRemaining: true },
    )
  }
  // Only an explicit quota unit identifies what an RFC-style policy counts.
  const policy = headers["ratelimit-policy"]
  const statusField = headers.ratelimit
  if ((policy && statusField) || (provider === "cloudflare" && (policy || statusField))) {
    const parse = (header?: string) =>
      new Map(
        (header ?? "").split(",").map((value) => {
          const [name, ...pairs] = value
            .trim()
            .split(";")
            .map((part) => part.trim())
          return [name, Object.fromEntries(pairs.map((pair) => pair.split("=")))] as const
        }),
      )
    const statuses = parse(statusField)
    const policies = parse(policy)
    for (const name of new Set([...policies.keys(), ...statuses.keys()])) {
      if (!/^"[\w.-]+"$/.test(name)) continue
      const values = statuses.get(name)
      const fields = policies.get(name)
      if (provider !== "cloudflare" && (!values || !fields)) continue
      const unit = fields?.qu ?? (provider === "cloudflare" ? '"requests"' : undefined)
      if (unit !== '"requests"' && unit !== '"tokens"') continue
      const reset = quantity(values?.t)
      add(
        unit === '"requests"' ? "requests" : "tokens",
        quantity(fields?.q),
        quantity(values?.r),
        reset === undefined ? undefined : after(now, reset * 1000),
        quantity(fields?.w),
        provider === "cloudflare"
          ? {
              type: "group",
              id: createHash("sha256")
                .update(JSON.stringify([target.id, name]))
                .digest("hex"),
            }
          : base.scope,
      )
    }
  }
  return result
}

export const claude = ClaudeUsage.event
