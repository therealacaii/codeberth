export * as UsageLedger from "./ledger.js"

import { randomUUID } from "node:crypto"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import {
  type FinishDetails,
  type Media,
  type StreamEvent,
  Usage,
  type VideoJob,
  type VideoStatus,
} from "@opencode/ai/effect"
import { UsagePricing } from "./pricing.js"
import type { Agent } from "@opencode/schema/agent"
import type { Model } from "@opencode/schema/model"
import type { Project } from "@opencode/schema/project"
import type { Provider } from "@opencode/schema/provider"
import type { SessionID } from "@opencode/schema/session-id"
import type { SessionMessage } from "@opencode/schema/session-message"
import { Cause, Clock, Context, Effect, Exit } from "effect"
import { SessionUsage } from "../session/usage.js"
import { GeminiUsage } from "./gemini.js"
import { VercelUsage } from "./vercel.js"

import type { Generation } from "./generation.js"

export type SummaryOutcome = "applied" | "replaced" | "stale" | "cancelled" | "failed"

export interface Summary {
  id: string
  trigger: "step" | "idle"
  created: number
  ready?: number
  wait?: number
  outcome?: SummaryOutcome
}

export interface Origin extends Partial<Generation> {
  summary?: Summary
  toolChoiceFallback?: boolean
  operation:
    | "chat"
    | "title"
    | "compaction"
    | "generate"
    | "text"
    | "image"
    | "decision"
    | "video"
    | "video-status"
    | "video-result"
    | "video-cancel"
  sessionID?: SessionID
  parentID?: SessionID
  agent?: Agent.ID
  userMessageID?: SessionMessage.ID
  assistantMessageID?: SessionMessage.ID
}

type Invocation = Pick<Origin, "sessionID" | "agent" | "assistantMessageID"> & { videoID?: string }
export const Current = Context.Reference<Invocation>("@opencode/UsageInvocation", { defaultValue: () => ({}) })

export function invocation(context: { sessionID: SessionID; agent: Agent.ID; messageID: SessionMessage.ID }) {
  return Effect.provideService(Current, {
    sessionID: context.sessionID,
    agent: context.agent,
    assistantMessageID: context.messageID,
  })
}

export type Expected = {
  step: number
  model: Model.Ref
  agent: Agent.ID
  userMessageID: SessionMessage.ID
  connectionID: string
  group?: string
  valid: Effect.Effect<boolean>
}

/** The runner owns this identity across retries, even when it replaces the assistant or the route. */
export function step(expected?: Expected) {
  const stepID = randomUUID()
  let number = 0
  let failed: Attempt | undefined
  return {
    expected,
    next() {
      failed = undefined
      return { stepID, number: ++number }
    },
    settle(row: Attempt) {
      if (!row.local && row.operation === "chat" && row.outcome === "failed") failed = row
    },
    // Only the runner that owns this step can consume the binding, even with history disabled.
    failure() {
      const row = failed
      failed = undefined
      return row
    },
  }
}

type Route = {
  local?: boolean
  budgetOwner?: string
  reason?: UsageLimits.RouteReason
  connectionID: string
  modelID: Model.ID
  routedModelID?: Model.ID
  geminiDeveloper?: boolean
  gateway?: boolean
  providerID?: Provider.ID
  projectID: Project.ID
}

export interface Attempt extends Origin, Route {
  id: string
  stepID: string
  number: number
  started: number
  ended: number
  firstToken?: number
  status?: number
  videoID?: string
  outcome: "completed" | "failed" | "cancelled" | "interrupted"
  spend?: Partial<ReturnType<typeof spend>> & { routedModelID?: Model.ID; upstream?: string; byok?: boolean }
}

function valid(value: number | undefined) {
  return value !== undefined && Number.isFinite(value) && value >= 0 ? value : undefined
}

type Price = { rate?: UsagePricing.Rate; plan: boolean; custom?: boolean }

// Keep billed units, not the context-sized projection. Inclusive totals already contain cache and reasoning.
function spend(usage: Usage, costs: Model.Info["cost"], media: MediaCounts, started: number, price?: Price) {
  const read = valid(usage.cacheReadInputTokens)
  const write = valid(usage.cacheWriteInputTokens)
  const reasoning = valid(usage.reasoningTokens)
  const fresh = valid(usage.nonCachedInputTokens)
  const input = valid(usage.inputTokens) ?? (fresh === undefined ? undefined : fresh + (read ?? 0) + (write ?? 0))
  const output = valid(usage.outputTokens)
  const total = valid(usage.totalTokens) ?? (input !== undefined && output !== undefined ? input + output : undefined)
  const reported = usage.cost?.source === "provider" ? valid(usage.cost.usd) : undefined
  const estimate = price?.rate
    ? price.rate.tariff && UsagePricing.estimate(price.rate.tariff, usage, started, price.rate.tier)
    : usage.cost?.source === "estimate" && usage.cost.usd > 0
      ? valid(usage.cost.usd)
      : costs.some((rate) => rate.input > 0 || rate.output > 0) &&
          fresh !== undefined &&
          output !== undefined &&
          !usage.image &&
          !usage.audio &&
          !usage.video &&
          !usage.webSearches &&
          (!read || costs.every((rate) => rate.cache.read > 0)) &&
          (!write || costs.every((rate) => rate.cache.write > 0))
        ? valid(SessionUsage.calculateCost(costs, SessionUsage.tokens(usage), usage.contextTokens))
        : undefined
  const usd = reported ?? (price?.plan ? undefined : estimate)
  return {
    input,
    output,
    total,
    fresh,
    read,
    write,
    reasoning,
    usd,
    equivalent: price?.plan ? estimate : undefined,
    customPrice: price?.custom && estimate !== undefined && (price.plan || reported === undefined) ? true : undefined,
    pricing:
      reported !== undefined
        ? ("provider" as const)
        : price?.plan
          ? ("subscription" as const)
          : estimate === undefined
            ? undefined
            : estimate === 0 && price?.rate?.tariff && total
              ? ("free" as const)
              : ("estimate" as const),
    searches: valid(usage.webSearches),
    inputImages: valid(usage.image?.input?.images),
    images: valid(usage.image?.output?.images) ?? media.images,
    megapixels: valid(usage.image?.output?.megapixels),
    inputAudioSeconds: valid(usage.audio?.input?.seconds),
    audioSeconds: valid(usage.audio?.output?.seconds) ?? media.audioSeconds,
    inputVideoSeconds: valid(usage.video?.input?.seconds),
    videoSeconds: valid(usage.video?.output?.seconds) ?? media.videoSeconds,
    videos: media.videos,
    characters: valid(usage.experimental?.inputCharacters),
    credits: valid(usage.experimental?.planCredits),
  }
}

type MediaCounts = { images?: number; videos?: number; audioSeconds?: number; videoSeconds?: number }
type Response = {
  readonly usage?: Usage
  readonly finish?: FinishDetails
  readonly images?: readonly Media.Asset[]
  readonly videos?: readonly Media.Asset[]
}
export type Result = Response | VideoStatus | VideoJob | void

export function track(
  route: Route,
  costs: Model.Info["cost"],
  origin: Origin,
  stepState: ReturnType<typeof step>,
  save: (row: Attempt, phase: "start" | "finish") => Effect.Effect<void>,
  pricing?: (id: string) => Price,
) {
  let current: Attempt | undefined
  let price: Price | undefined
  let usage: Usage | undefined
  let gateway: ReturnType<typeof VercelUsage.resolved>
  let media: MediaCounts = {}
  let failed = false
  let finished = false

  const settle = (outcome: Attempt["outcome"], now: number) => {
    if (!current) return Effect.void
    const rates =
      route.geminiDeveloper && usage
        ? GeminiUsage.rates(
            costs,
            route.routedModelID ?? route.modelID,
            current.started,
            valid(usage.cacheWriteInputTokens),
          )
        : costs
    const measured = Object.keys(media).length
      ? new Usage({
          ...usage,
          image: usage?.image ?? (media.images ? { output: { images: media.images } } : undefined),
          audio: usage?.audio ?? (media.audioSeconds ? { output: { seconds: media.audioSeconds } } : undefined),
          video: usage?.video ?? (media.videoSeconds ? { output: { seconds: media.videoSeconds } } : undefined),
        })
      : usage
    const units = measured
      ? spend(
          measured,
          route.gateway ? [] : rates,
          media,
          current.started,
          (route.gateway && (!price?.custom || gateway?.routedModelID !== route.modelID)) ||
            (rates !== costs && !price?.custom)
            ? undefined
            : price,
        )
      : undefined
    const routed =
      gateway ??
      (route.routedModelID && route.routedModelID !== route.modelID
        ? { routedModelID: route.routedModelID }
        : undefined)
    const row: Attempt = {
      ...current,
      ended: now,
      outcome,
      spend: units && routed ? { ...units, ...routed } : units,
    }
    current = undefined
    usage = undefined
    gateway = undefined
    media = {}
    failed = false
    finished = false
    stepState.settle(row)
    return save(row, "finish")
  }
  const begin = Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis
    // Transport retries within one AI call precede its terminal response.
    if (current) yield* settle("failed", now)
    const invocation = yield* Current
    price = pricing?.(route.connectionID)
    current = {
      ...route,
      ...invocation,
      ...origin,
      ...stepState.next(),
      id: randomUUID(),
      started: now,
      ended: now,
      outcome: "interrupted",
    }
    yield* save(current, "start")
  })
  const asset = (file: Media.Asset) => {
    if (file.kind === "image") media.images = (media.images ?? 0) + 1
    if (file.kind === "video") media.videos = (media.videos ?? 0) + 1
    const seconds = valid(file.info?.durationSeconds)
    if (seconds === undefined) return
    if (file.kind === "video") media.videoSeconds = (media.videoSeconds ?? 0) + seconds
    if (file.kind === "audio") media.audioSeconds = (media.audioSeconds ?? 0) + seconds
  }
  const report = (result: Response) => {
    if (result.usage) usage = result.usage
    if (result.finish) failed = ["error", "content-filter", "unknown"].includes(result.finish.reason)
  }
  return {
    begin,
    status(code: number) {
      if (current) current.status = code
    },
    partial(value?: Usage) {
      if (value) usage = value
    },
    result: (value: Result) =>
      Effect.sync(() => {
        if (value && !("id" in value) && !("status" in value)) {
          report(value)
          value.images?.forEach(asset)
          value.videos?.forEach(asset)
        }
        finished = true
      }),
    event(event: StreamEvent) {
      if (event.type === "media") asset(event.media)
      if (event.type === "step-finish" || event.type === "finish") {
        if (route.gateway && event.native?.gateway) gateway = VercelUsage.resolved(event.native.gateway)
        // finish repeats the latest step-finish usage, not an additional charge.
        report({ usage: event.usage, finish: event })
        finished = event.type === "finish"
      }
      if (
        current &&
        current.firstToken === undefined &&
        (event.type === "text-delta" || event.type === "reasoning-delta" || event.type === "tool-input-delta") &&
        event.text.length
      ) {
        const row = current
        return Clock.currentTimeMillis.pipe(
          Effect.map((now) => {
            row.firstToken = now
          }),
        )
      }
      return Effect.void
    },
    close: (exit: Exit.Exit<unknown, unknown>) =>
      Effect.gen(function* () {
        if (!current) return
        const outcome = Exit.isFailure(exit)
          ? Cause.hasInterruptsOnly(exit.cause)
            ? "cancelled"
            : "failed"
          : failed
            ? "failed"
            : finished
              ? "completed"
              : "interrupted"
        yield* settle(outcome, yield* Clock.currentTimeMillis)
      }).pipe(Effect.ignoreCause),
  }
}
