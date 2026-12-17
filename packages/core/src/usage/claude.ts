export * as ClaudeUsage from "./claude.js"

import { createHash } from "node:crypto"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Clock, Effect, Option, Schema } from "effect"
import type { ClaudeIO } from "../plugin/provider/claude-agent/claude/io.js"
import type { UsageRegistry } from "./registry.js"

type Reading = UsageLimits.Measurement

export const read = Effect.fn("ClaudeUsage.read")(function* (
  entry: UsageRegistry.Entry,
  injected?: ClaudeIO.Interface,
  timeoutMs = 10_000,
) {
  const id = entry.connection.id
  const failed = (error: NonNullable<Reading["error"]>) =>
    Clock.currentTimeMillis.pipe(
      Effect.map((observedAt): Reading[] => [
        {
          source: "official",
          resource: "access",
          unit: "status",
          scope: { type: "connection", id },
          window: { type: "unknown" },
          state: error === "auth" || error === "permission" ? "denied" : "unavailable",
          error,
          observedAt,
          freshUntil: observedAt + 60_000,
        },
      ]),
    )
  if (entry.connection.needsAuth) return yield* failed("auth")
  const { ClaudeIO } = yield* Effect.promise(() => import("../plugin/provider/claude-agent/claude/io.js"))
  const io = injected ?? ClaudeIO.real
  const env = io.env()
  if (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN || env.ANTHROPIC_BASE_URL || env.ANTHROPIC_CUSTOM_HEADERS)
    return []
  const executable = io.which()
  if (!executable) return yield* failed("unavailable")
  const { ClaudeProbe } = yield* Effect.promise(() => import("../plugin/provider/claude-agent/claude/probe.js"))
  const { ClaudeQueryOptions } = yield* Effect.promise(
    () => import("../plugin/provider/claude-agent/claude/query-options.js"),
  )
  const config = entry.route.model ?? entry.route.provider
  const connection = ClaudeQueryOptions.withoutDefaultFolder(
    ClaudeQueryOptions.connectionEnv({
      settings: entry.route.folder ? { ...config?.settings, configDir: entry.route.folder } : config?.settings,
    }),
    io,
  )
  return yield* ClaudeProbe.usage(ClaudeQueryOptions.base({ executable, io, connection })).pipe(
    Effect.flatMap((result) =>
      Effect.gen(function* () {
        if ("error" in result && result.error) return yield* failed(result.error)
        if (result.rate_limits_available === false) return yield* failed("permission")
        const rows = control(id, result, yield* Clock.currentTimeMillis)
        if (!rows.length) return yield* failed("invalid")
        const plan = ["Pro", "Max", "Ultra", "Team", "Enterprise"].find(
          (item) => item.toLowerCase() === result.subscription?.toLowerCase(),
        )
        return rows.map((row) => ({ ...row, plan }))
      }),
    ),
    Effect.timeoutOrElse({ duration: timeoutMs, orElse: () => failed("timeout") }),
    Effect.catch(() => failed("unavailable")),
  )
})

const windows = [
  "five_hour",
  "seven_day",
  "seven_day_opus",
  "seven_day_sonnet",
  "seven_day_oauth_apps",
  "seven_day_overage_included",
]
const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const percent = Schema.is(Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100 })))
const fraction = Schema.is(Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 })))
const epoch = Schema.is(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 8_640_000_000_000 })))
const date = Schema.decodeUnknownOption(Schema.DateTimeUtcFromString)

function scope(id: string, name: string): Reading["scope"] {
  if (name === "five_hour" || name === "seven_day") return { type: "connection", id }
  const hash = createHash("sha256").update(id).update(name).digest("hex")
  const family = (["Opus", "Sonnet", "Fable"] as const).find((item) => name === `seven_day_${item.toLowerCase()}`)
  return { type: "group", id: hash, family }
}

function quota(id: string, name: string, now: number, used: number, source: "sdk" | "official", end?: number): Reading {
  const durationMs = (name === "five_hour" ? 5 : 168) * 3_600_000
  return {
    scope: scope(id, name),
    resource: "quota",
    unit: "percent",
    source,
    observedAt: now,
    successfulAt: now,
    state: "known",
    used,
    remaining: 100 - used,
    limit: 100,
    window: end === undefined ? { type: "period", durationMs } : { type: "fixed", start: end - durationMs, end },
    resetsAt: end,
    freshUntil: Math.min(now + 300_000, end ?? Infinity),
  }
}

// SDKControlGetUsageResponse uses percentages and ISO dates, unlike rate_limit_event.
export function control(id: string, input: unknown, now: number): Reading[] {
  if (!object(input) || input.rate_limits_available !== true || !object(input.rate_limits)) return []
  const limits = input.rate_limits
  const rows: Reading[] = []
  function add(name: string, value: unknown) {
    if (!object(value) || !percent(value.utilization)) return
    const reset =
      typeof value.resets_at === "string" && /^\d{4}-\d\d-\d\dT.+(?:Z|[+-]\d\d:\d\d)$/.test(value.resets_at)
        ? Option.getOrUndefined(date(value.resets_at))?.epochMilliseconds
        : undefined
    rows.push(quota(id, name, now, value.utilization, "official", reset))
  }
  for (const name of windows) add(name, limits[name])
  if (Array.isArray(limits.model_scoped)) {
    for (const item of limits.model_scoped.slice(0, 64)) {
      if (!object(item) || typeof item.display_name !== "string" || !item.display_name.trim()) continue
      const name = item.display_name.trim().toLowerCase()
      if (rows.some((row) => row.scope.id === scope(id, `seven_day_${name}`).id)) continue
      add(`seven_day_${name}`, item)
    }
  }
  const extra = limits.extra_usage
  if (object(extra) && extra.is_enabled === true) {
    const limit = extra.monthly_limit
    const used = extra.used_credits
    // SDKUsageReport.extra_usage amounts are in minor units. A missing currency still allows a ratio.
    const currency = typeof extra.currency === "string" ? extra.currency.toUpperCase() : undefined
    const amounts =
      typeof used === "number" &&
      Number.isSafeInteger(used) &&
      used >= 0 &&
      typeof limit === "number" &&
      Number.isSafeInteger(limit) &&
      limit >= 0
    if (amounts && currency && Intl.supportedValuesOf("currency").includes(currency)) {
      const digits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
        .maximumFractionDigits
      const scale = 10 ** digits!
      rows.push({
        ...quota(id, "overage", now, 0, "official"),
        resource: "budget",
        meter: "monthly",
        window: { type: "unknown" },
        unit: "currency",
        currency,
        used: used / scale,
        limit: limit / scale,
        remaining: Math.max(0, limit - used) / scale,
      })
      return rows
    }
    const utilization = amounts && limit > 0 ? (100 * used) / limit : extra.utilization
    if (!percent(utilization)) return rows
    rows.push({
      ...quota(id, "overage", now, utilization, "official"),
      resource: "budget",
      meter: "monthly",
      window: { type: "unknown" },
    })
  }
  return rows
}

export function event(id: string, input: unknown, now: number): Reading[] {
  if (!object(input) || !["allowed", "allowed_warning", "rejected"].some((value) => input.status === value)) return []
  const rows: Reading[] = []
  const unified = object(input.unifiedWindows) ? input.unifiedWindows : {}
  for (const name of windows) {
    const child = unified[name]
    const value =
      object(child) && fraction(child.utilization) ? child : input.rateLimitType === name ? input : undefined
    if (!value || !fraction(value.utilization)) continue
    const end = epoch(value.resetsAt) ? value.resetsAt * 1000 : undefined
    rows.push(quota(id, name, now, value.utilization * 100, "sdk", end))
  }
  const overage = input.rateLimitType === "overage"
  const group =
    input.limitScope === "group_pool" || input.limitScope === "service" || input.limitScope === "channel"
      ? input.limitScope
      : undefined
  const reset = overage ? (input.overageResetsAt ?? input.resetsAt) : input.resetsAt
  const end = epoch(reset) ? reset * 1000 : undefined
  if (overage && fraction(input.utilization)) {
    rows.push({
      ...quota(id, group ?? "overage", now, input.utilization * 100, "sdk", end),
      resource: "budget",
      window: { type: "unknown" },
      blocked: input.overageStatus === "rejected",
    })
  }
  if (input.status !== "rejected") return rows
  const payment =
    input.errorCode === "credits_required" || (overage && input.overageDisabledReason === "out_of_credits")
  const retryAt = payment ? undefined : end
  rows.push({
    source: "sdk",
    scope: scope(
      id,
      group ??
        (typeof input.rateLimitType === "string" && (windows.includes(input.rateLimitType) || overage)
          ? input.rateLimitType
          : "five_hour"),
    ),
    resource: "access",
    unit: "status",
    window: { type: "unknown" },
    observedAt: now,
    state: "unavailable",
    error: payment ? "payment" : "limited",
    retryAt,
    freshUntil: retryAt ?? now + 60_000,
  })
  return rows
}
