import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Effect, Option, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { App } from "../app.js"
import { Credential } from "../credential.js"
import { Integration } from "../integration.js"
import { KV } from "../kv.js"
import { googlePlanModels, googlePlanUserAgent } from "../plugin/provider/google-plan-info.js"

const percent = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100 }))
const usage = Schema.Struct({
  remainingPercentage: percent,
  resetTime: Schema.optional(Schema.String),
  modelUsages: Schema.optional(Schema.Array(Schema.Unknown)),
})
const share = Schema.decodeUnknownOption(Schema.Struct({ modelId: Schema.NonEmptyString, usedPercentage: percent }))

export const googleAllowance = Effect.fn("Quota.googleAllowance")(function* () {
  const integrations = yield* Integration.Service
  const kv = yield* KV.Service
  const id = Integration.ID.make("google-ai-plan")
  const key = Credential.selectionKey(id)
  const selection = yield* kv.get(key)
  const connection = yield* integrations.connection.active(id)
  if (connection?.type !== "credential" || connection.method !== "oauth") return
  const app = yield* App.Service
  const http = yield* HttpClient.HttpClient
  const body = yield* integrations.connection.resolve(connection).pipe(
    Effect.flatMap((credential) => {
      if (credential?.type !== "oauth" || credential.methodID !== "google") return Effect.succeed(undefined)
      return HttpClient.withScope(http)
        .execute(
          HttpClientRequest.get("https://generativelanguage.googleapis.com/v1alpha:getUsagePerUserQuota").pipe(
            HttpClientRequest.acceptJson,
            HttpClientRequest.bearerToken(credential.access),
            HttpClientRequest.setHeader("user-agent", googlePlanUserAgent(app.version)),
          ),
        )
        .pipe(
          Effect.flatMap(HttpClientResponse.filterStatusOk),
          Effect.flatMap(HttpClientResponse.schemaBodyJson(usage)),
        )
    }),
    Effect.scoped,
    Effect.timeout("5 seconds"),
    Effect.orElseSucceed(() => undefined),
  )
  const current = yield* integrations.connection.active(id)
  if (current?.type !== "credential" || current.id !== connection.id || selection !== (yield* kv.get(key))) return
  const windows: UsageLimits.Subscription["windows"][number][] = []
  if (body) {
    const reset = body.resetTime && /(?:Z|[+-]\d\d:\d\d)$/.test(body.resetTime) ? Date.parse(body.resetTime) : NaN
    windows.push({
      rowID: "monthly",
      kind: "quota",
      window: "month",
      remainingPercent: body.remainingPercentage,
      resetsAt: Number.isFinite(reset) ? reset : undefined,
    })
    // Shares partition consumption, not the available allowance. Never route on them.
    if (body.remainingPercentage < 100) {
      for (const raw of body.modelUsages ?? []) {
        const model = Option.getOrUndefined(share(raw))
        if (!model || !model.usedPercentage) continue
        windows.push({
          rowID: Object.hasOwn(googlePlanModels, model.modelId) ? googlePlanModels[model.modelId] : model.modelId,
          kind: "usage",
          window: "model_share",
          quantity: String(model.usedPercentage),
          unit: "%",
        })
      }
    }
  }
  return {
    providerID: id,
    providerLabel: "Google AI Ultra",
    planLabel: connection.label,
    billing: "subscription",
    usageURL: "https://one.google.com/",
    stale: !body,
    windows,
  } satisfies UsageLimits.Subscription
})
