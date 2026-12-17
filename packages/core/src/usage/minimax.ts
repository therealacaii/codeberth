export * as MiniMaxUsage from "./minimax.js"

import { Model } from "@opencode/schema/model"
import { Schema } from "effect"
import type { UsageRegistry } from "./registry.js"
import { UsageSource } from "./source.js"

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const millis = Schema.is(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))

function apiKey(route: UsageRegistry.Route) {
  const key = route.credential?.type === "key" ? route.credential.key : UsageSource.settingsKey(route, false)
  return typeof key === "string" && key.startsWith("sk-api-")
}

export function balance(region: "io" | "cn"): UsageSource.Adapter {
  const host = `https://api.minimax.${region}` as const
  const currency = region === "io" ? "USD" : "CNY"
  return {
    provider: region === "io" ? "minimax" : "minimax-cn",
    packages: ["@opencode/ai/providers/minimax/messages"],
    bases: [`${host}/anthropic/v1`],
    auth: "key",
    accepts: apiKey,
    envPath: "/messages",
    endpoint: `${host}/account/query_balance`,
    decode(body) {
      if (!object(body) || !object(body.base_resp)) return []
      if (body.base_resp.status_code !== 0) return denied(body.base_resp.status_code)
      if (body.currency !== undefined && body.currency !== currency) return []
      const rows: UsageSource.Metric[] = []
      for (const [field, meter] of [
        ["available_amount", "account"],
        ["cash_balance", "cash"],
        ["voucher_balance", "voucher"],
      ] as const) {
        const amount = body[field]
        if (typeof amount !== "string" || !/^-?\d+(\.\d+)?$/.test(amount)) continue
        const remaining = Number(amount)
        if (!Number.isFinite(remaining) || (meter === "voucher" && remaining < 0)) continue
        rows.push({
          resource: "balance",
          unit: "currency",
          currency,
          meter,
          remaining,
          state: "known",
          window: { type: "instant" },
        })
      }
      return rows
    },
  }
}

function denied(code: unknown): UsageSource.Metric[] {
  if (code === 1016 || code === 1004 || code === 1003)
    return [
      {
        resource: "access",
        unit: "status",
        window: { type: "unknown" },
        state: "denied",
        error: code === 1003 ? "permission" : "auth",
      },
    ]
  return []
}

// M Plan and Token Plan publish a single general pool, not one quota for each model.
export function decode(body: unknown, now: number, connection?: { id: string }): UsageSource.Metric[] {
  if (!object(body) || !object(body.base_resp)) return []
  if (body.base_resp.status_code !== 0) return denied(body.base_resp.status_code)
  if (!Array.isArray(body.model_remains)) return []
  const pools = body.model_remains.filter(object).filter((row) => row.model_name === "general")
  if (!pools.length && connection) return legacy(body.model_remains, connection.id, now)
  if (pools.length !== 1) return []
  const pool = pools[0]
  const result: UsageSource.Metric[] = []
  for (const key of ["interval", "weekly"] as const) {
    const prefix = `current_${key}_`
    const status = pool[`${prefix}status`]
    const durationMs = key === "weekly" ? 604_800_000 : 18_000_000
    const window = { type: "period" as const, durationMs }
    if (status === 3) {
      result.push({ resource: "quota", unit: "status", state: "unlimited", window })
      continue
    }
    if (status !== 1 && status !== 2) continue
    const value = pool[`${prefix}used_percent`]
    const total = pool[`${prefix}total_percent`]
    if (total !== undefined && total !== "100%") continue
    const used =
      typeof value === "string" && /^\d{1,3}(?:\.\d+)?%$/.test(value) ? Number(value.slice(0, -1)) : undefined
    if (used === undefined || used > 100) continue
    const end = pool[key === "weekly" ? "weekly_end_time" : "end_time"]
    const left = pool[key === "weekly" ? "weekly_remains_time" : "remains_time"]
    const resetsAt =
      millis(end) && end >= 1_000_000_000_000
        ? end
        : millis(left) && left > 0 && left <= durationMs
          ? now + left
          : undefined
    result.push({
      resource: "quota",
      state: "known",
      unit: "percent",
      window,
      limit: 100,
      used,
      remaining: status === 2 ? 0 : 100 - used,
      blocked: status === 2,
      resetsAt,
    })
  }
  return result
}

function legacy(models: unknown[], id: string, now: number) {
  const rows: UsageSource.Metric[] = []
  for (const model of models.slice(0, 64)) {
    if (!object(model) || typeof model.model_name !== "string" || !/^[\w.-]{1,100}\*?$/.test(model.model_name)) continue
    const scope = { type: "model" as const, id, modelID: Model.ID.make(model.model_name) }
    for (const weekly of [false, true]) {
      const field = weekly ? "current_weekly_" : "current_interval_"
      const time = weekly ? "weekly_" : ""
      const limit = model[field + "total_count"]
      const count = model[field + "usage_count"]
      const percent = model[field + "remaining_percent"]
      if (!millis(limit) || !limit) continue
      const start = model[time + "start_time"]
      const end = model[time + "end_time"]
      const left = model[time + "remains_time"]
      const resetsAt =
        millis(end) && end >= 1e12 ? end : millis(left) && left > 0 && left <= 604800000 ? now + left : undefined
      const window: UsageSource.Metric["window"] =
        millis(start) && start >= 1e12 && millis(end) && end > start
          ? { type: "fixed", start, end }
          : weekly
            ? { type: "period", durationMs: 604800000 }
            : { type: "unknown" }
      const common = { resource: "quota", state: "known", scope, window, resetsAt } as const
      // Old and new servers disagree about the direction of usage_count.
      if (percent != null) {
        if (typeof percent !== "number" || !Number.isFinite(percent) || percent < 0 || percent > 100) continue
        const matches =
          millis(count) && count <= limit
            ? [count, limit - count].filter(
                (n) => Math.abs((n * 100) / limit - percent) <= 1 && (n === 0) === (percent === 0),
              )
            : []
        if (matches.length !== 1) {
          rows.push({ ...common, unit: "percent", limit: 100, remaining: percent, used: 100 - percent })
          continue
        }
        rows.push({ ...common, unit: "count", limit, remaining: matches[0], used: limit - matches[0] })
        continue
      }
      rows.push({ ...common, unit: "count", limit, state: "unknown" })
    }
  }
  return rows
}

export function source(region: "io" | "cn"): UsageSource.Adapter {
  const host = `https://api.minimax.${region}` as const
  return {
    provider: region === "io" ? "minimax-coding-plan" : "minimax-cn-coding-plan",
    accepts: (route) => !apiKey(route),
    recovery: true,
    packages: ["@opencode/ai/providers/minimax/messages"],
    bases: [`${host}/anthropic/v1`],
    auth: "key",
    envPath: "/messages",
    endpoint: `${host}/backend/account/token_plan/remains_percent`,
    legacy: {
      endpoint: `${host}/v1/token_plan/remains`,
      empty: (body) =>
        object(body) &&
        object(body.base_resp) &&
        body.base_resp.status_code === 0 &&
        Array.isArray(body.model_remains) &&
        !body.model_remains.length,
    },
    decode,
  }
}
