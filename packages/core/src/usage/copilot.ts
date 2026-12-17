export * as CopilotUsage from "./copilot.js"

import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Schema } from "effect"
import type { UsageSource } from "./source.js"
import type { UsageRegistry } from "./registry.js"

type Metric = UsageSource.Metric
type Meter = NonNullable<Metric["meter"]>
const hosts = ["api", "api.individual", "api.business", "api.enterprise"].map(
  (host) => `https://${host}.githubcopilot.com`,
)
export const source: UsageSource.Adapter = {
  recovery: true,
  provider: "github-copilot",
  packages: [
    "@opencode/ai/providers/openai/responses",
    "@opencode/ai/providers/openai-compatible",
    "@opencode/ai/providers/openai-compatible-responses",
    "@opencode/ai/providers/anthropic",
  ],
  bases: hosts.flatMap((host) => [host, `${host}/v1`]),
  auth: ["device"],
  endpoint: "https://api.github.com/copilot_internal/user",
  accepts: ({ credential }) => {
    if (credential?.type !== "oauth" || !credential.refresh || credential.metadata?.enterpriseUrl !== undefined)
      return false
    const url = credential.metadata?.apiEndpoint
    return url === undefined || (typeof url === "string" && hosts.includes(url.replace(/\/+$/, "")))
  },
  headers: (token, entry) => {
    const credential = entry.route.credential
    return {
      authorization: `Bearer ${credential?.type === "oauth" ? credential.refresh : token}`,
      accept: "application/json",
      "user-agent": "Codeberth",
      "x-github-api-version": "2025-04-01",
    }
  },
  decode,
}

const environment: UsageSource.Adapter = {
  ...source,
  auth: "key",
  accepts: ({ connection, credential }) =>
    connection?.type === "env" &&
    connection.name === "COPILOT_GITHUB_TOKEN" &&
    credential?.type === "key" &&
    credential.metadata?.enterpriseUrl === undefined,
}

export function forRoute(route: UsageRegistry.Route): UsageSource.Adapter {
  const auth = route.credential
  if (route.integrationID === "github-copilot" && auth?.type === "key") return environment
  const tenant = auth?.metadata?.enterpriseUrl
  if (route.integrationID !== "github-copilot" || auth?.type !== "oauth" || typeof tenant !== "string") return source
  // Only device-login metadata establishes the tenant. Model endpoints cannot select the OAuth issuer.
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.ghe\.com$/i.test(tenant)) return source
  const api = `https://copilot-api.${tenant}`
  return {
    ...source,
    bases: [...source.bases, api, `${api}/v1`],
    endpoint: `https://api.${tenant}/copilot_internal/user`,
    accepts: ({ credential }) =>
      credential?.type === "oauth" && !!credential.refresh && credential.metadata?.enterpriseUrl === tenant,
  }
}

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const plans = new Map([
  ["individual", "Pro"],
  ["individual_pro", "Pro+"],
  ["individual_max", "Max"],
  ["individual_edu", "Education"],
  ["business", "Business"],
  ["enterprise", "Enterprise"],
])

function amount(input: unknown) {
  const value = typeof input === "string" && /^\d+(\.\d+)?$/.test(input) ? Number(input) : input
  if (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER)
    return value
}

function reset(input: unknown) {
  // A calendar date alone does not establish a reset instant or time zone.
  if (typeof input !== "string" || !/^\d{4}-\d\d-\d\dT.+(?:Z|[+-]\d\d:\d\d)$/.test(input)) return
  return amount(Date.parse(input))
}

function base(meter: Meter, resetsAt?: number) {
  const window: UsageLimits.Window =
    meter === "weekly" ? { type: "period", durationMs: 604800000 } : { type: "unknown" }
  return { meter, resetsAt, window, resource: "quota", state: "known" } as const
}

export function decode(body: unknown): Metric[] {
  if (!object(body)) return []
  if (body.chat_enabled === false)
    return [{ resource: "access", unit: "status", state: "denied", error: "permission", window: { type: "unknown" } }]
  const plan =
    body.access_type_sku === "free_limited_copilot"
      ? "Free"
      : typeof body.copilot_plan === "string"
        ? plans.get(body.copilot_plan)
        : undefined
  const next = reset(body.quota_reset_date_utc) ?? reset(body.quota_reset_date) ?? reset(body.limited_user_reset_date)
  const snapshots = object(body.quota_snapshots) ? body.quota_snapshots : {}
  const rows: Metric[] = []
  for (const meter of ["chat", "completions", "premium"] as const) {
    const snapshot =
      meter === "premium" ? (snapshots.premium_models ?? snapshots.premium_interactions) : snapshots[meter]
    if (!object(snapshot)) {
      if (meter === "premium" || !object(body.monthly_quotas) || !object(body.limited_user_quotas)) continue
      const limit = amount(body.monthly_quotas[meter])
      const remaining = amount(body.limited_user_quotas[meter])
      if (limit !== undefined && remaining !== undefined)
        rows.push({ ...base(meter, next), plan, unit: "requests", limit, remaining })
      continue
    }
    const common = { ...base(meter, reset(snapshot.quota_reset_at) ?? reset(snapshot.reset_date) ?? next), plan }
    const credits = body.token_based_billing === true && meter !== "completions"
    const unit = credits
      ? "credits"
      : body.token_based_billing === false || meter === "completions"
        ? "requests"
        : undefined
    const unlimited = snapshot.unlimited === true || snapshot.entitlement === -1 || snapshot.entitlement === "-1"
    const limit = amount(snapshot.entitlement)
    const remaining = amount(credits ? snapshot.quota_remaining : snapshot.remaining)
    const percent = amount(snapshot.percent_remaining)
    // Per-user unlimited does not prove availability of the organization's shared allowance.
    if (unlimited) {
      if (snapshot.has_quota === false) {
        rows.push({ ...common, resource: "access", unit: "status", state: "unavailable", error: "limited" })
        continue
      }
      rows.push({ ...common, unit: unit ?? "status", state: "unlimited" })
      const used = amount(snapshot.credits_used)
      if (credits && used !== undefined) rows.push({ ...common, resource: "spend", unit: "credits", used })
      continue
    }
    if (limit === 0) continue
    if (unit && (remaining !== undefined || limit !== undefined)) rows.push({ ...common, unit, remaining, limit })
    if (percent !== undefined && percent <= 100)
      rows.push({ ...common, unit: "percent", remaining: percent, limit: 100 })
    const overage = amount(snapshot.overage_count)
    if (meter === "premium" && unit && overage !== undefined && snapshot.overage_permitted === true)
      rows.push({ ...common, resource: "spend", meter: "overage", unit, used: overage })
  }
  return rows
}

export function headers(id: string, input: Readonly<Record<string, string>>, now: number): UsageLimits.Measurement[] {
  const values = {
    chat: input["x-quota-snapshot-chat"],
    premium: input["x-quota-snapshot-premium_models"] ?? input["x-quota-snapshot-premium_interactions"],
    session: input["x-usage-ratelimit-session"],
    weekly: input["x-usage-ratelimit-weekly"],
  }
  const rows: UsageLimits.Measurement[] = []
  for (const meter of ["chat", "premium", "session", "weekly"] as const) {
    const text = values[meter]
    if (!text) continue
    const params = new URLSearchParams(text)
    const remaining = amount(params.get("rem"))
    const unlimited = params.get("ent") === "-1"
    if (!unlimited && (remaining === undefined || remaining > 100)) continue
    const resetsAt = reset(params.get("rst"))
    rows.push({
      ...base(meter, resetsAt),
      source: "header",
      scope: { type: "connection", id },
      observedAt: now,
      successfulAt: now,
      freshUntil: Math.min(now + 60000, resetsAt ?? Infinity),
      ...(unlimited ? { state: "unlimited", unit: "status" } : { unit: "percent", limit: 100, remaining }),
    })
  }
  return rows
}
