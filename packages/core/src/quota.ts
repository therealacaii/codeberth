export * as Quota from "./quota.js"

import type { UsageLimits } from "@opencode/schema/usage-limits"
import type { Session } from "@opencode/schema/session"
import { makeLocationNode } from "@opencode/util/effect/app-node"
import { FSUtil } from "@opencode/util/fs-util"
import { Context, Deferred, Effect, Layer, Option, Schema } from "effect"
import { Credential } from "./credential.js"
import { App } from "./app.js"
import { googleAllowance } from "./quota/google.js"
import { Database } from "./database/database.js"
import { Integration } from "./integration.js"
import { KV } from "./kv.js"
import { Location } from "./location.js"
import { SessionStore } from "./session/store.js"
import { Strategies } from "./quota/strategies.js"
import { QuotaRecovery } from "./quota/recovery.js"
import { CodexAppServer } from "./quota/codex-app-server.js"
import { GlmQuota } from "./quota/glm.js"
import { Rpc } from "./rpc.js"
import { goAllowance } from "./usage-limits.js"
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
    Rpc.node,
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
        | Rpc.Service
        | HttpClient.HttpClient
      >()
      // One dashboard per Location. A group of sessions can wake on the same
      // journal entry; let the plugin refresh its cache and publish quota.changed once.
      const rpc = yield* Rpc.Service
      const scope = yield* Effect.scope
      const reload = yield* Effect.cachedWithTTL(
        rpc.call("opencode-quota-gui.dashboard", "quota", { refresh: true }).pipe(Effect.ignore),
        "1 second",
      )
      const refresh = reload.pipe(Effect.forkIn(scope), Effect.asVoid)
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
        if (!region) return yield* CodexAppServer.preview(account)
        const integrations = yield* Integration.Service
        const connection = yield* integrations.connection.active(
          Integration.ID.make(region === "zai" ? "zai-coding-plan" : "zhipuai-coding-plan"),
        )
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
        snapshot: (options) => Effect.provideContext(read(options), context),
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

const percent = Schema.optional(Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100 })))
const row = Schema.Struct({
  rowId: Schema.String,
  resultType: Schema.String,
  metric: Schema.optional(
    Schema.Struct({
      kind: Schema.String,
      window: Schema.optional(Schema.String),
      name: Schema.optional(Schema.String),
    }),
  ),
  percentRemaining: percent,
  percentUsed: percent,
  resetAtIso: Schema.optional(Schema.String),
  quantity: Schema.optional(
    Schema.Struct({
      decimal: Schema.String,
      unit: Schema.Union([
        Schema.Struct({ kind: Schema.Literal("currency"), code: Schema.String }),
        Schema.Struct({ kind: Schema.Literal("count"), unit: Schema.String }),
        Schema.Struct({ kind: Schema.Literal("custom"), symbol: Schema.String }),
      ]),
    }),
  ),
  bankedResets: Schema.optional(
    Schema.Struct({
      availableCount: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
      credits: Schema.Array(Schema.Struct({ expiresAtIso: Schema.optional(Schema.NullOr(Schema.String)) })),
    }),
  ),
})
const Dashboard = Schema.Struct({
  stale: Schema.Boolean,
  providers: Schema.Struct({ cards: Schema.Array(Schema.Unknown) }),
})
const decode = Schema.decodeUnknownOption(Dashboard)
const decodeCard = Schema.decodeUnknownOption(
  Schema.Struct({
    providerId: Schema.String,
    providerLabel: Schema.optional(Schema.String),
    planLabel: Schema.optional(Schema.String),
    cardId: Schema.String,
    observedAtIso: Schema.optional(Schema.String),
    stale: Schema.optional(Schema.Boolean),
    rows: Schema.Array(row),
    errors: Schema.Array(Schema.Struct({ retryAtMs: Schema.optional(Schema.Finite) })),
  }),
)

function instant(value?: string) {
  if (!value) return
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? ms : undefined
}

export function subscriptions(input: unknown): UsageLimits.Subscription[] | null {
  return cardsFromSnapshot(Option.getOrUndefined(decode(input)))
}

function cardsFromSnapshot(snapshot: typeof Dashboard.Type | undefined): UsageLimits.Subscription[] | null {
  if (!snapshot) return null
  return snapshot.providers.cards.flatMap((raw) => {
    const card = Option.getOrUndefined(decodeCard(raw))
    if (!card) return []
    const bank = card.rows.find((item) => item.bankedResets)?.bankedResets
    const retries = card.errors.flatMap((error) => error.retryAtMs ?? [])
    return [
      {
        providerID: card.providerId,
        providerLabel: card.providerId === "subq" ? "SubQ" : card.providerLabel,
        planLabel: card.planLabel,
        cardID: card.cardId,
        stale: snapshot.stale || !!card.stale || (card.errors.length > 0 && !retries.length),
        billing: card.providerId === "subq" ? "metered" : undefined,
        observedAt: instant(card.observedAtIso),
        retryAt: retries.length ? Math.max(...retries) : undefined,
        windows: card.rows.flatMap((item) => {
          const kind = item.resultType
          if (
            kind !== "quota" &&
            kind !== "rate_limit" &&
            kind !== "usage" &&
            kind !== "balance" &&
            kind !== "budget" &&
            kind !== "spend"
          )
            return []
          const unit = item.quantity?.unit
          return [
            {
              rowID: item.rowId,
              kind,
              window:
                item.metric?.kind === "window"
                  ? item.metric.window
                  : item.metric?.kind === "named" && item.metric.name === "Fable weekly"
                    ? "fable_week"
                    : undefined,
              remainingPercent:
                item.percentRemaining ?? (item.percentUsed === undefined ? undefined : 100 - item.percentUsed),
              resetsAt: instant(item.resetAtIso),
              quantity: item.quantity?.decimal,
              unit: unit?.kind === "currency" ? unit.code : unit?.kind === "count" ? unit.unit : unit?.symbol,
            },
          ]
        }),
        banked: bank && {
          count: bank.availableCount,
          credits: bank.credits.map((credit) => ({
            expiresAt: credit.expiresAtIso === null ? null : instant(credit.expiresAtIso),
          })),
        },
      },
    ]
  })
}

export const read = Effect.fn("Quota.read")(function* (options?: { alternativesFor: string }) {
  const rpc = yield* Rpc.Service
  const integrations = yield* Integration.Service
  const load = (refresh: boolean) =>
    rpc.call("opencode-quota-gui.dashboard", "quota", { refresh }).pipe(Effect.catch(() => Effect.succeed(null)))
  const snapshot = Option.getOrUndefined(decode(yield* load(false)))
  const cached = cardsFromSnapshot(snapshot)
  // The display cache may predate spending or renewal outside Codeberth.
  // Quota GUI coalesces concurrent refreshes; never route on a failed refresh.
  const dashboard =
    options &&
    cached &&
    (snapshot?.stale || cached.some((card) => Strategies.canSwitchTo(card.providerID, options.alternativesFor)))
      ? ((yield* load(true).pipe(
          Effect.map(subscriptions),
          Effect.timeoutOrElse({ duration: "5 seconds", orElse: () => Effect.succeed(null) }),
        )) ?? cached.map((card) => ({ ...card, stale: true })))
      : cached
  // These connections can exist without a corresponding dashboard card. Never use another
  // Google product's allowance, or a published default rate, as the account's measurement.
  const missing: UsageLimits.Subscription[] = []
  // The selected Console workspace is authoritative, even if a cached dashboard
  // still shows a previous workspace. A 403 means this member has no Go plan.
  const [go, google] = yield* Effect.all([goAllowance(), googleAllowance()], { concurrency: 2 })
  const cards = dashboard?.filter(
    (card) => card.providerID !== "google-ai-plan" && (!go || card.providerID !== "opencode-go"),
  )
  if (google) missing.push(google)
  if (go && go.usage !== undefined) {
    const periods = { rolling: "five_hour", weekly: "week", monthly: "month" }
    missing.push({
      providerID: "opencode-go",
      providerLabel: go.usage ? "OpenCode Go" : "OpenCode",
      planLabel: go.name,
      usageURL: go.url,
      ...(go.usage ? { billing: "subscription" as const } : {}),
      stale: go.usage === null,
      windows: go.usage
        ? (["rolling", "weekly", "monthly"] as const).map((rowID) => {
            const meter = go.usage![rowID]
            return {
              rowID,
              kind: "quota" as const,
              window: periods[rowID],
              remainingPercent: meter.limited ? 0 : Math.max(0, Math.min(100, 100 - meter.percent)),
              resetsAt: meter.resetsAt,
            }
          })
        : [],
    })
  }
  const providers = [
    ["subq", "SubQ", "metered", "https://console.subq.ai"],
    ["github-copilot", "GitHub Copilot", "subscription", "https://github.com/settings/copilot"],
    ["claude-agent", "Claude Agent", "subscription", "https://claude.ai/settings/usage"],
  ] as const
  const integration = (id: string) => (id === "copilot" ? "github-copilot" : id)
  const linked = cards?.map((card) => {
    const provider = providers.find(([key]) => key === integration(card.providerID))
    return provider ? { ...card, usageURL: provider[3] } : card
  })
  for (const [providerID, providerLabel, billing, usageURL] of providers) {
    if (cards?.some((card) => integration(card.providerID) === providerID)) continue
    if (yield* integrations.connection.active(Integration.ID.make(providerID)))
      missing.push({ providerID, providerLabel, billing, usageURL, windows: [], stale: true })
  }
  return missing.length ? [...(linked ?? []), ...missing] : (linked ?? null)
})
