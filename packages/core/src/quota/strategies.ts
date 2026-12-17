export * as Strategies from "./strategies.js"

import { UsageLimits } from "@opencode/schema/usage-limits"
import type { Session } from "@opencode/schema/session"
import type { Model } from "@opencode/schema/model"
import { Effect, Schema } from "effect"
import { KV } from "../kv.js"
import { Location } from "../location.js"
import { SessionStore } from "../session/store.js"
import { SessionFolder } from "../session/folder.js"
import { PromptInput } from "@opencode/schema/prompt-input"

const profiles = Schema.is(UsageLimits.Profile)
const ordered = Schema.is(UsageLimits.RecoveryOrder)
const priorities = Schema.is(UsageLimits.ProviderOrder)
export const enabledKey = "quota:settings:global:strategiesEnabled"
const orders = {
  economy: ["free", "subscription", "wait", "reset"],
  balanced: ["subscription", "free", "reset", "wait"],
  continuous: ["reset", "subscription", "free", "wait"],
  manual: ["subscription", "free", "reset", "wait"],
  custom: ["subscription", "free", "reset", "wait"],
} as const satisfies Record<UsageLimits.Profile, readonly UsageLimits.RecoveryAction[]>

// Never silently migrate a legacy permission to spend into another profile.
function setting(strategy: UsageLimits.Strategy, profile: UsageLimits.Profile) {
  return strategy === "autoReset" || strategy === "toolReset" ? `${profile}:${strategy}` : strategy
}

// Each toggle has its own row. An explicit false must survive changes at wider scopes.
export const settings = Effect.fn("Strategies.settings")(function* (input: UsageLimits.StrategyInput) {
  const kv = yield* KV.Service
  const location = yield* Location.Service
  const store = yield* SessionStore.Service
  const scopes = ["global"]
  const folder =
    input.scope === "session" && input.sessionID && input.folderProfile === undefined
      ? yield* kv.get(SessionFolder.key(input.sessionID))
      : undefined
  const profileOverride =
    input.folderProfile !== undefined
      ? input.folderProfile
      : Schema.is(PromptInput.Folder)(folder) && folder.projectID === location.project.id
        ? folder.profile
        : undefined
  const project = location.project.id
  if (input.scope !== "global") scopes.push(`project:${project === "global" ? location.directory : project}`)
  if (input.scope === "session") {
    if (!input.sessionID) return null
    const parents: string[] = []
    let id: Session.ID | undefined = input.sessionID
    while (id) {
      const session: Session.Info | undefined = yield* store.get(id)
      if (!session || parents.includes(id)) return null
      // The bound Location resolves the current project; a session may predate Git initialization.
      if (session.location.directory !== location.directory || session.location.workspaceID !== location.workspaceID) {
        if (!parents.length) return null
        break
      }
      parents.push(id)
      id = session.parentID
    }
    scopes.push(...parents.reverse().map((id) => `session:${project}:${id}`))
  }
  const prefixes = scopes.map((scope) => `quota:settings:${encodeURIComponent(scope)}:`)
  const layers = yield* Effect.forEach(prefixes, (prefix) =>
    KV.scanAll(kv, prefix).pipe(
      Effect.map((rows) => new Map(rows.map((row) => [row.key.slice(prefix.length), row.value]))),
    ),
  )
  const folderLayer = new Map<string, KV.Value>()
  if (input.scope === "session" && profileOverride) {
    folderLayer.set("profile", profileOverride)
    layers.splice(2, 0, folderLayer)
  }
  layers.reverse()
  const current = layers[0]!
  const get = (key: string) => layers.find((layer) => layer.has(key))?.get(key)
  const selected = (): UsageLimits.Profile => {
    const stored = get("profile")
    return profiles(stored) ? stored : "balanced"
  }
  const change = input.change
  if (change && "strategiesEnabled" in change) {
    if (input.scope !== "global") return null
    yield* kv.set(enabledKey, change.strategiesEnabled)
    current.set("strategiesEnabled", change.strategiesEnabled)
  } else if (change) {
    if ("forProfile" in change && change.forProfile !== selected()) return null
    const [key, value] =
      "profile" in change
        ? (["profile", change.profile] as const)
        : "providers" in change
          ? (["providers", change.providers] as const)
          : "order" in change
            ? (["order", change.order] as const)
            : "minutes" in change
              ? (["minutes", change.minutes] as const)
              : ([setting(change.strategy, selected()), change.enabled] as const)
    const path = prefixes.at(-1)! + key
    if (value === null) {
      yield* kv.remove(path)
      current.delete(key)
    } else {
      yield* kv.set(path, value)
      current.set(key, value)
    }
  }
  const profile = selected()
  function source(key: string) {
    const index = layers.findIndex((layer) => layer.has(key))
    if (index === 0) return input.scope
    if (layers[index] === folderLayer) return "folder"
    if (index < 0 || index === layers.length - 1) return "global"
    return index === layers.length - 2 ? "project" : "parent"
  }
  const order = get("order")
  const providers = get("providers")
  const policy = {
    strategiesEnabled: layers.at(-1)?.get("strategiesEnabled") !== false,
    profile,
    source: source("profile"),
    resetSource: source(setting("autoReset", profile)),
    order: profile === "custom" && ordered(order) ? order : orders[profile],
    orderInherited: input.scope !== "global" && !current.has("order"),
    ...(priorities(providers) ? ({ providers, providersSource: source("providers") } as const) : {}),
  } as const
  const minutes = layers.find((layer) => layer.has("minutes"))?.get("minutes")
  const wait = {
    minutes: typeof minutes === "number" ? minutes : 15,
    inherited: input.scope !== "global" && !layers[0]!.has("minutes"),
  }
  return UsageLimits.Strategy.literals.map((strategy) => ({
    strategy,
    enabled:
      (strategy === "autoReset" || strategy === "toolReset") && source("profile") === "folder"
        ? false
        : (get(setting(strategy, profile)) ?? (strategy === "wait" || strategy === "resume")) === true,
    inherited: input.scope !== "global" && !current.has(setting(strategy, profile)),
    ...(strategy === "status" ? { policy } : {}),
    ...(strategy === "wait" ? { wait } : {}),
  }))
})

export function policy(settings: readonly UsageLimits.StrategySetting[] | null) {
  const active = settings?.find((row) => row.policy)?.policy
  return active?.strategiesEnabled === false ? undefined : active
}

export function enabled(settings: readonly UsageLimits.StrategySetting[] | null, strategy: UsageLimits.Strategy) {
  if (settings?.some((row) => row.policy?.strategiesEnabled === false)) return false
  return settings?.some((item) => item.strategy === strategy && item.enabled) ?? false
}

export function wait(settings: readonly UsageLimits.StrategySetting[] | null, delay?: number) {
  if (!enabled(settings, "wait")) return
  const limit = settings?.find((item) => item.strategy === "wait" && item.enabled)?.wait
  if (limit && delay !== undefined && delay > 0 && delay <= limit.minutes * 60_000) return Math.ceil(delay)
}

export function free(cost: Model.Info["cost"]) {
  return (
    cost.length > 0 &&
    cost.every((tier) => tier.input === 0 && tier.output === 0 && tier.cache.read === 0 && tier.cache.write === 0)
  )
}

export function candidates(
  models: readonly Model.Info[],
  current: Model.Ref,
  cards: readonly UsageLimits.Subscription[],
  tokens: number,
  purpose: "continuation" | "delegation" | "text" = "continuation",
  providers: readonly string[] = [],
) {
  const rank = new Map(providers.map((id, i) => [id, i]))
  const available = alternatives(cards, current.providerID)
  const go = current.providerID === "opencode-go" || cards.some((card) => card.providerID === "opencode-go")
  const primary = models.find((item) => item.id === current.id && item.providerID === current.providerID)
  return models
    .flatMap<{ ref: Model.Ref; action: "subscription" | "free"; remaining: number }>((model) => {
      if (
        !model.enabled ||
        model.status !== "active" ||
        !model.capabilities.tools ||
        !model.capabilities.output.includes("text")
      )
        return []
      if (model.id === current.id && model.providerID === current.providerID) return []
      if (tokens > Math.min(model.limit.input ?? Infinity, model.limit.context - model.limit.output)) return []
      const inputs = purpose === "continuation" ? (primary?.capabilities.input ?? ["text"]) : (["text"] as const)
      if (!inputs.every((input) => model.capabilities.input.includes(input))) return []
      const ref = { providerID: model.providerID, id: model.id }
      const quota = available.find((item) => item.provider === model.providerID)
      // A dashboard card is not an account binding. Never route on a sibling account's allowance.
      if (cards.filter((card) => providerID(card.providerID) === model.providerID).length > 1) return []
      if (
        quota &&
        model.providerID === "openai" &&
        rank.has("openai") &&
        model.cost.length === 0 &&
        cards.some((card) => card.providerID === "openai" && card.cardID?.startsWith("openai:"))
      )
        return [{ ref, action: "subscription" as const, remaining: quota.remainingPercent }]
      // This separate OAuth-only integration explicitly publishes [] for plan models.
      if (quota && model.providerID === "google-ai-plan" && model.cost.length === 0)
        return [{ ref, action: "subscription" as const, remaining: quota.remainingPercent }]
      // Unknown prices and zero-cost input alone are not free inference.
      if (!free(model.cost)) return []
      if (quota && codingPlan(model.providerID))
        return [{ ref, action: "subscription" as const, remaining: quota.remainingPercent }]
      if (!go && model.providerID === "opencode" && model.id.endsWith("-free")) {
        if (!quota && cards.some((item) => item.providerID === model.providerID)) return []
        return [{ ref, action: "free" as const, remaining: quota?.remainingPercent ?? 0 }]
      }
      return []
    })
    .sort(
      (a, b) =>
        (rank.get(a.ref.providerID) ?? providers.length) - (rank.get(b.ref.providerID) ?? providers.length) ||
        b.remaining - a.remaining,
    )
}

export const retry = Effect.fn("Strategies.retry")(function* <R>(
  read: Effect.Effect<readonly UsageLimits.StrategySetting[] | null, never, R>,
  retryAfterMs: number | undefined,
  reset?: Effect.Effect<string, never, R>,
  switchTo?: (action: "free" | "subscription") => boolean,
  choice?: string,
) {
  const settings = yield* read
  const active = policy(settings)
  if (choice && active?.profile !== "manual") return
  const delay = wait(settings, retryAfterMs)
  for (const action of active?.order ?? (["wait", "reset"] as const)) {
    if (active?.profile === "manual" && action !== choice) continue
    if (action === "wait" && delay !== undefined) return delay
    if ((action === "free" || action === "subscription") && switchTo?.(action)) return 0
    if (action !== "reset" || !reset || !enabled(settings, "autoReset")) continue
    const result = yield* reset
    if (result === "uncertain") return "stop" as const
    if (result !== "reset") continue
    if (active?.profile === "manual" || enabled(yield* read, "resume")) return 0
    return "stop" as const
  }
})

function providerID(id: string) {
  if (id === "copilot") return "github-copilot"
  if (id === "zai") return "zai-coding-plan"
  if (id === "zhipu") return "zhipuai-coding-plan"
  return id
}

function codingPlan(provider: string) {
  return provider === "zai-coding-plan" || provider === "zhipuai-coding-plan"
}

export function canSwitchTo(id: string, current: string) {
  const provider = providerID(id)
  return provider !== providerID(current) && codingPlan(provider)
}

export function alternatives(cards: readonly UsageLimits.Subscription[], current: string) {
  return cards
    .flatMap((card) => {
      const provider = providerID(card.providerID)
      // Antigravity is a separate ACP agent, not a model route for this session.
      if (provider === "google-antigravity") return []
      if (provider === current || card.stale || card.billing === "metered" || card.retryAt !== undefined) return []
      if (card.windows.some((window) => window.kind === "rate_limit" && !window.remainingPercent)) return []
      const windows = card.windows.filter((window) => window.kind === "quota")
      if (
        !windows.length ||
        !windows.every((window) => window.remainingPercent !== undefined && window.remainingPercent > 0)
      )
        return []
      return [{ provider, remainingPercent: Math.min(...windows.map((window) => window.remainingPercent!)) }]
    })
    .sort((a, b) => b.remainingPercent - a.remainingPercent)
}
