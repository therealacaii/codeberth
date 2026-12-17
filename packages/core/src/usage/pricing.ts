export * as UsagePricing from "./pricing.js"

import type { Usage } from "@opencode/ai/effect"
import { costFacts, estimateCost, matches, type Cost, type CostFactor, type CostWhen } from "@opencode/ai/internal"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Context, Layer, Option, Schema } from "effect"
import { makeGlobalNode } from "@opencode/util/effect/app-node"
import type { ModelsDev } from "../models-dev.js"
import type { Model } from "../model.js"

export type Rate = { tariff?: Cost; tier?: string }

// Bound both sides independently, including cached input, reasoning and
// long-context overrides. Refuse tariffs with unbounded or non-token units.
export function ceiling(limit: Model.Info["limit"], rate?: Rate, custom?: UsageLimits.Price) {
  const cost = rate?.tariff
  const maximum = (side: NonNullable<NonNullable<Cost["text"]>["input"]>) => {
    if (side.unit && side.unit !== "token") return NaN
    return Math.max(
      ...[side, ...(side.overrides ?? [])].flatMap((item) => {
        const cache = item.cache
        if (cache?.explicit || cache?.storage || typeof cache?.write === "object") return [NaN]
        return [
          item.price ?? 0,
          "reasoning" in item && typeof item.reasoning === "number" ? item.reasoning : 0,
          cache?.read ?? 0,
          cache?.write ?? 0,
        ]
      }),
    )
  }
  if (!custom && (!cost?.text?.input || !cost.text.output || cost.multipliers?.length)) return
  const input = custom ? Math.max(custom.input, custom.read ?? 0, custom.write ?? 0) : maximum(cost!.text!.input!)
  const output = custom ? Math.max(custom.output, custom.reasoning ?? 0) : maximum(cost!.text!.output!)
  if (!(input > 0 && output > 0 && limit.context > 0 && limit.output > 0)) return
  const amount = Math.ceil((input * limit.context + output * limit.output) / 100) / 10000
  if (Number.isFinite(amount) && amount <= 1e9) return amount
}

// Dispatch reads only the existing models.dev snapshot. It must not start a catalog refresh.
export class Catalog extends Context.Service<
  Catalog,
  {
    replace: (snapshots: readonly ModelsDev.Snapshot[]) => void
    get: (provider: string, model: string, routed?: string, configured?: Model.Info["cost"]) => Rate | undefined
    period: (model: Model.Info, now: number) => UsageLimits.TariffPeriod | undefined
  }
>()("@opencode/UsagePrices") {}

export const node = makeGlobalNode({
  service: Catalog,
  deps: [],
  layer: Layer.sync(Catalog, () => {
    const providers = new Map<string, ModelsDev.Snapshot>()
    const rates = new WeakMap<object, Rate>()
    const schedules = new WeakMap<object, Schedule | null>()
    const periods = new WeakMap<Schedule, { from: number; value: Period }>()
    return Catalog.of({
      replace(snapshots) {
        providers.clear()
        for (const row of snapshots) providers.set(row.info.id, row)
      },
      get(provider, model, routed, configured) {
        const row = providers.get(provider)
        if (!row?.tariffs) return
        const original = row.models.find((m) => m.id === model)
        const key = routed && original?.modelID !== routed ? routed : model
        if (!Object.hasOwn(row.tariffs, key)) return
        // A provider or user override replaces the model's default prices.
        if (
          configured?.length &&
          original &&
          (configured.length !== original.cost.length ||
            configured.some((rate, index) => {
              const base = original.cost[index]
              return (
                rate.input !== base.input ||
                rate.output !== base.output ||
                rate.cache.read !== base.cache.read ||
                rate.cache.write !== base.cache.write ||
                rate.tier?.size !== base.tier?.size
              )
            }))
        )
          return
        const source = row.tariffs[key]
        const cached = rates.get(source)
        if (cached) return cached
        const rate = { tariff: tariff(source.cost), tier: source.tier }
        rates.set(source, rate)
        return rate
      },
      period(model, now) {
        const provider = model.canonical ?? model.providerID
        const tariffs = providers.get(provider)?.tariffs
        if (!tariffs || !Object.hasOwn(tariffs, model.id)) return
        const source = tariffs[model.id]
        if (!schedules.has(source)) {
          const cost = source.cost
          const rules = cost.multipliers || cost.text?.input?.overrides || cost.text?.output?.overrides
          const timed = rules && /"(utc_hours|utc_days|holiday)"/.test(JSON.stringify(cost))
          schedules.set(source, timed ? (schedule(tariff(cost)) ?? null) : null)
        }
        const policy = schedules.get(source)
        if (!policy || this.get(provider, model.id, model.modelID, model.cost)?.tariff === undefined) return
        const cached = periods.get(policy)
        const value = cached && cached.from <= now && now < cached.value.checkAt ? cached.value : period(policy, now)
        if (!value) return
        if (cached?.value !== value) periods.set(policy, { from: now, value })
        return { providerID: model.providerID, modelID: model.id, ...value }
      },
    })
  }),
})

const price = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))
const scalar = Schema.Union([Schema.String, Schema.Finite, Schema.Boolean])
const ordered = Schema.Union([Schema.String, Schema.Finite])
const condition = Schema.Union([
  Schema.Struct({ equals: scalar }),
  Schema.Struct({ in: Schema.Array(scalar) }),
  Schema.Struct({ gt: ordered }),
  Schema.Struct({ gte: ordered }),
  Schema.Struct({ lt: ordered }),
  Schema.Struct({ lte: ordered }),
  Schema.Struct({ minItems: Schema.Finite }),
])
const when: Schema.Codec<CostWhen> = Schema.suspend(() =>
  Schema.Struct({
    ...Object.fromEntries(
      [
        "context",
        "duration",
        "megapixels",
        "inputImages",
        "serviceTier",
        "region",
        "date",
        "utcDays",
        "utcHours",
        "holiday",
        "thinking",
        "resolution",
        "quality",
        "aspectRatio",
        "generateAudio",
        "mode",
        "inputVideo",
        "fps",
        "steps",
        "searchContextSize",
        "speakerLabels",
        "keytermsPrompt",
        "domain",
        "websocket",
        "style",
        "voiceControl",
        "batch",
      ].map((key) => [key, Schema.optional(condition)]),
    ),
    all: Schema.optional(Schema.Array(when)),
    any: Schema.optional(Schema.Array(when)),
    not: Schema.optional(when),
  }),
)
const factor: Schema.Codec<CostFactor> = Schema.suspend(() =>
  Schema.Union([price, Schema.Record(Schema.String, factor)]),
)
const cache = {
  storage: Schema.optional(price),
  read: Schema.optional(price),
  write: Schema.optional(Schema.Union([price, Schema.Record(Schema.String, price)])),
}
const detail = {
  cache: Schema.optional(Schema.Struct({ ...cache, explicit: Schema.optional(Schema.Struct(cache)) })),
  reasoning: Schema.optional(price),
}
const side = Schema.optional(
  Schema.Struct({
    price,
    ...detail,
    unit: Schema.optional(Schema.String),
    overrides: Schema.optional(Schema.Array(Schema.Struct({ when, price: Schema.optional(price), ...detail }))),
  }),
)
const modality = Schema.optional(Schema.Struct({ input: side, output: side }))
const decode = Schema.decodeUnknownOption(
  Schema.Struct({
    text: modality,
    image: modality,
    audio: modality,
    video: modality,
    webSearch: side,
    multipliers: Schema.optional(Schema.Array(Schema.Struct({ when, factor }))),
  }),
)

// models.dev exposes condition keys such as utc_hours and service_tier in snake case.
function camel(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(camel)
  if (!value || typeof value !== "object") return value
  return Object.fromEntries(
    Object.entries(value).map(([key, v]) => [
      key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase()),
      camel(v),
    ]),
  )
}

export function tariff(value: unknown): Cost | undefined {
  if (!value) return
  return Option.getOrUndefined(decode(camel(value), { onExcessProperty: "error" }))
}

// State Council holiday notices: 202511/content_7047091 and 202611/06/content_WS6aed74dcc6d00ca5f9a0e22e.
const holidays = new Map<number, number[][]>([
  [
    2026,
    [
      [101, 103],
      [215, 223],
      [404, 406],
      [501, 505],
      [619, 621],
      [925, 927],
      [1001, 1007],
    ],
  ],
  [
    2027,
    [
      [101, 103],
      [205, 213],
      [403, 405],
      [501, 505],
      [609, 609],
      [915, 915],
      [1001, 1007],
    ],
  ],
])

function holiday(started: number) {
  const local = new Date(started + 8 * 3600000)
  const day = (local.getUTCMonth() + 1) * 100 + local.getUTCDate()
  const calendar = holidays.get(local.getUTCFullYear())
  if (calendar) return calendar.some(([from, to]) => day >= from && day <= to) ? "CN" : ""
}

type Schedule = { rules: { when: CostWhen; change: number; side: string }[]; surcharge: boolean; minutes: number[] }
type Period = Omit<UsageLimits.TariffPeriod, "providerID" | "modelID">

// Only an unambiguous change to the text rate can label the model as a whole.
// Context-dependent and mixed-direction rates still participate in the actual estimate.
export function schedule(cost: Cost | undefined): Schedule | undefined {
  if (!cost?.text) return
  const rules = (cost.multipliers ?? []).map(({ when, factor }) => ({
    when,
    change: typeof factor === "number" ? factor - 1 : typeof factor.text === "number" ? factor.text - 1 : 0,
    side: "multiplier",
  }))
  for (const side of ["input", "output"] as const) {
    const base = cost.text[side]
    if (!base) continue
    for (const rule of base.overrides ?? []) {
      if (rule.price !== undefined) rules.push({ when: rule.when, change: rule.price - base.price, side })
    }
  }
  const temporal = rules.filter((rule) => /"(utcHours|utcDays|holiday)"/.test(JSON.stringify(rule.when)))
  const first = temporal.find((rule) => rule.change !== 0)
  if (!first || temporal.some((rule) => rule.change * first.change < 0)) return
  // UTC days and the Chinese holiday calendar change at different midnights.
  const minutes = new Set([0, 16 * 60])
  for (const match of JSON.stringify(temporal).matchAll(/"(\d\d):(\d\d)"/g)) {
    const minute = Number(match[1]) * 60 + Number(match[2])
    minutes.add(minute)
    minutes.add((minute + 1) % 1440)
  }
  return { rules: temporal, surcharge: first.change > 0, minutes: [...minutes].sort((a, b) => a - b) }
}

export function period(policy: Schedule, now: number): Period | undefined {
  const peakAt = (at: number) => {
    const facts = { ...costFacts({}, {}, new Date(at)), holiday: holiday(at) }
    const active = new Set<string>()
    for (const rule of policy.rules) {
      const applies = matches(rule.when, facts)
      if (applies === undefined) return
      if (!applies) continue
      if (rule.change) active.add(rule.side)
      else if (rule.side !== "multiplier") active.delete(rule.side)
    }
    return active.size > 0 === policy.surcharge
  }
  const peak = peakAt(now)
  if (peak === undefined) return
  const day = 86_400_000
  const start = Math.floor(now / day) * day
  for (let midnight = start; midnight < start + 8 * day; midnight += day) {
    for (const minute of policy.minutes) {
      const at = midnight + minute * 60_000
      if (at <= now) continue
      const next = peakAt(at)
      if (next === undefined) return { peak, checkAt: at }
      if (next !== peak) return { peak, checkAt: at, changesAt: at }
    }
  }
  return { peak, checkAt: start + 8 * day }
}

export function estimate(cost: Cost, usage: Usage, started: number, serviceTier?: string) {
  const date = new Date(started)
  const region = holiday(started)
  if (region === undefined && JSON.stringify(cost).includes('"holiday"')) return
  const facts = {
    ...costFacts(usage, { service_tier: serviceTier }, date),
    holiday: region,
    duration: usage.video?.output?.seconds ?? usage.audio?.output?.seconds,
    megapixels: usage.image?.output?.megapixels,
    inputImages: usage.image?.input?.images,
  }
  const input = cost.text?.input
  if (usage.cacheReadInputTokens && input?.cache?.read === undefined && input?.cache?.explicit?.read === undefined)
    return
  if (usage.cacheWriteInputTokens) {
    const write = input?.cache?.write ?? input?.cache?.explicit?.write
    if (write === undefined || (typeof write === "object" && Object.keys(write).length !== 1)) return
  }
  if (usage.webSearches && !cost.webSearch) return
  if (usage.reasoningTokens && (usage.outputTokens ?? 0) < usage.reasoningTokens) return
  const fresh = usage.nonCachedInputTokens ?? usage.inputTokens
  if (fresh && !input) return
  if (
    usage.outputTokens &&
    !cost.text?.output &&
    !usage.image?.output?.tokens &&
    !usage.audio?.output?.tokens &&
    !usage.video?.output?.tokens
  )
    return
  let measured = false
  for (const kind of ["image", "audio", "video", "text"] as const) {
    for (const direction of ["input", "output"] as const) {
      const rate = cost[kind]?.[direction]
      const meter = kind === "text" ? undefined : usage[kind]?.[direction]
      if (!rate) {
        if (meter && Object.values(meter).some((n) => n > 0)) return
        continue
      }
      const unit = rate.unit ?? "token"
      const tokens = direction === "input" ? fresh : usage.outputTokens
      const quantity =
        kind === "text"
          ? unit === "character"
            ? usage.experimental?.inputCharacters
            : unit === "token"
              ? tokens
              : undefined
          : unit === "token"
            ? meter?.tokens
            : unit === "image"
              ? usage.image?.[direction]?.images
              : unit === "megapixel"
                ? usage.image?.[direction]?.megapixels
                : meter && "seconds" in meter && (unit === "minute" || unit === "second")
                  ? meter.seconds
                  : undefined
      if (quantity === undefined) {
        if (
          meter ||
          (kind === "text" && unit === "token" && (usage.inputTokens !== undefined || usage.outputTokens !== undefined))
        )
          return
        continue
      }
      measured = true
    }
  }
  if (!measured) return
  const usd = estimateCost(cost, usage, facts)
  return Number.isFinite(usd) && usd >= 0 ? usd : undefined
}
