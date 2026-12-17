export * as QuotaTool from "./quota.js"

import type { Context } from "@opencode/plugin/effect/plugin"
import { Effect, Schema } from "effect"
import { Integration } from "../../integration.js"
import { Credential } from "../../credential.js"
import { Permission } from "../../permission.js"
import { Quota } from "../../quota.js"
import { GlmQuota } from "../../quota/glm.js"
import { Model } from "../../model.js"
import { Strategies } from "../../quota/strategies.js"
import { Session } from "../../session.js"
import { UsageMonitor } from "../../usage/service.js"
import { UsageSubscriptions } from "../../usage/subscriptions.js"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { toolFailure } from "../runtime.js"

const tools = [
  [
    "status",
    "quota_status",
    "Read cached subscription windows, connections and local usage. Filter by providerID or modelID. Period: start inclusive, end exclusive, Unix milliseconds, up to 366 days; default today UTC. Missing data is unknown, not zero.",
  ],
  [
    "alternatives",
    "quota_alternatives",
    "List other providers with measured quota left. This does not switch models or authorize billing.",
  ],
  [
    "toolReset",
    "quota_reset",
    "Request one saved reset for the current GLM Coding Plan or Codex account only when explicitly requested. Never retry an uncertain result.",
  ],
] as const

const instant = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 8640000000000000 }))
const statusInput = Schema.Struct({
  providerID: Schema.optionalKey(Schema.NonEmptyString),
  modelID: Schema.optionalKey(Schema.NonEmptyString),
  start: Schema.optionalKey(instant),
  end: Schema.optionalKey(instant),
})

export const Plugin = {
  id: "opencode.tool.quota",
  effect: Effect.fn("QuotaTool.Plugin")(function* (ctx: Context) {
    const quota = yield* Quota.Service
    const models = yield* Model.Service
    const permission = yield* Permission.Service
    const integrations = yield* Integration.Service
    const credentials = yield* Credential.Service
    const sessions = yield* Session.Service
    const monitor = yield* UsageMonitor.Service
    yield* ctx.tool
      .transform((editor) => {
        for (const [strategy, name, description] of tools) {
          editor.add({
            name,
            description,
            input: strategy === "status" ? statusInput : Schema.Struct({}),
            output: Schema.String,
            execute: (input, context) =>
              Effect.gen(function* () {
                const sessionID = context.sessionID
                const settings = yield* quota.strategies({ scope: "session", sessionID })
                if (!Strategies.enabled(settings, strategy)) return { output: "disabled" }
                if (strategy === "toolReset") {
                  const message = yield* sessions.message({ sessionID, messageID: context.messageID })
                  if (message?.type !== "assistant") return { output: "unavailable" }
                  const provider = message.model.providerID
                  const region = GlmQuota.region(provider)
                  if (!region && provider !== "openai") return { output: "unavailable" }
                  const connection = yield* integrations.connection.active(Integration.ID.make(provider))
                  if (connection?.type !== "credential") return { output: "unavailable" }
                  const saved = yield* credentials.get(connection.id)
                  const account =
                    region && saved?.value.type === "key"
                      ? GlmQuota.account(region, saved.value.key)
                      : saved?.value.type === "oauth"
                        ? saved.value.metadata?.accountID
                        : undefined
                  if (typeof account !== "string" || !account) return { output: "unavailable" }
                  yield* permission.assert({
                    action: name,
                    resources: [provider],
                    save: [],
                    ...Permission.invocation(context),
                  })
                  return {
                    output: yield* quota.recover(
                      sessionID,
                      strategy,
                      account,
                      context.messageID,
                      Strategies.policy(settings)?.profile,
                    ),
                  }
                }
                yield* permission.assert({
                  action: name,
                  resources: ["subscriptions"],
                  save: ["*"],
                  ...Permission.invocation(context),
                })
                const saved = Strategies.policy(settings)
                if (strategy === "status") {
                  const snapshot = yield* monitor.snapshot()
                  if (snapshot) {
                    const filter: typeof statusInput.Type = input
                    const end = filter.end ?? snapshot.observedAt + 1
                    const start = filter.start ?? Math.floor((end - 1) / 86400000) * 86400000
                    if (start < 0 || start >= end || end - start > 366 * 86400000) return { output: "invalid period" }
                    const catalog = filter.modelID
                      ? yield* models.available([
                          "chat",
                          "decision",
                          "image",
                          "video",
                          "embedding",
                          "transcription",
                          "realtime",
                        ])
                      : []
                    const period =
                      snapshot.privacy?.analytics === false
                        ? undefined
                        : yield* monitor.analysis({
                            boundaries: [start, end],
                            group: "time",
                            provider: filter.providerID,
                            model: filter.modelID,
                          })
                    if (period === null) return { output: "unavailable" }
                    const summary = status(snapshot, filter, catalog)
                    return {
                      output: JSON.stringify({
                        policy: saved && {
                          profile: saved.profile,
                          order: UsageSubscriptions.hasGo(snapshot)
                            ? saved.order.filter((action) => action !== "free")
                            : saved.order,
                        },
                        enabled: settings?.filter((item) => item.enabled).map((item) => item.strategy),
                        ...summary,
                        period: period && { start, end, total: period.total },
                      }),
                    }
                  }
                  if (Object.keys(input).length) return { output: "unavailable" }
                }
                // The assistant records the resolved model even when the session uses a default.
                const message =
                  strategy === "status"
                    ? undefined
                    : yield* sessions.message({ sessionID, messageID: context.messageID })
                const cards = yield* quota.snapshot(
                  message?.type === "assistant" ? { alternativesFor: message.model.providerID } : undefined,
                )
                if (!cards) return { output: "unavailable" }
                const policy = saved && {
                  profile: saved.profile,
                  order: cards.some((card) => card.providerID === "opencode-go")
                    ? saved.order.filter((action) => action !== "free")
                    : saved.order,
                }
                if (strategy === "status")
                  return {
                    output: JSON.stringify({
                      policy,
                      subscriptions: cards.map(({ providerID, windows, stale, banked, retryAt, billing }) => ({
                        providerID,
                        windows,
                        stale,
                        banked,
                        retryAt,
                        billing,
                      })),
                    }),
                  }
                if (message?.type !== "assistant") return { output: "unavailable" }
                // Include tool results and attachments since the last measurement. The
                // runner checks the actual prepared prompt before switching models.
                const history = yield* sessions.context(sessionID)
                const tokens = history.reduce((size, item) => size + Buffer.byteLength(JSON.stringify(item)), 8192)
                return {
                  output: JSON.stringify({
                    policy,
                    providers: Strategies.alternatives(cards, message.model.providerID),
                    models: Strategies.candidates(
                      yield* models.available(),
                      message.model,
                      cards,
                      tokens,
                      "continuation",
                      saved?.providers,
                    ).slice(0, 5),
                  }),
                }
              }).pipe(Effect.mapError(toolFailure("Subscription request failed"))),
          })
        }
      })
      .pipe(Effect.orDie)
  }),
}

// Only expose public dimensions. Labels, custom display text, account and scope IDs
// may identify a user. References below are local to this response.
export function status(
  snapshot: UsageLimits.Snapshot,
  filter: typeof statusInput.Type,
  catalog: readonly Pick<Model.Info, "id" | "providerID">[],
) {
  const model = filter.modelID
  const routes = snapshot.activity.filter(
    ({ connection }) => !filter.providerID || (connection.providerID ?? connection.integrationID) === filter.providerID,
  )
  const selected = routes.filter(({ connection }) => {
    if (!model) return true
    if (connection.modelIDs) return connection.modelIDs.some((id) => id === model)
    if (
      routes.some(
        (row) =>
          row.connection.providerID === connection.providerID && row.connection.modelIDs?.some((id) => id === model),
      )
    )
      return false
    return catalog.some((item) => item.id === model && item.providerID === connection.providerID)
  })
  const applicable = (items: readonly UsageLimits.Measurement[]) =>
    items.filter(
      (item) =>
        !model ||
        ((!item.scope.modelID || item.scope.modelID === model) &&
          (!item.scope.family ||
            model
              .toLowerCase()
              .split(/[^a-z]+/)
              .includes(item.scope.family.toLowerCase()))),
    )
  const readings = (items: readonly UsageLimits.Measurement[]) =>
    applicable(items).map((item) => ({
      resource: item.resource,
      unit: item.unit,
      currency: item.currency,
      slot: item.slot,
      meter: item.meter,
      manualKind: item.manualKind,
      scope: item.scope.type,
      modelID: item.scope.modelID,
      family: item.scope.family,
      window: item.window,
      source: item.source,
      observedAt: item.observedAt,
      successfulAt: item.successfulAt,
      freshUntil: item.freshUntil,
      resetsAt: item.resetsAt,
      refill: item.refill,
      retryAt: item.retryAt,
      state: item.state,
      error: item.error,
      blocked: item.blocked,
      autoRecharge: item.autoRecharge,
      used: item.used,
      remaining: item.remaining,
      limit: item.limit,
      conflict: item.conflict,
    }))
  const connections = selected.map(({ connection, measurements, requests }, index) => ({
    ref: index + 1,
    providerID: connection.providerID ?? connection.integrationID,
    ordinal: connection.ordinal,
    active: connection.active,
    needsAuth: connection.needsAuth,
    requestsLast60s: snapshot.privacy?.analytics === false ? undefined : requests.length,
    measurements: readings(measurements),
  }))
  const pools = snapshot.pools.flatMap((pool) => {
    const refs = selected.flatMap((row, index) => (pool.connections.includes(row.connection.id) ? [index + 1] : []))
    return refs.length ? [{ connections: refs, measurements: readings(pool.measurements) }] : []
  })
  const subscriptions = selected.map(({ connection, measurements }) => {
    const items = [
      ...measurements,
      ...snapshot.pools.filter((pool) => pool.connections.includes(connection.id)).flatMap((pool) => pool.measurements),
    ]
    return UsageSubscriptions.card(
      connection.providerID ?? connection.integrationID,
      applicable(items),
      connection.needsAuth,
    )
  })
  const privacy = snapshot.privacy && { analytics: snapshot.privacy.analytics, remote: snapshot.privacy.remote }
  return { observedAt: snapshot.observedAt, privacy, connections, pools, subscriptions }
}
