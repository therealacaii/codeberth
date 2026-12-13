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
import { toolFailure } from "../runtime.js"

const tools = [
  ["status", "quota_status", "Read the cached subscription windows. Missing data is unknown, not zero."],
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

export const Plugin = {
  id: "opencode.tool.quota",
  effect: Effect.fn("QuotaTool.Plugin")(function* (ctx: Context) {
    const quota = yield* Quota.Service
    const models = yield* Model.Service
    const permission = yield* Permission.Service
    const integrations = yield* Integration.Service
    const credentials = yield* Credential.Service
    const sessions = yield* Session.Service
    yield* ctx.tool
      .transform((editor) => {
        for (const [strategy, name, description] of tools) {
          editor.add({
            name,
            description,
            input: Schema.Struct({}),
            output: Schema.String,
            execute: (_, context) =>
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
                // The assistant records the resolved model even when the session uses a default.
                const message =
                  strategy === "status"
                    ? undefined
                    : yield* sessions.message({ sessionID, messageID: context.messageID })
                const cards = yield* quota.snapshot(
                  message?.type === "assistant" ? { alternativesFor: message.model.providerID } : undefined,
                )
                if (!cards) return { output: "unavailable" }
                const saved = Strategies.policy(settings)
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
                    models: Strategies.candidates(yield* models.available(), message.model, cards, tokens).slice(0, 5),
                  }),
                }
              }).pipe(Effect.mapError(toolFailure("Subscription request failed"))),
          })
        }
      })
      .pipe(Effect.orDie)
  }),
}
