export * as UsageRemote from "./remote.js"

import type { UsageLimits } from "@opencode/schema/usage-limits"
import { makeLocationNode } from "@opencode/util/effect/app-node"
import { httpClient } from "@opencode/util/effect/app-node-platform"
import { Global } from "@opencode/util/global"
import { CustomUsage } from "./custom.js"
import { UsageHistory } from "./history.js"
import { UsagePrivacy } from "./privacy.js"
import { inArray } from "drizzle-orm"
import { Clock, Context, Deferred, Effect, Layer, Option, Schema, Semaphore } from "effect"
import { HttpClient } from "effect/http"
import { Credential } from "../credential.js"
import { App } from "../app.js"
import { DatabaseBatch } from "../database/batch.js"
import { Database } from "../database/database.js"
import { Environment } from "../environment/index.js"
import type { ClaudeIO } from "../plugin/provider/claude-agent/claude/io.js"
import { Provider } from "../provider.js"
import { Integration } from "../integration.js"
import { KV } from "../kv.js"
import { KVTable } from "../kv/sql.js"
import { UsageMeasure } from "./measure.js"
import { ChatGPTUsage } from "./chatgpt.js"
import { ClaudeUsage } from "./claude.js"
import { AntigravityUsage } from "./antigravity.js"
import { CopilotUsage } from "./copilot.js"
import { OpenRouterUsage } from "./openrouter.js"
import { DeepSeekUsage } from "./deepseek.js"
import { OllamaUsage } from "./ollama.js"
import { LocalAIUsage } from "./localai.js"
import { FireworksUsage } from "./fireworks.js"
import { MistralUsage } from "./mistral.js"
import { VercelUsage } from "./vercel.js"
import { ChutesUsage } from "./chutes.js"
import { SyntheticUsage } from "./synthetic.js"
import { KiloUsage } from "./kilo.js"
import { NanoGPTUsage } from "./nanogpt.js"
import { MiMoUsage } from "./mimo.js"
import { GeminiUsage } from "./gemini.js"
import { GoUsage } from "./go.js"
import { GlmUsage } from "./glm.js"
import { MiniMaxUsage } from "./minimax.js"
import { MoonshotUsage } from "./moonshot.js"
import { ConsoleUsage } from "./console.js"
import { UsageRegistry } from "./registry.js"
import { UsageSource } from "./source.js"

type Reading = UsageLimits.Measurement
type Target = { key: string; entry: UsageRegistry.Entry; source: UsageSource.Adapter | "claude-login" | "agy-acp" }
const Record = Schema.toCodecJson(
  Schema.Struct({
    next: Schema.Finite,
    inventoryRetryAt: Schema.optional(Schema.Finite),
    failures: Schema.Int,
    readings: Schema.Array(UsageMeasure.Input),
  }),
)
const decode = Schema.decodeUnknownOption(Record)
const encode = Schema.encodeSync(Record)

export class Service extends Context.Service<
  Service,
  {
    cached: (
      entries: readonly UsageRegistry.Entry[],
      schedule?: Map<string, number>,
    ) => Effect.Effect<Map<string, Reading[]>>
    priceKey: (provider: string, model: string) => string | undefined
    claudePlan: (connectionID: string) => boolean
    prepareRegion: (
      route: UsageRegistry.Route,
      url: string,
      headers: Readonly<Record<string, string>>,
    ) => (() => void) | undefined
    probe: (entry: UsageRegistry.Entry, mode: "cached" | "due" | "confirm") => Effect.Effect<boolean | undefined>
    clear: () => void
    refresh: (
      entries: readonly UsageRegistry.Entry[],
      manual: boolean,
      officialOnly?: boolean,
    ) => Effect.Effect<boolean>
  }
>()("@opencode/UsageRemote") {}

type Source =
  | UsageSource.Adapter
  | ((route: UsageRegistry.Route, version: string, scope: string) => UsageSource.Adapter)

export function configured(sources: readonly Source[], claude?: ClaudeIO.Interface) {
  return makeLocationNode({
    service: Service,
    deps: [
      httpClient,
      App.node,
      Database.node,
      KV.node,
      Integration.node,
      UsageRegistry.identity,
      UsageRegistry.scopeKey,
      Environment.node,
      Global.node,
      UsageHistory.node,
      UsagePrivacy.node,
      CustomUsage.settings,
    ],
    layer: Layer.effect(
      Service,
      Effect.gen(function* () {
        const db = (yield* Database.Service).db
        const kv = yield* KV.Service
        const http = yield* HttpClient.HttpClient
        const app = yield* App.Service
        const integration = yield* Integration.Service
        const identify = yield* UsageRegistry.Identity
        const scope = yield* UsageRegistry.ScopeKey
        const environment = yield* Environment.Service
        const global = yield* Global.Service
        const history = yield* UsageHistory.Service
        const privacy = yield* UsagePrivacy.Service
        const settings = yield* CustomUsage.Settings
        const custom = () => (environment.local ? settings.current() : [])
        // External CLI profiles can change owners outside Codeberth. Never restore them across runtimes.
        const external = new Map<string, typeof Record.Type>()
        const regions = new Set<string>()
        const pending = new Map<string, { done: Deferred.Deferred<boolean>; scheduled: boolean }>()
        const slots = yield* Semaphore.make(3)

        // A schedule change applies to the current cache. It never prolongs freshness or shortens backoff.
        function due(record: typeof Record.Type, profile: boolean) {
          const settings = privacy.current().polling
          const interval = profile ? settings?.claudeIntervalMs : settings?.intervalMs
          if (!interval || record.failures || !record.readings.length) return record.next
          return Math.min(
            ...record.readings.map((item) => {
              const at = item.successfulAt ?? item.observedAt
              const reset = item.resetsAt ?? (item.window.type === "fixed" ? item.window.end : undefined)
              return Math.min(
                at + interval,
                reset && reset > at ? reset : Infinity,
                item.refill && item.refill.at > at ? item.refill.at : Infinity,
              )
            }),
          )
        }

        const targets = (entries: readonly UsageRegistry.Entry[]) =>
          entries.flatMap<Target>((entry) => {
            const route = entry.route
            const config = route.model ?? route.provider
            if (route.integrationID === AntigravityUsage.id) {
              if (
                !environment.local ||
                config ||
                !entry.connection.active ||
                route.credential?.type !== "external" ||
                route.credential.methodID !== AntigravityUsage.method
              )
                return []
              return [{ entry, source: "agy-acp", key: `usage:remote:1:${scope}:${entry.connection.id}:agy-acp` }]
            }
            if (
              environment.local &&
              route.integrationID === "claude-agent" &&
              route.provider?.id === Provider.ID.claudeAgent &&
              route.provider.package === Provider.aisdk("@opencode/claude-agent") &&
              route.credential?.type === "external" &&
              route.credential.methodID === "claude-login" &&
              !config?.settings?.apiKey &&
              !config?.settings?.authToken &&
              !config?.settings?.baseURL &&
              !Object.keys(config?.headers ?? {}).length
            )
              return [
                { entry, source: "claude-login", key: `usage:remote:1:${scope}:${entry.connection.id}:claude-login` },
              ]
            return [...sources, ...CustomUsage.adapters(custom(), entry, scope)]
              .map((source) => (typeof source === "function" ? source(route, app.version, scope) : source))
              .filter(
                (source) =>
                  (!source.envPath || route.connection?.type !== "env" || regions.has(entry.connection.id)) &&
                  UsageSource.accepts(source, route),
              )
              .map((source) => ({
                entry,
                source,
                key: `usage:remote:1:${scope}:${entry.connection.id}:${source.custom?.id ?? source.endpoint}`,
              }))
          })

        const cached = Effect.fn("UsageRemote.cached")(function* (
          entries: readonly UsageRegistry.Entry[],
          schedule?: Map<string, number>,
        ) {
          const ids = new Map<string, string>()
          const result = new Map<string, Reading[]>()
          const include = (id: string, record?: typeof Record.Type, profile = false) => {
            if (schedule) schedule.set(id, Math.min(schedule.get(id) ?? Infinity, record ? due(record, profile) : 0))
            if (record) result.set(id, [...(result.get(id) ?? []), ...record.readings])
          }
          if (privacy.current().analytics && custom().some((row) => row.mode === "local-estimate")) {
            const now = yield* Clock.currentTimeMillis
            for (const entry of entries) {
              const rows = yield* CustomUsage.estimates(custom(), entry, now, history)
              if (rows.length) result.set(entry.connection.id, rows)
            }
          }
          for (const target of targets(entries)) {
            const connection = target.entry.connection
            if (typeof target.source !== "string" && !target.source.custom) {
              ids.set(target.key, connection.id)
              continue
            }
            if (connection.needsAuth) external.delete(target.key)
            include(connection.id, external.get(target.key), target.source === "claude-login")
          }
          for (const batch of DatabaseBatch.batches([...ids.keys()], 1)) {
            const rows = yield* db
              .select({ key: KVTable.key, value: KVTable.value })
              .from(KVTable)
              .where(inArray(KVTable.key, batch))
              .all()
              .pipe(Effect.orDie)
            for (const row of rows) {
              const id = ids.get(row.key)
              const record = Option.getOrUndefined(decode(row.value))
              if (!id) continue
              include(id, record)
              ids.delete(row.key)
            }
          }
          for (const id of ids.values()) include(id)
          return result
        })

        const load = Effect.fn("UsageRemote.load")(function* (target: Target, manual: boolean | "confirm") {
          const entry = target.entry
          if (!privacy.allows(entry.connection.providerID ?? entry.connection.integrationID)) return false
          const generation = privacy.remote()
          if (generation === undefined) return false
          const timeout = privacy.current().polling?.timeoutMs ?? 10_000
          const profile = target.source === "claude-login"
          const volatile = typeof target.source === "string" || target.source.custom !== undefined
          const previous = volatile
            ? external.get(target.key)
            : Option.getOrUndefined(decode(yield* kv.get(target.key)))
          const now = yield* Clock.currentTimeMillis
          if (
            previous &&
            !(profile && target.entry.connection.needsAuth) &&
            (((!manual || (manual === "confirm" && previous.failures)) && due(previous, profile) > now) ||
              previous.readings.some((v) => (v.retryAt ?? 0) > now))
          )
            return false
          const route = entry.route
          // Resolve just this issuer's saved connection. Never select it as the global active account.
          if (generation !== privacy.remote()) return false
          const credential =
            route.connection &&
            route.credential?.type === "oauth" &&
            !entry.connection.needsAuth &&
            Credential.expiring(route.credential, now)
              ? yield* integration.connection.resolve(route.connection).pipe(
                  Effect.timeoutOption(timeout),
                  Effect.map(Option.getOrUndefined),
                  Effect.catch(() => Effect.succeed(undefined)),
                )
              : route.credential
          const renewed = { ...route, credential: credential ?? route.credential }
          if (generation !== privacy.remote() || identify(renewed).id !== entry.connection.id) return false
          const readings = yield* target.source === "claude-login"
            ? ClaudeUsage.read(entry, claude, timeout)
            : target.source === "agy-acp"
              ? AntigravityUsage.read(global.home, entry.connection.id, timeout)
              : UsageSource.read(
                  http,
                  { ...entry, route: renewed },
                  target.source,
                  timeout,
                  () => generation === privacy.remote(),
                )
          const index = readings.findIndex((row) => row.resource === "resets" && (row.remaining ?? 0) > 0)
          const inventory =
            target.source === ChatGPTUsage.source &&
            index >= 0 &&
            generation === privacy.remote() &&
            (previous?.inventoryRetryAt ?? 0) <= now
              ? yield* UsageSource.read(http, { ...entry, route: renewed }, ChatGPTUsage.inventory, timeout).pipe(
                  Effect.timeoutOrElse({ duration: "2 seconds", orElse: () => Effect.succeed([]) }),
                  Effect.map((rows) => rows[0]),
                )
              : undefined
          if (inventory?.resetCredits) {
            const count = readings[index]
            const resetCredits = inventory.resetCredits.slice(0, count.remaining)
            readings[index] = {
              ...count,
              resetCredits,
              freshUntil: Math.min(count.freshUntil ?? Infinity, resetCredits[0]?.expiresAt ?? Infinity),
            }
          }
          return yield* privacy.write(
            Effect.gen(function* () {
              if (generation !== privacy.remote()) return false
              if (!readings.length) {
                if (typeof target.source === "string") return external.delete(target.key)
                if (!target.source.empty || !UsageSource.accepts(target.source, renewed)) return false
                yield* kv.set(target.key, encode({ next: now + 300_000, failures: 0, readings: [] }))
                return true
              }
              const issue = readings.find((item) => item.error)
              const failures = issue ? (previous?.failures ?? 0) + 1 : 0
              const at = Math.max(now, readings[0].observedAt)
              if (
                issue &&
                previous &&
                typeof target.source !== "string" &&
                !readings.some((item) => item.successfulAt !== undefined)
              ) {
                for (const value of previous.readings) {
                  if (value.successfulAt === undefined) continue
                  readings.push({
                    ...value,
                    state: "stale",
                    error: issue.error,
                    observedAt: at,
                    retryAt: issue.retryAt,
                  })
                }
              }
              const next = issue
                ? Math.max(issue.retryAt ?? 0, at + Math.min(900_000, 15_000 * 2 ** (failures - 1)))
                : Math.min(
                    ...readings.map((item) =>
                      Math.min(
                        // Keep expired readings stale, but allow the provider time to publish the next period.
                        item.freshUntil && item.freshUntil > at ? item.freshUntil : at + 300_000,
                        item.resetsAt && item.resetsAt > at ? item.resetsAt : Infinity,
                      ),
                    ),
                  )
              if (volatile) external.set(target.key, { next, failures, readings })
              else
                yield* kv.set(
                  target.key,
                  encode({
                    next,
                    failures,
                    readings,
                    inventoryRetryAt:
                      inventory?.retryAt ??
                      ((previous?.inventoryRetryAt ?? 0) > now ? previous?.inventoryRetryAt : undefined),
                  }),
                )
              return true
            }),
          )
        })

        const one = (target: Target, manual: boolean | "confirm"): Effect.Effect<boolean> =>
          Effect.suspend(() => {
            const existing = pending.get(target.key)
            if (existing) {
              const generation = privacy.remote()
              return Deferred.await(existing.done).pipe(
                // A scheduled cache hit cannot stand in for a fresh confirmation or manual read.
                Effect.flatMap((changed) => {
                  if (changed || !existing.scheduled || !manual || generation !== privacy.remote())
                    return Effect.succeed(false)
                  return one(target, manual)
                }),
              )
            }
            const done = Deferred.makeUnsafe<boolean>()
            pending.set(target.key, { done, scheduled: !manual })
            return slots.withPermit(load(target, manual)).pipe(
              Effect.catchDefect(() => Effect.succeed(false)),
              Effect.onExit((exit) => {
                pending.delete(target.key)
                return Deferred.done(done, exit)
              }),
            )
          })

        return Service.of({
          clear: () => {
            regions.clear()
            external.clear()
          },
          prepareRegion(route, url, headers) {
            if (route.connection?.type !== "env" || route.credential?.type !== "key" || !route.credential.key) return
            const generation = privacy.remote()
            if (!generation || !privacy.allows(route.integrationID)) return
            const key = route.credential.key
            if (headers.authorization !== `Bearer ${key}` && headers["x-api-key"] !== key) return
            const path = url.split("?", 1)[0]
            if (
              sources.some(
                (source) =>
                  typeof source !== "function" &&
                  source.envPath &&
                  source.bases.some((base) => path === base + source.envPath) &&
                  UsageSource.accepts(source, route),
              )
            )
              return () => {
                if (generation === privacy.remote()) regions.add(identify(route).id)
              }
          },
          claudePlan: (id) =>
            external
              .get(`usage:remote:1:${scope}:${id}:claude-login`)
              ?.readings.some((item) => !!item.plan && item.state === "known") ?? false,
          priceKey(provider, model) {
            for (const row of custom()) {
              if (
                row.mode !== "local-estimate" ||
                row.providerId !== provider ||
                (row.modelIds && !row.modelIds.includes(model))
              )
                continue
              if (row.pricingModelMap && Object.hasOwn(row.pricingModelMap, model)) return row.pricingModelMap[model]
            }
          },
          cached,
          probe: (entry, mode) => {
            const matches = targets([entry]).filter(({ source }) =>
              typeof source === "string" ? source === "claude-login" : !source.custom && source.recovery,
            )
            if (matches.length !== 1) return Effect.succeed(undefined)
            if (mode === "cached") return Effect.succeed(false)
            return one(matches[0], mode === "confirm" ? "confirm" : false)
          },
          refresh: (entries, manual, officialOnly) =>
            Effect.forEach(
              targets(entries),
              (target) =>
                officialOnly && typeof target.source !== "string" && target.source.custom
                  ? Effect.succeed(false)
                  : one(target, manual),
              {
                concurrency: 3,
              },
            ).pipe(Effect.map((changed) => changed.some(Boolean))),
        })
      }),
    ),
  })
}

export const node = configured([
  ChatGPTUsage.source,
  CopilotUsage.forRoute,
  OpenRouterUsage.key,
  OpenRouterUsage.credits,
  DeepSeekUsage.source,
  OllamaUsage.balance,
  LocalAIUsage.source("localhost"),
  LocalAIUsage.source("127.0.0.1"),
  FireworksUsage.source,
  MistralUsage.source,
  VercelUsage.credits,
  ChutesUsage.balance,
  ChutesUsage.subscription,
  SyntheticUsage.source,
  KiloUsage.balance,
  NanoGPTUsage.balance,
  NanoGPTUsage.subscription,
  NanoGPTUsage.spend,
  MiMoUsage.cloud,
  MiMoUsage.plan("cn"),
  MiMoUsage.plan("sgp"),
  MiMoUsage.plan("ams"),
  GoUsage.source,
  GlmUsage.source("zai"),
  GlmUsage.source("zhipu"),
  GlmUsage.source("zai", true),
  GlmUsage.source("zhipu", true),
  MiniMaxUsage.source("io"),
  MiniMaxUsage.source("cn"),
  MiniMaxUsage.balance("io"),
  MiniMaxUsage.balance("cn"),
  MoonshotUsage.source("ai", false),
  MoonshotUsage.source("cn", false),
  MoonshotUsage.source("ai", true),
  MoonshotUsage.source("cn", true),
  ConsoleUsage.go,
  ConsoleUsage.budgets,
  ConsoleUsage.billing("billing/status"),
  ConsoleUsage.billing("billing/account"),
  ConsoleUsage.billing("billing/auto-recharge"),
  ConsoleUsage.billing("usage/cost-by-day"),
  (_, version) => GeminiUsage.plan(version),
])
