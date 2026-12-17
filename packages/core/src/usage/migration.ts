export * as UsageMigration from "./migration.js"

import { createHash } from "node:crypto"
import { Schema } from "effect"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { applyEdits, modify, parse, type ParseError } from "jsonc-parser"
import { CustomUsage } from "./custom.js"

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const strings = Schema.is(Schema.Array(Schema.String))
const bool = (value: unknown) => (typeof value === "boolean" ? value : undefined)
const integer = (value: unknown, min: number, max = 2147483647) =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : undefined

const aliases = new Map([
  ["copilot", "github-copilot"],
  ["google-gemini-cli", "google-ai-plan"],
  ["google-agy", "google-antigravity"],
  ["nanogpt", "nano-gpt"],
  ["zai", "zai-coding-plan"],
  ["zhipu", "zhipuai-coding-plan"],
  ["minimax-china-coding-plan", "minimax-cn-coding-plan"],
])

function provider(id: string) {
  return aliases.get(id) ?? id
}

// Only source IDs known to the previous loader may grant polling permission.
const legacy = new Map(
  [
    "anthropic",
    "claude-agent claude-code claude",
    "copilot github-copilot copilot-chat github-copilot-chat",
    "openai",
    "openrouter",
    "kilo",
    "cursor cursor-acp open-cursor @rama_nigg/open-cursor",
    "alibaba-coding-plan alibaba",
    "alibaba-token-plan",
    "synthetic",
    "chutes",
    "google-gemini-cli gemini-cli google-gemini opencode-gemini-auth gemini",
    "google-agy opencode-agy-auth google-agy-auth",
    "zai",
    "zhipu glm-coding-plan zhipu-coding-plan zhipuai-coding-plan",
    "nanogpt nano-gpt",
    "minimax-coding-plan minimax",
    "minimax-china-coding-plan minimax-cn minimax-china minimax-cn-coding-plan",
    "kimi-code-plan-global",
    "kimi-code-plan-cn kimi kimi-for-code kimi-code kimi-for-coding",
    "deepseek deep-seek",
    "xai",
    "xiaomi xiaomi-token-plan-cn xiaomi-token-plan-ams xiaomi-token-plan-sgp",
    "opencode-go opencode-go-subscription",
    "opencode opencode-zen",
    "ollama-cloud",
    "quota-providers",
  ].flatMap((group) => {
    const names = group.split(" ")
    return names.map((name) => [name, names[0]] as const)
  }),
)

function notifications(config: Record<string, unknown>) {
  const settings = object(config.nativeQuotaNotifications) ? config.nativeQuotaNotifications : undefined
  if (
    !settings &&
    config.lowQuotaThresholdRemainingPercent === undefined &&
    config.duplicateCooldownMinutes === undefined
  )
    return
  const low = object(settings?.low) ? settings.low : {}
  const reset = object(settings?.reset) ? settings.reset : {}
  const errors = object(settings?.providerError) ? settings.providerError : {}
  const exhausted = object(settings?.exhausted) ? settings.exhausted : {}
  const windows = ["hourly", "fiveHour", "daily", "weekly", "monthly", "yearly"] as const
  const selected = reset.windows
  const enabled: NonNullable<NonNullable<UsageLimits.Migration["preferences"]>["alerts"]>["enabled"][number][] = []
  if (settings?.enabled !== false) {
    if (low.enabled !== false) enabled.push("low")
    if (exhausted.enabled !== false) enabled.push("limited")
    if (errors.enabled !== false) enabled.push("refreshFailed", "auth")
    if (reset.enabled !== false) enabled.push("reset")
    if (settings?.modelChangeToastEnabled !== false) enabled.push("switched")
  }
  return {
    enabled,
    thresholds: [integer(low.thresholdRemainingPercent ?? config.lowQuotaThresholdRemainingPercent, 1, 100) ?? 10],
    minutes: integer(settings?.duplicateCooldownMinutes ?? config.duplicateCooldownMinutes, 0) ?? 30,
    windows: windows.filter((key) => selected === undefined || (strings(selected) && selected.includes(key))),
  }
}

export type Account = { id: string; provider: string; credential?: string }

function cards(settings: Record<string, unknown>, accounts: readonly Account[]) {
  const groups = new Map<string, string[]>()
  const owners = new Map<string, string[]>()
  for (const account of accounts) {
    const alias = Array.from(aliases).find(([, id]) => id === account.provider)?.[0] ?? account.provider
    for (const key of ["provider", account.credential]) {
      if (!key) continue
      const card = alias + ":" + createHash("sha256").update(`ocq-card-v1\0${alias}\0${key}`).digest("hex")
      const index = key === "provider" ? groups : owners
      index.set(card, [...(index.get(card) ?? []), account.id])
    }
  }
  let skipped = 0
  const resolve = (card: string, all = false) => {
    const group = groups.get(card)
    if (group && all) return group
    const ids = group ?? owners.get(card)
    if (ids?.length === 1) return ids
    skipped++
    return []
  }
  const rows = (items: unknown) =>
    strings(items)
      ? items.flatMap((id) => {
          const [card, field] = id.split("#")
          const kind = field?.split("|")[0]
          if (
            !kind ||
            !/^(?:aggregate|window:(?:five_hour|week|month|day)|openai:(?:credits|resets)|named:status)$/.test(kind)
          ) {
            skipped++
            return []
          }
          return resolve(card).map((connection) => ({ connection, kind }))
        })
      : undefined
  const unique = (values: string[]) => Array.from(new Set(values))
  const order =
    strings(settings.cardOrder) && settings.cardOrder.length
      ? unique(settings.cardOrder.flatMap((id) => resolve(id)))
      : strings(settings.providerOrder)
        ? unique(
            settings.providerOrder.flatMap((id) =>
              accounts.filter((account) => account.provider === provider(id)).map((account) => account.id),
            ),
          )
        : undefined
  const hidden = strings(settings.hiddenCards)
    ? unique(settings.hiddenCards.flatMap((id) => resolve(id, settings.hiddenCardsVersion !== 2)))
    : undefined
  const hiddenRows = rows(settings.hiddenRows)
  const rowOrder = rows(settings.rowOrder)
  return { order, hidden, hiddenRows, rowOrder, skipped }
}

export function plan(config: Record<string, unknown>, accounts: readonly Account[], current?: string) {
  const dashboard = object(config.dashboard) ? config.dashboard : {}
  const mapped = cards(dashboard, accounts)
  const style = config.formatStyle ?? config.toastStyle
  const periods = dashboard.temporalProviderOverrides
  const allowed = config.enabledProviders
  const input = Array.isArray(config.quotaProviders) ? config.quotaProviders : []
  const merge = sources(input, current)
  const explicit = allowed !== undefined && allowed !== "auto"
  const selected: unknown[] = Array.isArray(allowed) ? allowed : []
  let skipped = Number(explicit && !Array.isArray(allowed))
  const providers = explicit
    ? Array.from(
        new Set(
          selected.flatMap((value) => {
            const id = typeof value === "string" && legacy.get(value.trim().toLowerCase())
            if (!id) {
              skipped++
              return []
            }
            if (id === "quota-providers") return merge?.providers ?? []
            if (id === "xiaomi")
              return ["xiaomi", "xiaomi-token-plan-cn", "xiaomi-token-plan-ams", "xiaomi-token-plan-sgp"]
            return [provider(id)]
          }),
        ),
      )
    : undefined
  const intervalMs = integer(config.minIntervalMs, 1)
  const timeoutMs = integer(config.requestTimeoutMs, 1)
  const claudeIntervalMs = integer(config.claudeAgentPollIntervalMs, 60000)
  const polling = {
    ...(providers && { providers }),
    ...(intervalMs && { intervalMs }),
    ...(timeoutMs && { timeoutMs }),
    ...(claudeIntervalMs && { claudeIntervalMs }),
  }
  const preferences = {
    used: config.percentDisplayMode === "used" ? true : config.percentDisplayMode === "remaining" ? false : undefined,
    bare: config.percentLabelStyle === "bare" ? true : config.percentLabelStyle === "full" ? false : undefined,
    detailed: config.accountingDetail === "detailed" ? true : config.accountingDetail === "summary" ? false : undefined,
    single:
      style === "singleWindow" || style === "classic"
        ? true
        : style === "allWindows" || style === "grouped"
          ? false
          : undefined,
    projection: config.quotaProjection === "runway" ? true : undefined,
    decimals: integer(config.resetTimeDecimals, 0, 4),
    spaced: bool(config.resetTimeSpaced),
    order: mapped.order,
    hidden: mapped.hidden,
    rowOrder: mapped.rowOrder,
    hiddenRows: mapped.hiddenRows,
    mutedRates: object(periods)
      ? Object.entries(periods).flatMap(([id, enabled]) =>
          enabled === false && /^[a-z0-9.-]+$/.test(id) ? [provider(id)] : [],
        )
      : undefined,
    goWindows: strings(config.opencodeGoWindows)
      ? config.opencodeGoWindows.filter((k) => ["rolling", "weekly", "monthly"].includes(k))
      : undefined,
    monthly:
      typeof config.opencodeMonthlyLimit === "number" &&
      Number.isFinite(config.opencodeMonthlyLimit) &&
      config.opencodeMonthlyLimit >= 0
        ? config.opencodeMonthlyLimit
        : undefined,
    alerts: notifications(config),
  }
  const result: UsageLimits.Migration = {
    status: "preview",
    skipped:
      skipped +
      mapped.skipped +
      (merge?.skipped ?? input.length) +
      Number(!!config.pricingSnapshot) +
      Number(!!config.cursorPlan),
    remote: merge?.remote ?? 0,
    local: merge ? merge.added.length - merge.remote : 0,
    polling: Object.keys(polling).length ? polling : undefined,
    wait: bool(config.waitForQuotaReset),
    resume: bool(config.autoResumeOnQuotaRecovery),
    preferences,
  }
  return { result, text: merge?.added.length ? merge.text : undefined }
}

export function document(input: string) {
  const errors: ParseError[] = []
  const value: unknown = parse(input, errors, { allowTrailingComma: true })
  if (!errors.length && object(value)) return value
}

function digest(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex")
}

function destination(address: string) {
  if (!URL.canParse(address) || /[?#\\\s]/.test(address)) return false
  const url = new URL(address)
  if (url.username || url.password || !address.startsWith(`${url.protocol}//`)) return false
  return (
    url.protocol === "https:" ||
    (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
  )
}

// Only the server sees endpoint URLs, environment variable names and mapping literals.
// Validate the whole prospective set: overlapping definitions disable both readers.
export function sources(input: readonly unknown[], current?: string) {
  const config = document(current ?? "{}")
  if (!config || (config.quotaProviders !== undefined && !Array.isArray(config.quotaProviders))) return
  const existing: unknown[] = config.quotaProviders ?? []
  const installed = CustomUsage.validate(existing)
  if (installed.length !== existing.length) return
  const candidates = input.filter(object).map((row) => ({
    ...row,
    providerId: row.providerId === undefined ? row.id : row.providerId,
    label: row.label === undefined ? row.id : row.label,
  }))
  const available = CustomUsage.validate(candidates).filter((row) => row.mode !== "remote-api" || destination(row.url))
  const present = new Set(installed.map(digest))
  const pending = available.filter((row) => !present.has(digest(row)))
  const compatible = new Set(CustomUsage.validate([...existing, ...pending]).map(digest))
  const additions = pending.filter((row) => compatible.has(digest(row)))
  const text = additions.reduce((text, row) => {
    const edits = modify(text, ["quotaProviders", -1], row, {
      formattingOptions: { tabSize: 2, insertSpaces: true },
    })
    return applyEdits(text, edits)
  }, current ?? "{}")
  return {
    text,
    skipped: input.length - additions.length,
    added: additions.map(digest),
    providers: available.filter((row) => compatible.has(digest(row))).map((row) => row.providerId),
    remote: additions.filter((row) => row.mode === "remote-api").length,
  }
}

// Keep any user-edited definition, even when its ID still matches.
export function undoSources(current: string, added: readonly string[]) {
  const rows = document(current)?.quotaProviders
  if (!Array.isArray(rows)) return current
  return rows.reduceRight<string>((text, row, index) => {
    if (!added.includes(digest(row))) return text
    return applyEdits(text, modify(text, ["quotaProviders", index], undefined, {}))
  }, current)
}
