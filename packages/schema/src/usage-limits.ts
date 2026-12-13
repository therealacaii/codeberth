export * as UsageLimits from "./usage-limits.js"

import { Schema } from "effect"
import { Credential } from "./credential.js"
import { Session } from "./session.js"
import { Model } from "./model.js"
import { Money } from "./money.js"
import { Provider } from "./provider.js"
import { optional } from "./schema.js"

const Percent = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100 }))
const Instant = Schema.Finite.annotate({ description: "Milliseconds since the Unix epoch" })

export const Profile = Schema.Literals(["economy", "balanced", "continuous", "manual", "custom"]).annotate({
  identifier: "UsageLimits.Profile",
})
export type Profile = typeof Profile.Type
export const RecoveryAction = Schema.Literals(["subscription", "free", "reset", "wait"]).annotate({
  identifier: "UsageLimits.RecoveryAction",
})
export type RecoveryAction = typeof RecoveryAction.Type
export const RecoveryOrder = Schema.Array(RecoveryAction).check(
  Schema.isMinLength(4),
  Schema.isMaxLength(4),
  Schema.isUnique(),
)
export const Strategy = Schema.Literals([
  "status",
  "alternatives",
  "wait",
  "autoReset",
  "resume",
  "toolReset",
]).annotate({ identifier: "UsageLimits.Strategy" })
export type Strategy = typeof Strategy.Type
const WaitMinutes = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10080 }))
export const StrategyInput = Schema.Struct({
  folderProfile: Schema.NullOr(Profile).pipe(optional),
  scope: Schema.Literals(["global", "project", "session"]),
  sessionID: Session.ID.pipe(optional),
  change: Schema.Union([
    Schema.Struct({ profile: Schema.NullOr(Profile) }),
    Schema.Struct({ order: Schema.NullOr(RecoveryOrder) }),
    Schema.Struct({ strategy: Strategy, enabled: Schema.NullOr(Schema.Boolean), forProfile: Profile.pipe(optional) }),
    Schema.Struct({ minutes: Schema.NullOr(WaitMinutes) }),
  ]).pipe(optional),
}).annotate({ identifier: "UsageLimits.StrategyInput" })
export interface StrategyInput extends Schema.Schema.Type<typeof StrategyInput> {}
const Source = Schema.Literals(["global", "project", "folder", "parent", "session"])
export const StrategySetting = Schema.Struct({
  policy: Schema.Struct({
    profile: Profile,
    source: Source,
    resetSource: Source,
    order: RecoveryOrder,
    orderInherited: Schema.Boolean,
  }).pipe(optional),
  strategy: Strategy,
  enabled: Schema.Boolean,
  inherited: Schema.Boolean,
  wait: Schema.Struct({ minutes: WaitMinutes, inherited: Schema.Boolean }).pipe(optional),
}).annotate({ identifier: "UsageLimits.StrategySetting" })
export interface StrategySetting extends Schema.Schema.Type<typeof StrategySetting> {}

export const ResetAction = Schema.Struct({
  credentialID: Credential.ID,
  action: Schema.Literals(["review", "confirm", "reconcile"]),
  choice: Schema.Union([
    Schema.Struct({ token: Schema.NonEmptyString }),
    Schema.Struct({ expiresAt: Schema.NullOr(Instant), ordinal: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)) }),
  ]).pipe(optional),
  confirmation: Schema.String.pipe(optional),
}).annotate({ identifier: "UsageLimits.ResetAction" })
export interface ResetAction extends Schema.Schema.Type<typeof ResetAction> {}

export const ResetOutcome = Schema.Literals([
  "pending",
  "cancelled",
  "uncertain",
  "reset",
  "restored",
  "nothingToReset",
  "noCredit",
  "alreadyRedeemed",
]).annotate({ identifier: "UsageLimits.ResetOutcome" })

export const ResetStatus = Schema.Struct({
  status: Schema.Union([
    ResetOutcome,
    Schema.Literals(["ready", "unavailable", "ineligible", "limit", "duplicate", "busy", "denied"]),
  ]),
  confirmation: Schema.String.pipe(optional),
  free: Schema.Boolean.pipe(optional),
  available: Schema.Int.pipe(optional),
  window: Schema.Literals(["five_hour", "week"]).pipe(optional),
  expiresAt: Instant.pipe(optional),
  history: Schema.Array(Schema.Struct({ at: Instant, outcome: ResetOutcome })),
}).annotate({ identifier: "UsageLimits.ResetStatus" })
export interface ResetStatus extends Schema.Schema.Type<typeof ResetStatus> {}

export const GlmInventory = Schema.Struct({
  region: Schema.Literals(["zai", "zhipu"]),
  credentialID: Credential.ID,
}).annotate({ identifier: "UsageLimits.GlmInventory" })
export type GlmInventory = typeof GlmInventory.Type

/** Public inventory omits provider grant IDs. */
export const GlmCard = Schema.Struct({
  token: Schema.String.pipe(optional),
  free: Schema.Boolean.pipe(optional),
  window: Schema.Literals(["five_hour", "week"]),
  expiresAt: Instant.pipe(optional),
}).annotate({ identifier: "UsageLimits.GlmCard" })
export type GlmCard = typeof GlmCard.Type

/** Display evidence from Quota GUI, never an authorization or an account identifier. */
export const Subscription = Schema.Struct({
  providerID: Schema.String,
  providerLabel: Schema.String.pipe(optional),
  planLabel: Schema.String.pipe(optional),
  cardID: Schema.String.pipe(optional),
  billing: Schema.Literals(["subscription", "metered"]).pipe(optional),
  usageURL: Schema.String.pipe(optional),
  stale: Schema.Boolean,
  observedAt: Instant.pipe(optional),
  retryAt: Instant.pipe(optional),
  windows: Schema.Array(
    Schema.Struct({
      rowID: Schema.String,
      kind: Schema.Literals(["quota", "rate_limit", "usage", "spend", "budget", "balance"]),
      window: Schema.String.pipe(optional),
      remainingPercent: Percent.pipe(optional),
      resetsAt: Instant.pipe(optional),
      quantity: Schema.String.pipe(optional),
      unit: Schema.String.pipe(optional),
    }),
  ),
  /** Absent when unknown. The displayed count can be capped, and expiry details can be partial. */
  banked: Schema.Struct({
    count: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
    credits: Schema.Array(Schema.Struct({ expiresAt: Schema.NullOr(Instant).pipe(optional) })),
  }).pipe(optional),
}).annotate({ identifier: "UsageLimits.Subscription" })
export interface Subscription extends Schema.Schema.Type<typeof Subscription> {}

/** One window of the OpenCode Go allowance. */
export interface Meter extends Schema.Schema.Type<typeof Meter> {}
export const Meter = Schema.Struct({
  /** How much of the window's allowance is used. */
  percent: Percent,
  /** Go refuses requests until the window resets. */
  limited: Schema.Boolean,
  resetsAt: Instant,
}).annotate({ identifier: "UsageLimits.Meter" })

/** The OpenCode Go allowance of a workspace the member subscribes to Go in. */
export interface Go extends Schema.Schema.Type<typeof Go> {}
export const Go = Schema.Struct({
  rolling: Meter,
  weekly: Meter,
  monthly: Meter,
}).annotate({ identifier: "UsageLimits.Go" })

/** A model a budget covers, by the IDs OpenCode knows it by. */
export interface BudgetModel extends Schema.Schema.Type<typeof BudgetModel> {}
export const BudgetModel = Schema.Struct({
  providerID: Provider.ID,
  modelID: Model.ID,
  name: Schema.String,
  /** What a per-model budget's member has spent on this model this month. */
  spent: Money.USD.pipe(optional),
}).annotate({ identifier: "UsageLimits.BudgetModel" })

/** A monthly spend limit the OpenCode Console workspace sets on the member. */
export interface Budget extends Schema.Schema.Type<typeof Budget> {}
export const Budget = Schema.Struct({
  id: Schema.String,
  limit: Money.USD,
  /** The member's spend this month, or the pooled spend of a combined budget; per model, the most on one model. */
  spent: Money.USD,
  /** `each` limits every member separately; `combined` pools everyone's spend against one limit. */
  scope: Schema.Literals(["each", "combined"]),
  /** `set` counts spend across the budget's models; `model` limits each model separately. */
  per: Schema.Literals(["set", "model"]),
  /** `all` covers every model and billable service; `models` covers only `models`. */
  coverage: Schema.Literals(["all", "models"]),
  models: Schema.Array(BudgetModel),
  /** The vendors whose models the budget counts, by name; empty when it doesn't count by vendor. */
  vendors: Schema.Array(Schema.String),
  /** The input price per 1M tokens from which the budget counts a model, when it sets one. */
  inputPriceAtLeast: Money.USDPerMillionTokens.pipe(optional),
  /** The budget counts models picked one by one, rather than by vendor or price. */
  picked: Schema.Boolean,
  /** Everyone in the workspace pools spend against it, so reaching it pauses model use for all of them. */
  shared: Schema.Boolean,
  resetsAt: Instant,
}).annotate({ identifier: "UsageLimits.Budget" })

/** The usage limits of the OpenCode Console workspace a location is signed in to. */
export interface Info extends Schema.Schema.Type<typeof Info> {}
export const Info = Schema.Struct({
  workspace: Schema.Struct({
    id: Schema.String,
    name: Schema.String.pipe(optional),
    /** The member's usage page in OpenCode Console. */
    usageURL: Schema.String,
  }),
  go: Go.pipe(optional),
  budgets: Schema.Array(Budget),
}).annotate({ identifier: "UsageLimits.Info" })
