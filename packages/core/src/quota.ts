export * as Quota from "./quota.js"

import type { UsageLimits } from "@opencode/schema/usage-limits"
import type { Session } from "@opencode/schema/session"
import { makeLocationNode } from "@opencode/util/effect/app-node"
import { FSUtil } from "@opencode/util/fs-util"
import { Context, Deferred, Effect, Layer } from "effect"
import { Credential } from "./credential.js"
import { App } from "./app.js"
import { Database } from "./database/database.js"
import { Integration } from "./integration.js"
import { KV } from "./kv.js"
import { Location } from "./location.js"
import { SessionStore } from "./session/store.js"
import { Strategies } from "./quota/strategies.js"
import { QuotaRecovery } from "./quota/recovery.js"
import { CodexAppServer } from "./quota/codex-app-server.js"
import { GlmQuota } from "./quota/glm.js"
import { UsagePrivacy } from "./usage/privacy.js"
import { UsageMonitor } from "./usage/service.js"
import { httpClient } from "@opencode/util/effect/app-node-platform"
import type { HttpClient } from "effect/http"

export class Service extends Context.Service<
  Service,
  {
    readonly reset: (input: UsageLimits.ResetAction) => Effect.Effect<UsageLimits.ResetStatus>
    readonly preview: (account: string) => Effect.Effect<{ available?: number; ready: boolean } | undefined>
    readonly glmInventory: (input: UsageLimits.GlmInventory) => Effect.Effect<UsageLimits.GlmCard[] | null>
    readonly strategies: (input: UsageLimits.StrategyInput) => Effect.Effect<UsageLimits.StrategySetting[] | null>
    readonly snapshot: (options?: { alternativesFor: string }) => Effect.Effect<UsageLimits.Subscription[] | null>
    readonly restoredAfter: (account: string, since: number) => Effect.Effect<void>
    readonly recover: (
      sessionID: Session.ID,
      source: "autoReset" | "toolReset",
      account: string,
      requestID: string,
      profile?: UsageLimits.Profile,
    ) => Effect.Effect<string>
  }
>()("@opencode/Quota") {}

// Locations share a server process. The durable ledger still owns debit exclusion.
const recovering = new Map<string, Deferred.Deferred<string>>()

export const node = makeLocationNode({
  service: Service,
  deps: [
    App.node,
    Credential.node,
    Integration.node,
    KV.node,
    Database.node,
    FSUtil.node,
    Location.node,
    SessionStore.node,
    UsagePrivacy.node,
    UsageMonitor.node,
    httpClient,
  ],
  layer: Layer.effect(
    Service,
    Effect.gen(function* () {
      const context = yield* Effect.context<
        | App.Service
        | Credential.Service
        | Integration.Service
        | KV.Service
        | Database.Service
        | FSUtil.Service
        | Location.Service
        | SessionStore.Service
        | HttpClient.HttpClient
      >()
      // Several sessions can wake on the same journal entry.
      const monitor = yield* UsageMonitor.Service
      const privacy = yield* UsagePrivacy.Service
      const scope = yield* Effect.scope
      const reload = yield* Effect.cachedWithTTL(
        Effect.suspend(() => monitor.subscriptions("recovered")).pipe(Effect.asVoid),
        "1 second",
      )
      const refresh = Effect.suspend(() => (privacy.current().remote ? reload : Effect.void)).pipe(
        Effect.forkIn(scope),
        Effect.asVoid,
      )
      const refreshed = (status: string) => (status === "reset" || status === "restored" ? refresh : Effect.void)
      const credentials = yield* Credential.Service
      const manual = Effect.fn(function* (input: UsageLimits.ResetAction) {
        const entry = yield* credentials.get(input.credentialID)
        const region = entry && GlmQuota.region(entry.integrationID)
        if (!region || entry?.value.type !== "key") return yield* CodexAppServer.manual(input)
        const account = GlmQuota.account(region, entry.value.key)
        return yield* QuotaRecovery.manual(
          GlmQuota.open(region, account, { credentialID: entry.id, manual: true }),
          account,
          input,
        )
      })
      const preview = Effect.fn(function* (account: string) {
        const region = GlmQuota.place(account)
        const provider = region ? (region === "zai" ? "zai-coding-plan" : "zhipuai-coding-plan") : "openai"
        if (!privacy.allows(provider)) return
        if (!region) return yield* CodexAppServer.preview(account)
        const integrations = yield* Integration.Service
        const connection = yield* integrations.connection.active(Integration.ID.make(provider))
        if (connection?.type !== "credential") return
        const result = yield* QuotaRecovery.manual(
          GlmQuota.open(region, account, { credentialID: connection.id, manual: false }),
          account,
          { credentialID: connection.id, action: "review" },
          1,
        )
        return { available: result.available, ready: result.status === "ready" }
      })
      return Service.of({
        reset: (input) =>
          Effect.provideContext(manual(input), context).pipe(Effect.tap((result) => refreshed(result.status))),
        preview: (account) => Effect.provideContext(preview(account), context),
        glmInventory: (input) => Effect.provideContext(GlmQuota.read(input), context),
        strategies: (input) => Effect.provideContext(Strategies.settings(input), context),
        snapshot: (options) => monitor.subscriptions(options).pipe(Effect.map((cards) => cards ?? null)),
        restoredAfter: (account, since) =>
          Effect.provideContext(QuotaRecovery.restoredAfter(account, since), context).pipe(Effect.tap(refresh)),
        recover: (sessionID, source, account, requestID, profile) => {
          const allowed = Strategies.settings({ sessionID, scope: "session" }).pipe(
            Effect.map(
              (settings) =>
                Strategies.enabled(settings, source) &&
                (!profile || Strategies.policy(settings)?.profile === profile) &&
                (source !== "toolReset" || Strategies.enabled(settings, "autoReset")),
            ),
            Effect.provideContext(context),
          )
          return Effect.gen(function* () {
            if (!(yield* allowed)) return "denied"
            const policy = {
              requestID: `${source}:${sessionID}:${requestID}`,
              allowFreeResets: true,
              reserve: 1,
              maxIn24Hours: 1,
              allowed,
            }
            const region = GlmQuota.place(account)
            const operation = (
              region
                ? QuotaRecovery.recover(GlmQuota.open(region, account), account, policy)
                : CodexAppServer.recover(account, policy)
            ).pipe(Effect.provideContext(context), Effect.tap(refreshed))
            if (source !== "autoReset") return yield* operation
            const signal = yield* Deferred.make<string>()
            const active = recovering.get(account)
            if (active) {
              const result = yield* Deferred.await(active)
              if (!(yield* allowed)) return "denied"
              yield* refreshed(result)
              return result
            }
            recovering.set(account, signal)
            return yield* operation.pipe(
              Effect.onExit((exit) =>
                Effect.gen(function* () {
                  recovering.delete(account)
                  yield* Deferred.succeed(signal, exit._tag === "Success" ? exit.value : "uncertain")
                }),
              ),
            )
          })
        },
      })
    }),
  ),
})
