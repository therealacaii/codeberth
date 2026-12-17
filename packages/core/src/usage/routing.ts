export * as UsageRouting from "./routing.js"

import type { UsageLimits } from "@opencode/schema/usage-limits"
import type { Model } from "../model.js"
import { UsageRegistry } from "./registry.js"
import { UsageSource } from "./source.js"
import { GlmUsage } from "./glm.js"
import { GoUsage } from "./go.js"
import { ChatGPTUsage } from "./chatgpt.js"
import { Context } from "effect"
import type { SessionID } from "@opencode/schema/session-id"

export const includedSources = [GoUsage.source, GlmUsage.source("zai"), GlmUsage.source("zhipu")] as const

export const Chat = Context.Reference<SessionID | undefined>("@opencode/UsageRouting/Chat", {
  defaultValue: () => undefined,
})

export const RetryRoute = Context.Reference<string | undefined>("@opencode/UsageRetryRoute", {
  defaultValue: () => undefined,
})

// OAuth is opt-in per transport: Codex binds its account header in ModelResolver.
const packages = new Set([
  "@opencode/ai/providers/openai-compatible",
  "@opencode/ai/providers/openai/responses",
  "@opencode/ai/providers/openai",
  "@opencode/ai/providers/openai/chat",
  "@opencode/ai/providers/anthropic",
  "@opencode/ai/providers/anthropic-compatible",
  "@opencode/ai/providers/zai-coding-plan/chat",
])

export function candidates(
  entries: readonly UsageRegistry.Entry[],
  model: Model.RuntimeInfo,
  identify: (route: UsageRegistry.Route) => { id: string },
) {
  if (!model.package || !packages.has(model.package) || UsageRegistry.authHeaders(model.headers).length) return []
  if (
    ["apiKey", "gatewayApiKey", "accessToken", "authToken", "bearerToken", "apiToken"].some(
      (field) => model.settings?.[field],
    )
  )
    return []
  const codex = model.providerID === "openai" && model.settings?.baseURL === ChatGPTUsage.codexBase
  const login = entries.find(
    (entry) =>
      entry.connection.providerID === model.providerID && entry.connection.active && !entry.connection.modelIDs,
  )
  if (codex && login?.route.credential?.type !== "oauth") return []
  if (!codex && (login?.route.credential?.type === "oauth" || model.package === "@opencode/ai/providers/openai"))
    return []
  return entries.flatMap((entry) => {
    const connection = entry.connection
    const route = { ...entry.route, model }
    if (
      connection.providerID !== model.providerID ||
      connection.integrationID !== String(model.providerID) ||
      connection.needsAuth
    )
      return []
    if (connection.modelIDs && !connection.modelIDs.some((id) => id === model.id)) return []
    if (route.connection?.type !== "credential" || !route.credential) return []
    if (codex && route.credential.type !== "key") {
      if (
        !UsageSource.accepts(ChatGPTUsage.source, route) ||
        typeof route.credential.metadata?.accountID !== "string" ||
        !route.credential.metadata.accountID
      )
        return []
    } else if (route.credential.type !== "key" || !route.credential.key) return []
    if (route.credential.metadata?.server || UsageRegistry.authHeaders(route.provider?.headers).length) return []
    if (identify(route).id !== connection.id) return []
    const included =
      (codex && route.credential.type === "oauth") ||
      includedSources.some((source) => UsageSource.accepts(source, route))
    return [{ entry, id: connection.id, active: connection.active, included }]
  })
}

export function eligible(options: ReturnType<typeof candidates>, group: UsageLimits.RouteGroup) {
  return group.members.flatMap((id) =>
    options.filter((option) => option.id === id && (group.allowMetered || option.included)),
  )
}

type Reading = UsageLimits.Measurement

function dimension(item: Reading) {
  const window = item.window
  if (window.type === "unknown" && item.meter !== "monthly" && item.meter !== "weekly") return
  if (item.state !== "known" || item.conflict || item.remaining === undefined || item.roundedRemaining) return
  if (!["requests", "tokens", "quota", "input", "output"].includes(item.resource)) return
  return JSON.stringify([
    item.resource,
    item.unit,
    item.currency,
    item.scope.type,
    item.scope.modelID,
    item.meter,
    item.slot,
    window.type,
    "durationMs" in window ? window.durationMs : undefined,
    window.type === "fixed" ? window.end - window.start : undefined,
  ])
}

export function select(
  options: ReturnType<typeof candidates>,
  group: UsageLimits.RouteGroup,
  snapshot: UsageLimits.Snapshot,
  modelID: string,
  previous?: string,
  confirmedSince?: number,
) {
  const rank = (option: ReturnType<typeof candidates>[number]) => {
    const own = snapshot.activity.find((row) => row.connection.id === option.id)
    const pools = snapshot.pools.filter((pool) => pool.connections.includes(option.id))
    const readings = [...(own?.measurements ?? []), ...pools.flatMap((pool) => pool.measurements)].filter(
      (item) =>
        ["official", "sdk", "header"].includes(item.source) &&
        !(option.entry.connection.providerID === "openai" && item.scope.type === "group") &&
        item.meter !== "searchRequests" &&
        item.state !== "stale" &&
        (!item.scope.modelID || item.scope.modelID === modelID) &&
        !item.scope.family &&
        !item.tier,
    )
    const blocked = readings.some(
      (item) =>
        (item.blocked &&
          !(item.resource === "balance" && option.included && option.entry.connection.providerID === "openai")) ||
        (item.resource === "access" &&
          item.error &&
          ["permission", "payment", "auth", "limited", "spend", "overloaded"].includes(item.error)) ||
        (!item.conflict &&
          item.state === "known" &&
          item.remaining === 0 &&
          ["requests", "quota", "tokens", "input", "output"].includes(item.resource)),
    )
    const meters = Map.groupBy(readings, dimension)
    const exhausted =
      option.included &&
      readings.some(
        (item) =>
          item.resource === "quota" &&
          item.state === "known" &&
          !item.conflict &&
          !item.roundedRemaining &&
          item.remaining === 0 &&
          !item.error &&
          (confirmedSince === undefined
            ? item.source === "official" || item.source === "sdk"
            : item.source === "official" && item.observedAt >= confirmedSince) &&
          (item.resetsAt === undefined || item.resetsAt > snapshot.observedAt),
      ) &&
      !readings.some(
        (item) => item.resource === "access" && (item.error || (item.blocked && item.source !== "official")),
      )
    const protectedReserve = readings.some((item) => {
      if (!dimension(item) || item.remaining === undefined) return false
      const limit = item.unit === "percent" ? 100 : item.limit
      return limit !== undefined && limit > 0 && item.remaining * 100 <= group.reserve * limit
    })
    return {
      option,
      blocked,
      exhausted,
      meters,
      protectedReserve,
      pool: pools[0]?.id ?? option.entry.connection.accountID ?? option.id,
    }
  }
  const ranked = eligible(options, group).map(rank)
  const active = ranked.find((row) => row.option.active) ?? (group.mode === "priority" ? ranked[0] : undefined)
  if (!active) return
  const choice = (option: typeof active.option, reason: UsageLimits.RouteReason = group.mode) => ({ ...option, reason })
  if (group.mode === "manual") {
    const pinned = ranked.find((row) => row.option.id === group.members[0])
    return pinned && !pinned.blocked ? choice(pinned.option) : undefined
  }
  if (group.mode === "priority") {
    if (ranked.length !== group.members.length) return
    if (group.backup && ranked.some((row) => !row.option.included)) return
    const drained = new Set(ranked.filter((row) => row.exhausted).map((row) => row.pool))
    for (const row of ranked) {
      if (drained.has(row.pool)) continue
      // An unknown allowance or an authorization error never authorizes a paid fallback.
      if (row.blocked || (drained.size && !row.option.included)) return
      return choice(row.option)
    }
    if (!group.backup || !group.allowMetered || !ranked.every((row) => row.exhausted)) return
    const backup = options.find((item) => item.id === group.backup?.id && !item.included)
    if (backup && !rank(backup).blocked) return choice(backup, "backup")
    return
  }
  // An access refusal is not permission to rotate credentials.
  if (active.blocked && !active.exhausted) return
  const usable = ranked.filter((row) => !row.blocked && (group.mode !== "reserve" || !row.protectedReserve))
  if (!usable.length) return
  if (active.exhausted) {
    const next = usable.find((row) => row.option.included && row.pool !== active.pool)
    return next && choice(next.option, "economy")
  }
  if (group.mode === "balanced") {
    const distinct = [...Map.groupBy(usable, (row) => row.pool).values()].map((rows) => rows[0])
    const index = distinct.findIndex((row) => row.option.id === previous)
    return choice(distinct[(index + 1) % distinct.length].option)
  }
  if (group.mode === "economy") {
    const included = usable.find((row) => row.option.included)
    return included ? choice(included.option) : choice(active.option, "active")
  }
  const fallback = usable.includes(active) ? active.option : usable[0].option
  const keys = [...active.meters.keys()].filter(
    (key) => key && usable.every((row) => row.meters.get(key)?.length === 1),
  )
  const key = keys.find((key) => active.meters.get(key)?.[0].slot === "primary") ?? keys[0]
  if (!key) return choice(fallback, fallback.active ? "active" : "reserve")
  const scores = usable.map((row) => {
    const item = row.meters.get(key)![0]
    return { option: row.option, remaining: item.remaining!, reset: item.resetsAt }
  })
  if (group.mode === "maximum" || group.mode === "reserve")
    return choice(scores.sort((a, b) => b.remaining - a.remaining)[0].option)
  if (
    group.mode === "reset" &&
    scores.every((row) => row.reset !== undefined && row.reset > snapshot.observedAt && row.remaining > 0)
  )
    return choice(scores.sort((a, b) => a.reset! - b.reset!)[0].option)
  return choice(fallback, "active")
}
