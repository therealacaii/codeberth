export * as UsageMonitor from "./service.js"

import { AI, AIError, InvalidRequestError, type StreamEvent } from "@opencode/ai/effect"
import { CurrentRateLimits } from "@opencode/ai/internal"
import { Model } from "../model.js"
import { UsagePricing } from "./pricing.js"
import { MiniMaxUsage } from "./minimax.js"
import { MoonshotUsage } from "./moonshot.js"
import { MiMoUsage } from "./mimo.js"
import { Provider } from "../provider.js"
import { UsageRouting } from "./routing.js"
import { Strategies } from "../quota/strategies.js"
import { UsageLimits } from "@opencode/schema/usage-limits"
import { makeLocationNode } from "@opencode/util/effect/app-node"
import { httpClient } from "@opencode/util/effect/app-node-platform"
import { HttpClient } from "effect/http"
import { UsageMetrics } from "./metrics.js"
import { Clock, Context, type Deferred, Effect, Layer, Stream, Schema, Option } from "effect"
import { Bus } from "../bus.js"
import { App } from "../app.js"
import { Flag } from "../flag.js"
import { KV } from "../kv.js"
import { Location } from "../location.js"
import { Database } from "../database/database.js"
import { VideoRecord } from "../video-record.js"
import { UsageRegistry } from "./registry.js"
import { UsageLedger } from "./ledger.js"
import { UsageHistory } from "./history.js"
import { UsageBudget } from "./budget.js"
import { UsagePrivacy } from "./privacy.js"
import { configDirs } from "../plugin/provider/claude-agent/claude/folders.js"
import { UsageMeasure } from "./measure.js"
import { UsageRemote } from "./remote.js"
import { RecoveryWindows } from "./recovery-windows.js"
import { UsageSubscriptions } from "./subscriptions.js"
import { ChatGPTUsage } from "./chatgpt.js"
import { CopilotUsage } from "./copilot.js"
import { GeminiUsage } from "./gemini.js"
import { GlmUsage } from "./glm.js"
import { AlibabaUsage } from "./alibaba.js"
import { UsageSource } from "./source.js"
import { UsageTransport } from "./transport.js"
import { VercelUsage } from "./vercel.js"

const subscriptionSources = [
  ...UsageRouting.includedSources,
  GlmUsage.source("zai", true),
  GlmUsage.source("zhipu", true),
  MiniMaxUsage.source("io"),
  MiniMaxUsage.source("cn"),
  MoonshotUsage.source("ai", true),
  MoonshotUsage.source("cn", true),
]

export type Binding = (
  origin: UsageLedger.Origin,
  step: ReturnType<typeof UsageLedger.step>,
) => UsageTransport.Observer & {
  ledger: ReturnType<typeof UsageLedger.track>
}

export type Probe = ReturnType<typeof RecoveryWindows.observe> & {
  integrationID: UsageRegistry.Route["integrationID"]
  generation: Deferred.Deferred<void>
}

export class Service extends Context.Service<
  Service,
  {
    snapshot: () => Effect.Effect<UsageLimits.Snapshot | null>
    subscriptions: (
      mode?: "recovered" | { alternativesFor: string },
    ) => Effect.Effect<UsageLimits.Subscription[] | null | undefined>
    privacy: (input: UsageLimits.PrivacyInput) => Effect.Effect<UsageLimits.Privacy | null>
    remoteEnabled: (provider: string) => boolean
    probe: (attempt: UsageLedger.Attempt, mode: "cached" | "due" | "confirm") => Effect.Effect<Probe | undefined>
    budget: (input: UsageLimits.BudgetInput) => Effect.Effect<boolean>
    price: (input: UsageLimits.PriceInput) => Effect.Effect<UsageLimits.PriceSetting | null>
    group: (input: UsageLimits.RouteInput) => Effect.Effect<UsageLimits.RouteGroup | null | false>
    route: (input: UsageLimits.RouteInput) => Effect.Effect<UsageLimits.RoutePlan | null>
    choose: (
      model: Model.RuntimeInfo,
    ) => Effect.Effect<(UsageRegistry.Entry & { reason: UsageLimits.RouteReason; backup?: Backup }) | false | undefined>
    analysis: (input: UsageLimits.AnalysisQuery) => Effect.Effect<UsageLimits.Analysis | null>
    refresh: (id?: string, manual?: boolean) => Effect.Effect<void>
    manualLimit: (input: UsageLimits.ManualLimit) => Effect.Effect<boolean>
    recent: () => Effect.Effect<readonly UsageLedger.Attempt[]>
    bind: (
      route: UsageRegistry.Route,
      modelID: Model.ID,
      costs: Model.Info["cost"],
      reason?: UsageLimits.RouteReason,
      active?: boolean,
      backup?: Backup,
    ) => Binding | undefined
  }
>()("@opencode/UsageMonitor") {}

export type Backup = NonNullable<UsageLimits.RouteGroup["backup"]> & {
  amount: number
  approved: boolean
  valid: Effect.Effect<boolean>
}

export function observe(
  model: { readonly usageObserver?: Binding },
  origin: UsageLedger.Origin = { operation: "text" },
  step = UsageLedger.step(),
) {
  const bind = model.usageObserver
  return <
    Self extends Effect.Effect<UsageLedger.Result, unknown, unknown> | Stream.Stream<StreamEvent, unknown, unknown>,
  >(
    self: Self,
  ): Self => {
    if (!bind) return self
    // Retries re-run the same Effect. Never share an attempt or SDK state between executions.
    if (Stream.isStream(self))
      return Stream.suspend(() => {
        const observer = bind(origin, step)
        return self.pipe(
          AI.withMiddleware(observer.http),
          Stream.provideService(UsageTransport.Current, observer),
          Stream.provideService(CurrentRateLimits, observer.sdk),
          Stream.tap(observer.ledger.event),
          Stream.tapError(observer.failed),
          Stream.onExit(observer.ledger.close),
          (stream) => Stream.unwrap(Effect.as(observer.preflight, stream)),
        )
      }) as Self
    return Effect.suspend(() => {
      const observer = bind(origin, step)
      return Effect.andThen(observer.preflight, self).pipe(
        AI.withMiddleware(observer.http),
        Effect.provideService(UsageTransport.Current, observer),
        Effect.provideService(CurrentRateLimits, observer.sdk),
        Effect.tap(observer.ledger.result),
        Effect.tapError(observer.failed),
        Effect.onExit(observer.ledger.close),
      )
    }) as Self
  }
}

export const node = makeLocationNode({
  service: Service,
  deps: [
    App.node,
    UsageRegistry.node,
    Database.node,
    Model.node,
    UsagePricing.node,
    Provider.node,
    UsageRegistry.identity,
    UsageRegistry.scopeKey,
    KV.node,
    UsageHistory.node,
    UsageBudget.node,
    UsagePrivacy.node,
    UsageRemote.node,
    httpClient,
    Bus.node,
    Location.node,
    Flag.node,
  ],
  layer: Layer.effect(
    Service,
    Effect.gen(function* () {
      const app = yield* App.Service
      const registry = yield* UsageRegistry.Service
      const database = yield* Database.Service
      const models = yield* Model.Service
      const catalog = yield* UsagePricing.Catalog
      const providers = yield* Provider.Service
      const identify = yield* UsageRegistry.Identity
      const kv = yield* KV.Service
      const strategies = kv.get(Strategies.enabledKey).pipe(Effect.map((value) => value !== false))
      const scope = yield* UsageRegistry.ScopeKey
      const prefix = `usage:manual:rpm:${scope}:`
      const bus = yield* Bus.Service
      const location = yield* Location.Service
      const flags = yield* Flag.Service
      const history = yield* UsageHistory.Service
      const budgets = yield* UsageBudget.Service
      const privacy = yield* UsagePrivacy.Service
      const remote = yield* UsageRemote.Service
      const readings = new Map<string, UsageLimits.Measurement[]>()
      const http = yield* HttpClient.HttpClient
      const cachedSnapshot = Effect.fn("UsageMonitor.cachedSnapshot")(function* (
        entries: readonly UsageRegistry.Entry[],
      ) {
        const cache = yield* remote.cached(entries)
        return UsageMeasure.snapshot(
          entries.map(({ connection }) => ({
            connection,
            requests: [],
            measurements: [...(cache.get(connection.id) ?? []), ...(readings.get(connection.id) ?? [])],
          })),
          yield* Clock.currentTimeMillis,
        )
      })
      const metrics = yield* UsageMetrics.make(http, registry.entries().pipe(Effect.flatMap(cachedSnapshot)))
      const prices = new Map<string, UsageLimits.Price>()
      const priceKey = (provider: string, model: string) => `usage:price:${scope}:${JSON.stringify([provider, model])}`
      const placement = { location: { directory: location.directory, workspaceID: location.workspaceID } }
      const notify = bus.publish(UsageLimits.Event.Updated, {}, placement)
      let cleanup = 0
      const prune = Effect.fn("UsageMonitor.prune")(function* (now: number) {
        if (now < cleanup) return
        yield* history.prune(privacy.cutoff(now))
        cleanup = now + 3_600_000
      })
      if (flags.current().native_usage.enabled) {
        if (privacy.current().metrics) yield* metrics.enable(true)
        const decodePrice = Schema.decodeUnknownOption(UsageLimits.Price)
        for (const row of yield* KV.scanAll(kv, `usage:price:${scope}:`)) {
          const value = decodePrice(row.value)
          if (Option.isSome(value)) prices.set(row.key, value.value)
        }
        const now = yield* Clock.currentTimeMillis
        yield* prune(now)
        if (privacy.current().analytics)
          yield* history.backfill(privacy.cutoff(now), now).pipe(
            Effect.flatMap((changed) => (changed ? notify : Effect.void)),
            Effect.catchCause(() => Effect.logWarning("Usage history import paused")),
            Effect.forkScoped(),
          )
      }
      const dispatched = new Map<string, string>()
      const save = Effect.fn("UsageMonitor.save")(
        function* (
          row: UsageLedger.Attempt,
          phase: "start" | "finish",
          generation: number | undefined,
          active?: boolean,
        ) {
          if (!flags.current().native_usage.enabled) return
          // A preview or a budget rejection never starts an attempt. A retry stays on the pinned route.
          const target =
            row.providerID && row.reason && row.reason !== "retry" && phase === "start"
              ? groupKey({ providerID: row.providerID, modelID: row.modelID, sessionID: row.sessionID })
              : undefined
          const previous = target && dispatched.get(target)
          if (target) dispatched.set(target, row.connectionID)
          const write = (first: boolean) =>
            Effect.gen(function* () {
              if (generation === undefined || generation !== privacy.analytics()) {
                if (!row.local && phase === "finish" && first) yield* budgets.debit(row)
                return false
              }
              yield* history[phase](first ? row : { ...row, spend: undefined })
              if (phase === "finish") yield* prune(row.ended)
              return true
            })
          const recorded = yield* privacy.write(
            phase === "finish" && row.operation === "video-result" && row.videoID && row.spend
              ? VideoRecord.settle(database.db, row.videoID, write)
              : write(true),
          )
          if (target && row.reason !== "manual" && (previous ? previous !== row.connectionID : active === false)) {
            yield* bus.publish(
              UsageLimits.Event.Updated,
              { switched: { connectionID: row.connectionID, sessionID: row.sessionID, reason: row.reason } },
              placement,
            )
            return
          }
          if (recorded || row.spend?.pricing === "provider") yield* notify
        },
        Effect.catchCause(() => Effect.logWarning("Usage history write failed")),
      )
      const record = Effect.fn("UsageMonitor.record")(function* (
        id: string,
        modelID: Model.ID,
        source: "header" | "sdk" | "failure",
        read: (now: number) => UsageLimits.Measurement[],
      ) {
        if (!flags.current().native_usage.enabled) return
        const now = yield* Clock.currentTimeMillis
        const values = read(now)
        const previous = readings.get(id) ?? []
        const retained = previous.filter((item) => {
          if (item.resource === "access" && item.scope.modelID === modelID) return false
          if (item.source !== source || source !== "sdk") return true
          if (item.resource === "access") return false
          return item.window.type !== "fixed" || item.window.end > now
        })
        if (!values.length && retained.length === previous.length) return
        const failed = values.some((item) => item.resource === "access" && item.error)
        const prior = failed
          ? retained.map((item) =>
              item.source === "header" &&
              (item.scope.modelID === modelID || (item.scope.type === "group" && !item.scope.modelID))
                ? { ...item, state: "stale" as const }
                : item,
            )
          : retained
        const next = UsageMeasure.reconcile([...values, ...prior], now)
        if (!next.length) readings.delete(id)
        else readings.set(id, next.slice(0, 256))
        yield* notify
      }, Effect.ignoreCause())
      const groupKey = (input: UsageLimits.RouteInput) =>
        `usage:group:${scope}:${JSON.stringify([input.providerID, input.modelID, ...(input.sessionID ? [input.sessionID] : [])])}`
      const decode = Schema.decodeUnknownOption(UsageLimits.RouteGroup)
      const cursors = new Map<string, string>()
      const ceiling = (model: Model.Info) =>
        UsagePricing.ceiling(
          model.limit,
          catalog.get("openai", model.id, model.modelID),
          prices.get(priceKey("openai", model.id)),
        )
      const group = Effect.fn("UsageMonitor.group")(function* (input: UsageLimits.RouteInput) {
        if (!flags.current().native_usage.enabled) return null
        if (input.chatOnly && !input.sessionID) return false as const
        const key = groupKey(input)
        if (input.change === undefined) {
          const value =
            (yield* kv.get(key)) ??
            (input.sessionID && !input.chatOnly
              ? yield* kv.get(groupKey({ ...input, sessionID: undefined }))
              : undefined)
          if (value === undefined) return null
          return Option.getOrElse(decode(value), () => false as const)
        }
        if (input.change === null) {
          cursors.delete(key)
          dispatched.delete(key)
          yield* kv.remove(key)
          yield* notify
          return null
        }
        const model = yield* models.get(input.providerID, input.modelID)
        const provider = yield* providers.get(input.providerID)
        if (!model || !provider) return false as const
        const options = UsageRouting.candidates(
          yield* registry.entries(),
          { ...model, settings: Provider.mergeOverlay(provider.settings, Provider.modelSettings(model.settings)) },
          identify,
        )
        const config = input.change
        if (
          !config.members.every((id) =>
            options.some((item) => item.id === id && (item.included || config.allowMetered)),
          )
        )
          return false as const
        const members = UsageRouting.eligible(options, config)
        if (input.providerID === "openai" && options.some((item) => item.included)) {
          if (members.some((item) => !item.included) && config.mode !== "manual") return false as const
          if (
            config.backup &&
            (!config.allowMetered ||
              config.mode !== "priority" ||
              !options.some((item) => !item.included && item.id === config.backup?.id) ||
              !ceiling(model))
          )
            return false as const
        } else if (config.backup) return false as const
        if (config.mode !== "priority" && !members.some((item) => item.active)) return false as const
        if (config.mode === "priority" && new Set(members.map((item) => item.included)).size > 1) return false as const
        yield* kv.set(key, { ...config, members: [...config.members] })
        cursors.delete(key)
        yield* notify
        return config
      })
      const decide = Effect.fn("UsageMonitor.decide")(function* (
        target: UsageLimits.RouteInput,
        config: UsageLimits.RouteGroup,
        options: ReturnType<typeof UsageRouting.candidates>,
        preview: boolean,
      ) {
        const pinned = preview ? undefined : yield* UsageRouting.RetryRoute
        const confirming = !preview && !pinned && config.backup && target.providerID === "openai"
        const started = yield* Clock.currentTimeMillis
        const generation = privacy.remote()
        if (confirming && generation !== undefined && privacy.allows("openai")) {
          const changed = yield* Effect.forEach(
            UsageRouting.eligible(options, config),
            (item) => remote.probe(item.entry, "confirm"),
            { concurrency: 3 },
          )
          if (changed.some(Boolean)) yield* notify
        }
        const snapshot = yield* cachedSnapshot(options.map((item) => item.entry))
        // Keep the cursor read and advance in one synchronous section even for concurrent sessions.
        const key = groupKey(target)
        if (pinned && (!config.members.includes(pinned) || (config.mode === "manual" && config.members[0] !== pinned)))
          return
        const policy = pinned
          ? config.mode === "priority"
            ? { ...config, members: [pinned], backup: undefined }
            : { ...config, mode: "manual" as const, members: [pinned, ...config.members.filter((id) => id !== pinned)] }
          : config
        const selected = UsageRouting.select(
          options,
          policy,
          snapshot,
          target.modelID,
          cursors.get(key),
          confirming
            ? generation !== undefined && generation === privacy.remote() && privacy.allows("openai")
              ? started
              : Infinity
            : undefined,
        )
        if (selected?.reason === "backup") {
          const model = yield* models.get(target.providerID, target.modelID)
          const amount = model && ceiling(model)
          const backup = config.backup
          if (!backup || !amount || target.providerID !== "openai" || pinned || !privacy.allows("openai")) return
          const balance = (yield* budgets.spending(snapshot.observedAt)).find((row) => row.period === backup.period)!
          if (balance.used + balance.held + amount > backup.limit) return
          return {
            ...selected.entry,
            reason: selected.reason,
            backup: {
              ...backup,
              amount,
              approved: !backup.ask,
              valid: Effect.gen(function* () {
                if (!(yield* strategies)) return false
                const current = yield* group(target)
                if (
                  !current ||
                  JSON.stringify(current) !== JSON.stringify(config) ||
                  generation !== privacy.remote() ||
                  !privacy.allows("openai") ||
                  ceiling(model) !== amount
                )
                  return false
                if ((yield* Clock.currentTimeMillis) - started > 60000) return false
                const entries = yield* registry.entries()
                const provider = yield* providers.get(target.providerID)
                const fresh = UsageRouting.candidates(
                  entries,
                  {
                    ...model,
                    settings: Provider.mergeOverlay(provider?.settings, Provider.modelSettings(model.settings)),
                  },
                  identify,
                )
                return (
                  UsageRouting.select(fresh, config, yield* cachedSnapshot(entries), target.modelID, undefined, started)
                    ?.id === backup.id
                )
              }),
            },
          }
        }
        if (!preview && !pinned && selected && config.mode === "balanced") cursors.set(key, selected.id)
        if (selected) return { ...selected.entry, reason: pinned ? ("retry" as const) : selected.reason }
      })
      return Service.of({
        remoteEnabled: privacy.allows,
        probe: Effect.fn("UsageMonitor.probe")(function* (attempt, mode) {
          const providerID = attempt.providerID
          const generation = privacy.remote()
          if (!generation || !providerID || !flags.current().native_usage.enabled || !privacy.allows(providerID)) return
          const match = Effect.gen(function* () {
            const config = yield* group({ providerID, modelID: attempt.modelID, sessionID: attempt.sessionID })
            if (config === false || !!config !== !!attempt.reason) return
            if (
              config &&
              (!config.members.includes(attempt.connectionID) ||
                (config.mode === "manual" && config.members[0] !== attempt.connectionID))
            )
              return
            const entries = yield* registry.entries()
            return entries.find(
              ({ connection }) =>
                connection.id === attempt.connectionID &&
                connection.providerID === providerID &&
                !connection.needsAuth &&
                (connection.active || !!config) &&
                (!connection.modelIDs || connection.modelIDs.includes(attempt.modelID)),
            )
          })
          const entry = yield* match
          if (!entry || generation !== privacy.remote()) return
          const changed = yield* remote.probe(entry, mode)
          if (changed === undefined || generation !== privacy.remote()) return
          if (changed) yield* notify
          if (mode !== "cached" && !(yield* match)) return
          const snapshot = yield* cachedSnapshot([entry])
          if (generation !== privacy.remote()) return
          return {
            integrationID: entry.route.integrationID,
            generation,
            ...RecoveryWindows.observe(
              [...snapshot.activity[0].measurements, ...snapshot.pools.flatMap((p) => p.measurements)],
              attempt.modelID,
              snapshot.observedAt,
            ),
          }
        }),
        subscriptions: Effect.fn("UsageMonitor.subscriptions")(function* (mode) {
          if (!flags.current().native_usage.enabled) return
          const current = typeof mode === "object" ? mode.alternativesFor : undefined
          const entries = yield* registry.entries()
          const selected = entries.filter(({ connection }) => {
            if (connection.needsAuth) return false
            const id = connection.providerID ?? connection.integrationID
            if (!mode) return true
            if (!connection.active || connection.modelIDs) return false
            if (mode === "recovered") return ["openai", "zai-coding-plan", "zhipuai-coding-plan"].includes(id)
            return (
              id !== current &&
              ["opencode", "openai", "google-ai-plan", "zai-coding-plan", "zhipuai-coding-plan"].includes(id)
            )
          })
          const started = yield* Clock.currentTimeMillis
          const generation = privacy.remote()
          const changed =
            generation !== undefined &&
            (yield* remote
              .refresh(selected, !!mode, true)
              .pipe(Effect.timeoutOrElse({ duration: "5 seconds", orElse: () => Effect.succeed(false) })))
          if (changed) yield* notify
          // A login may have changed during I/O. Only use readings that still belong to the same route.
          const active = yield* registry.entries()
          const snapshot = yield* cachedSnapshot(active)
          const fresh = generation !== undefined && generation === privacy.remote() ? started : Infinity
          const cards = UsageSubscriptions.list(snapshot, active, current === undefined ? undefined : fresh)
          return cards.length ? cards : null
        }),
        privacy: Effect.fn("UsageMonitor.privacy")(function* (input) {
          if (!flags.current().native_usage.enabled) return null
          if ("metrics" in input && input.metrics && !metrics.available) return null
          const now = yield* Clock.currentTimeMillis
          // A disconnect after committing a revocation must not leave the exporter running.
          const value = yield* privacy
            .change(input, budgets.preserve(now), () => {
              readings.clear()
              remote.clear()
              dispatched.clear()
            })
            .pipe(
              Effect.tap(() =>
                Effect.gen(function* () {
                  if (!("metrics" in input || "clear" in input)) return
                  yield* metrics.enable(false)
                  if (privacy.current().metrics) yield* metrics.enable(true)
                }),
              ),
              Effect.uninterruptible,
            )
          yield* notify
          return value
        }),
        budget: Effect.fn("UsageMonitor.budget")(function* (input) {
          if (!flags.current().native_usage.enabled) return false
          if (!(yield* budgets.change(input, yield* registry.entries()))) return false
          yield* notify
          return true
        }),
        price: Effect.fn("UsageMonitor.price")(function* (input) {
          if (!flags.current().native_usage.enabled) return null
          const key = priceKey(input.providerID, input.modelID)
          if (input.change === undefined) return { price: prices.get(key) ?? null }
          if (input.change === null) {
            yield* kv.remove(key)
            prices.delete(key)
          } else {
            if (!(yield* models.get(input.providerID, input.modelID))) return null
            yield* kv.set(key, { ...input.change })
            prices.set(key, input.change)
          }
          yield* notify
          return { price: input.change }
        }),
        group: (input) => Effect.flatMap(strategies, (on) => (on ? group(input) : Effect.succeed(null))),
        choose: Effect.fn("UsageMonitor.choose")(function* (model) {
          if (UsageRegistry.local(model.providerID, model.settings, model.package))
            return (yield* UsageRouting.RetryRoute) ? (false as const) : undefined
          if (!(yield* strategies)) return (yield* UsageRouting.RetryRoute) ? (false as const) : undefined
          const target = { providerID: model.providerID, modelID: model.id, sessionID: yield* UsageRouting.Chat }
          const local = target.sessionID ? yield* group({ ...target, chatOnly: true }) : null
          const effective = local === null ? { ...target, sessionID: undefined } : target
          const config = local ?? (yield* group(effective))
          if (config === null) return (yield* UsageRouting.RetryRoute) ? (false as const) : undefined
          if (!config) return false as const
          return (
            (yield* decide(
              effective,
              config,
              UsageRouting.candidates(yield* registry.entries(), model, identify),
              false,
            )) ?? (false as const)
          )
        }),
        route: Effect.fn("UsageMonitor.route")(function* (input) {
          if (!flags.current().native_usage.enabled) return null
          const target = input.chatOnly ? input : { ...input, sessionID: undefined }
          const result = yield* group(target)
          const local = input.chatOnly && input.sessionID ? yield* group({ ...input, change: undefined }) : null
          const saved = local ?? (yield* group({ providerID: input.providerID, modelID: input.modelID }))
          const model = yield* models.get(input.providerID, input.modelID)
          const provider = yield* providers.get(input.providerID)
          const options =
            model && provider
              ? UsageRouting.candidates(
                  yield* registry.entries(),
                  {
                    ...model,
                    settings: Provider.mergeOverlay(provider.settings, Provider.modelSettings(model.settings)),
                  },
                  identify,
                )
              : []
          const enabled = yield* strategies
          const selected =
            enabled && saved
              ? yield* decide(local === null ? { ...target, sessionID: undefined } : target, saved, options, true)
              : undefined
          const active = options.find((item) => item.active)
          const supported =
            model &&
            input.providerID === "openai" &&
            options.some((item) => item.included) &&
            options.some((item) => !item.included)
          return {
            ...(supported && {
              ceiling: ceiling(model),
              spending: yield* budgets.spending(yield* Clock.currentTimeMillis),
            }),
            group: saved || null,
            chatOverride: local !== null,
            rejected: result === false,
            options: options.map(({ id, included }) => ({ id, included })),
            next: selected
              ? { id: selected.connection.id, reason: selected.reason }
              : (!enabled || saved === null) && active
                ? { id: active.id, reason: "active" as const }
                : undefined,
            last: yield* history.lastRoute(input),
          }
        }),
        recent: history.recent,
        analysis: Effect.fn("UsageMonitor.analysis")(function* (input) {
          if (!flags.current().native_usage.enabled) return null
          yield* prune(yield* Clock.currentTimeMillis)
          return yield* history.analysis(input)
        }),
        manualLimit: Effect.fn("UsageMonitor.manualLimit")(function* (input) {
          if (!flags.current().native_usage.enabled) return false
          const entries = yield* registry.entries()
          if (!entries.some((entry) => entry.connection.id === input.connectionID)) return false
          if (input.rpm !== undefined && (input.kind !== undefined || input.limit !== undefined)) return false
          const value = input.kind ? input.limit : input.rpm
          if (value === undefined) return false
          const key = prefix + input.connectionID + (input.kind && input.kind !== "rpm" ? `:${input.kind}` : "")
          yield* value === null ? kv.remove(key) : kv.set(key, value)
          yield* notify
          return true
        }),
        refresh: Effect.fn("UsageMonitor.refresh")(function* (id, manual = false) {
          if (!flags.current().native_usage.enabled || !privacy.current().remote) return
          const entries = yield* registry.entries()
          const selected = id === undefined ? entries : entries.filter((row) => row.connection.id === id)
          if (yield* remote.refresh(selected, manual)) yield* notify
        }),
        snapshot: Effect.fn("UsageMonitor.snapshot")(function* () {
          if (!flags.current().native_usage.enabled) return null
          const observedAt = yield* Clock.currentTimeMillis
          yield* prune(observedAt)
          const settings = privacy.current()
          const candidates = yield* registry.entries(() => true)
          const ids = candidates.map((entry) => entry.connection.id)
          const attempts = settings.analytics && ids.length ? yield* history.minute(observedAt, ids) : undefined
          const midnight = Math.floor(observedAt / 86_400_000) * 86_400_000
          const activity =
            settings.analytics && ids.length ? yield* history.activity(observedAt, midnight, ids) : undefined
          const entries = candidates.filter(
            ({ connection, route }) =>
              connection.method !== "keyless" ||
              route.provider?.id !== "opencode" ||
              route.provider.settings?.apiKey !== "public" ||
              activity?.has(connection.id) ||
              attempts?.has(connection.id),
          )
          const schedule = new Map<string, number>()
          const cached = yield* remote.cached(entries, schedule)
          const visible = new Set(entries.map((entry) => entry.connection.id))
          const limits = new Map(
            (settings.analytics && visible.size ? yield* KV.scanAll(kv, prefix) : [])
              .filter((row) => visible.has(row.key.slice(prefix.length).split(":")[0]))
              .map((row) => [row.key.slice(prefix.length), row.value]),
          )
          const additional = yield* history.manual(observedAt, limits)
          const snapshot = UsageMeasure.snapshot(
            entries.map(({ connection }) => {
              const requests = attempts?.get(connection.id)?.slice() ?? []
              const minute = UsageMeasure.minute(connection.id, requests.length, observedAt)
              const rpm = limits.get(connection.id)
              const manual: UsageLimits.Measurement[] =
                typeof rpm === "number" && Number.isSafeInteger(rpm) && rpm > 0
                  ? [{ ...minute, source: "manual", limit: rpm, remaining: Math.max(0, rpm - requests.length) }]
                  : []
              return {
                connection,
                remoteSource: schedule.has(connection.id) || undefined,
                refreshAt:
                  connection.needsAuth || !privacy.allows(connection.providerID ?? connection.integrationID)
                    ? undefined
                    : schedule.get(connection.id),
                requests,
                measurements: [
                  ...(settings.analytics ? [minute] : []),
                  ...manual,
                  ...(additional.get(connection.id) ?? []),
                  ...(cached.get(connection.id) ?? []),
                  ...(readings.get(connection.id) ?? []),
                  ...(settings.analytics
                    ? UsageMeasure.activity(connection.id, activity?.get(connection.id) ?? [], observedAt, midnight)
                    : []),
                ],
              }
            }),
            observedAt,
          )
          const rules = yield* budgets.list(observedAt, entries)
          const connected = new Set(entries.map((entry) => entry.connection.providerID))
          const tariffs = (connected.size ? yield* models.available() : []).flatMap((model) => {
            if (
              !connected.has(model.providerID) ||
              UsageRegistry.local(model.providerID, model.settings, model.package)
            )
              return []
            const period = catalog.period(model, observedAt)
            if (!period || prices.has(priceKey(model.providerID, model.id))) return []
            return [period]
          })
          return {
            ...snapshot,
            contractVersion: UsageLimits.contractVersion,
            serverVersion: app.version === "unknown" ? undefined : app.version,
            privacy: settings,
            metricsAvailable: metrics.available,
            ...(rules.length && { budgets: rules }),
            ...(tariffs.length && { tariffs }),
          }
        }),
        bind: (route, modelID, costs, reason, active, backup) => {
          if (!flags.current().native_usage.enabled && !backup) return
          const initial = identify(route).id
          const local = UsageRegistry.localRoute(route)
          const owner = local ? undefined : identify(route, "budget")
          const claude = route.provider?.id === "claude-agent"
          const settings = (route.model ?? route.provider)?.settings
          const rotates =
            claude && !settings?.apiKey && !settings?.authToken && configDirs(settings?.configDir).length > 1
          const codex = UsageSource.accepts(ChatGPTUsage.source, route)
          const copilot = route.provider?.id === "github-copilot" && route.integrationID === "github-copilot"
          const provider = route.provider?.id
          const mapped = provider ? remote.priceKey(provider, modelID) : undefined
          const slash = mapped?.indexOf("/") ?? -1
          const plan =
            !local &&
            (codex ||
              MiMoUsage.subscription(route) ||
              (provider === "openai" &&
                route.credential?.type === "oauth" &&
                route.credential.methodID === "chatgpt-token-sharing") ||
              (copilot && route.credential?.type === "oauth") ||
              (provider === "google-ai-plan" && route.credential?.type === "oauth") ||
              subscriptionSources.some((source) => UsageSource.accepts(source, route)))
          const reference =
            plan && provider === "google-ai-plan"
              ? "google"
              : plan && provider?.endsWith("-coding-plan")
                ? provider.slice(0, -"-coding-plan".length)
                : (route.model?.canonical ?? route.provider?.canonical ?? provider)
          const rate = reference
            ? (catalog.get(reference, modelID, route.model?.modelID, plan ? undefined : costs) ??
              (mapped && slash > 0 ? catalog.get(mapped.slice(0, slash), mapped.slice(slash + 1)) : undefined))
            : undefined
          return (origin, step) => {
            const identity = {
              local,
              connectionID: initial,
              budgetOwner: owner?.accountID ?? owner?.id ?? initial,
              reason,
              projectID: location.project.id,
              modelID,
              routedModelID: route.model?.modelID,
              geminiDeveloper: GeminiUsage.developer(route),
              gateway: UsageSource.accepts(VercelUsage.source, route),
              providerID: route.provider?.id,
            }
            let exhausted = false
            let vendor: ReturnType<typeof UsageTransport.vendor>
            const response = (status: number, headers: Readonly<Record<string, string>>, url?: string) => {
              if (local) return Effect.void
              const allowance =
                route.provider?.id === "google-ai-plan" ? headers["x-codeberth-google-allowance"] : undefined
              exhausted = status === 402 && allowance === "exhausted"
              if (exhausted || (status === 400 && allowance === "unsupported"))
                return record(identity.connectionID, modelID, "header", (now) =>
                  UsageTransport.response({ id: identity.connectionID, modelID }, exhausted ? 429 : 403, headers, now),
                )
              vendor =
                route.provider?.id === String(route.integrationID)
                  ? UsageTransport.vendor(route.integrationID, url)
                  : undefined
              return record(identity.connectionID, modelID, "header", (now) => [
                ...UsageTransport.response({ id: identity.connectionID, modelID }, status, headers, now, vendor),
                ...(codex ? ChatGPTUsage.headers(identity.connectionID, headers, now) : []),
                ...(copilot ? CopilotUsage.headers(identity.connectionID, headers, now) : []),
              ])
            }
            let generation: number | undefined
            let held: number | undefined
            let confirmRegion: (() => void) | undefined
            const ledger = UsageLedger.track(
              identity,
              costs,
              origin,
              step,
              (row, phase) => {
                if (phase === "start") {
                  generation = privacy.analytics()
                  confirmRegion = undefined
                }
                // A 2xx stream can still end in a provider authentication error.
                if (row.outcome === "completed" && row.status !== undefined && row.status >= 200 && row.status < 300)
                  confirmRegion?.()
                const write = save(row, phase, generation, active)
                if (
                  backup &&
                  phase === "finish" &&
                  held !== undefined &&
                  row.spend?.usd !== undefined &&
                  (row.spend.pricing === "provider" || (row.outcome === "completed" && row.spend.usd > 0))
                )
                  return Effect.andThen(budgets.settle(held, backup.amount, row.spend.usd), write)
                return write
              },
              (id) => {
                const custom = provider && prices.get(priceKey(provider, modelID))
                const subscription = claude && remote.claudePlan(id)
                if (custom)
                  return {
                    plan: plan || subscription,
                    custom: true,
                    rate: {
                      tariff: {
                        text: {
                          input: { price: custom.input, cache: { read: custom.read, write: custom.write } },
                          output: { price: custom.output, reasoning: custom.reasoning },
                        },
                      },
                    },
                  }
                return subscription
                  ? {
                      plan: true,
                      rate: catalog.get("anthropic", (route.model?.modelID ?? modelID).replace(/\[1m\]$/, "")),
                    }
                  : { rate, plan }
              },
            )
            let sent = false
            let received = false
            // Polling, retrieving and cancelling a job already submitted must remain possible.
            const check = Effect.gen(function* () {
              if (origin.operation.startsWith("video-")) return
              const expected = step.expected
              if (
                expected &&
                (identity.connectionID !== expected.connectionID ||
                  identity.providerID !== expected.model.providerID ||
                  identity.modelID !== expected.model.id ||
                  !(yield* expected.valid))
              )
                return yield* new AIError({
                  reason: new InvalidRequestError({ parameter: "usage.recovery", message: "Quota recovery cancelled" }),
                })
              if (local && !backup) return
              if (!(yield* budgets.blocked(yield* Clock.currentTimeMillis, identity))) return
              return yield* new AIError({
                reason: new InvalidRequestError({
                  parameter: "usage.budget",
                  message: "Local spending limit reached. Open Usage to change the budget or wait for it to reset.",
                }),
              })
            })
            const begin = Effect.gen(function* () {
              sent = true
              received = false
              yield* ledger.begin
            })
            return {
              ledger,
              // Claude selects the actual folder inside its SDK, before each invocation.
              preflight: rotates ? Effect.void : check,
              accounts: claude
                ? () => {
                    sent = true
                    return {
                      select: (folder) =>
                        Effect.gen(function* () {
                          identity.connectionID = identify({ ...route, folder }).id
                          const account = identify({ ...route, folder }, "budget")
                          identity.budgetOwner = account.accountID ?? account.id
                          yield* check
                          yield* begin
                        }),
                      rejected: (info, status) => {
                        if (status !== undefined) ledger.status(status)
                        return record(identity.connectionID, modelID, "sdk", (now) =>
                          UsageTransport.claude(identity.connectionID, info ?? { status: "rejected" }, now),
                        )
                      },
                    }
                  }
                : undefined,
              http: (request, next) =>
                Effect.gen(function* () {
                  yield* check
                  if (backup) {
                    const now = yield* Clock.currentTimeMillis
                    if (
                      sent ||
                      origin.operation !== "chat" ||
                      !backup.approved ||
                      identity.connectionID !== backup.id ||
                      request.url !== `${ChatGPTUsage.apiBase}/responses` ||
                      !(yield* backup.valid) ||
                      !(yield* budgets.reserve(now, backup, backup.amount))
                    )
                      return yield* new AIError({
                        reason: new InvalidRequestError({
                          parameter: "usage.budget",
                          message: "API backup unavailable. Check Usage.",
                        }),
                      })
                    held = now
                    backup.approved = false
                  }
                  yield* begin
                  if (!local && route.connection?.type === "env")
                    confirmRegion = remote.prepareRegion(route, request.url, request.headers)
                  const result = yield* next(request)
                  received = true
                  ledger.status(result.status)
                  yield* response(result.status, result.headers, request.url)
                  return result
                }),
              opened: (headers) => {
                if (sent) return Effect.void
                return begin.pipe(Effect.andThen(response(200, headers ?? {})))
              },
              sdk: (info) => {
                if (local || info === undefined) return Effect.void
                const id = identity.connectionID
                if (codex) return record(id, modelID, "sdk", (now) => ChatGPTUsage.notification(id, info, now))
                if (claude) return record(id, modelID, "sdk", (now) => UsageTransport.claude(id, info, now))
                return Effect.void
              },
              failed: (error) =>
                Effect.gen(function* () {
                  if (!(error instanceof AIError)) return
                  const kind = error.details.kind
                  if (
                    !sent &&
                    (error.status ||
                      error.partial ||
                      ["rate-limit", "network", "timeout", "quota-exceeded"].includes(kind))
                  )
                    yield* begin
                  if (error.status) ledger.status(error.status)
                  ledger.partial(error.partial?.usage)
                  if (local) return
                  if (received && exhausted && kind === "quota-exceeded") return
                  const quota =
                    vendor === "cerebras" ? UsageTransport.cerebras(error) : AlibabaUsage.failure(route, error)
                  if (quota)
                    return yield* record(identity.connectionID, modelID, "failure", (now) =>
                      UsageTransport.failed(
                        { id: identity.connectionID, modelID },
                        error,
                        now,
                        received,
                        "limited",
                      ).map((item) => ({ ...item, ...quota })),
                    )
                  const reason =
                    error.status !== 429
                      ? undefined
                      : vendor === "bedrock" && error.code === "ModelNotReadyException"
                        ? "unavailable"
                        : GlmUsage.failure(route, error.code)
                  if (
                    reason ||
                    kind === "network" ||
                    kind === "timeout" ||
                    kind === "quota-exceeded" ||
                    (kind === "rate-limit" && !error.status)
                  )
                    return yield* record(identity.connectionID, modelID, "failure", (now) =>
                      UsageTransport.failed({ id: identity.connectionID, modelID }, error, now, received, reason),
                    )
                  if (!received && error.status) yield* response(error.status, error.reason.http?.headers ?? {})
                }).pipe(Effect.ignoreCause),
            }
          }
        },
      })
    }),
  ),
})
