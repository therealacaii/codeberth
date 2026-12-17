export * as UsageLimits from "./usage-limits.js"

import { Schema } from "effect"
import { Credential } from "./credential.js"
import { ephemeral, inventory } from "./event.js"
import { Integration } from "./integration.js"
import { Session } from "./session.js"
import { Model } from "./model.js"
import { Money } from "./money.js"
import { Provider } from "./provider.js"
import { optional } from "./schema.js"

const Percent = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100 }))
const Instant = Schema.Finite.annotate({ description: "Milliseconds since the Unix epoch" })

/** A configured route, including those for which no remote quota source exists. */
export const Connection = Schema.Struct({
  id: Schema.String,
  accountID: Schema.String.pipe(optional),
  modelIDs: Schema.Array(Model.ID).pipe(optional),
  ordinal: Schema.Int.check(Schema.isGreaterThan(0)).pipe(optional),
  integrationID: Integration.ID,
  providerID: Provider.ID.pipe(optional),
  name: Schema.String,
  method: Schema.Literals(["key", "oauth", "env", "external", "config", "keyless"]),
  active: Schema.Boolean,
  needsAuth: Schema.Boolean,
}).annotate({ identifier: "UsageLimits.Connection" })
export interface Connection extends Schema.Schema.Type<typeof Connection> {}

const Quantity = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))
export const Window = Schema.Union([
  Schema.Struct({ type: Schema.Literal("rolling"), durationMs: Schema.Int.check(Schema.isGreaterThan(0)) }),
  Schema.Struct({ type: Schema.Literal("period"), durationMs: Schema.Int.check(Schema.isGreaterThan(0)) }),
  Schema.Struct({ type: Schema.Literal("fixed"), start: Instant, end: Instant }),
  Schema.Struct({ type: Schema.Literals(["unknown", "lifetime", "instant"]) }),
]).annotate({ identifier: "UsageLimits.Window" })
export type Window = typeof Window.Type

export const manualKinds = [
  "rpm",
  "tpm",
  "dailyRequests",
  "dailyTokens",
  "weeklyRequests",
  "weeklyTokens",
  "monthlyRequests",
  "monthlyTokens",
] as const
export const ManualKind = Schema.Literals(manualKinds)
export type ManualKind = typeof ManualKind.Type

const ResetCredits = Schema.Array(Schema.Struct({ expiresAt: Schema.NullOr(Instant).pipe(optional) }))

export const Measurement = Schema.Struct({
  manualKind: ManualKind.pipe(optional),
  resource: Schema.Literals([
    "requests",
    "tokens",
    "input",
    "output",
    "quota",
    "balance",
    "spend",
    "budget",
    "resets",
    "media",
    "access",
  ]),
  unit: Schema.Literals([
    "requests",
    "tokens",
    "percent",
    "credits",
    "count",
    "currency",
    "images",
    "seconds",
    "characters",
    "status",
  ]),
  currency: Schema.String.check(Schema.isPattern(/^[A-Z]{3}$/)).pipe(optional),
  /** Public product name supplied by the adapter, never a customer or workspace label. */
  plan: Schema.NonEmptyString.pipe(optional),
  /** Independent provider meters can share a duration or have no known duration. */
  slot: Schema.Literals(["primary", "secondary"]).pipe(optional),
  blocked: Schema.Boolean.pipe(optional),
  autoRecharge: Schema.Boolean.pipe(optional),
  tier: Schema.Literal("Priority Tier").pipe(optional),
  meter: Schema.Literals([
    "chat",
    "completions",
    "premium",
    "session",
    "weekly",
    "overage",
    "key",
    "account",
    "effective",
    "freeModels",
    "granted",
    "toppedUp",
    "monthly",
    "modelShare",
    "cash",
    "frozen",
    "creditLine",
    "voucher",
    "uncachedInput",
    "adjustedInput",
    "totalTokens",
    "equivalent",
    "planRequests",
    "searchRequests",
    "freeRequests",
  ]).pipe(optional),
  roundedRemaining: Schema.Boolean.pipe(optional),
  scope: Schema.Struct({
    type: Schema.Literals(["connection", "account", "organization", "workspace", "project", "model", "group", "pool"]),
    id: Schema.NonEmptyString,
    family: Schema.Literals(["Opus", "Sonnet", "Fable", "Gemini", "Claude / GPT"]).pipe(optional),
    modelID: Model.ID.pipe(optional),
  }),
  window: Window,
  source: Schema.Literals(["official", "header", "sdk", "local", "manual", "estimate", "forecast", "custom"]),
  custom: Schema.Struct({
    name: Schema.NonEmptyString.check(Schema.isMaxLength(320)),
    display: Schema.NonEmptyString.check(Schema.isMaxLength(320)).pipe(optional),
  }).pipe(optional),
  observedAt: Instant,
  successfulAt: Instant.pipe(optional),
  freshUntil: Instant.pipe(optional),
  resetsAt: Instant.pipe(optional),
  /** A partial credit refill is not a reset or permission to resume a request. */
  refill: Schema.Struct({
    at: Instant,
    percent: Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100 })).pipe(optional),
  }).pipe(optional),
  /** Available resets only. Missing expiry is unknown, null explicitly means no expiry. */
  resetCredits: ResetCredits.pipe(optional),
  retryAt: Instant.pipe(optional),
  state: Schema.Literals(["known", "unknown", "unlimited", "stale", "denied", "unavailable"]),
  error: Schema.Literals([
    "auth",
    "permission",
    "payment",
    "spend",
    "limited",
    "overloaded",
    "unavailable",
    "offline",
    "timeout",
    "invalid",
  ]).pipe(optional),
  used: Quantity.pipe(optional),
  remaining: Schema.Finite.pipe(optional),
  limit: Quantity.pipe(optional),
  conflict: Schema.Boolean.pipe(optional),
}).annotate({ identifier: "UsageLimits.Measurement" })
export interface Measurement extends Schema.Schema.Type<typeof Measurement> {}

export const Activity = Schema.Struct({
  connection: Connection,
  /** Has a matching remote reader, even if polling it is currently disabled. */
  remoteSource: Schema.Boolean.pipe(optional),
  /** Earliest automatic read of an eligible remote source. Zero means no cache, absent means no source. */
  refreshAt: Instant.pipe(optional),
  requests: Schema.Array(Instant),
  measurements: Schema.Array(Measurement),
}).annotate({ identifier: "UsageLimits.Activity" })
export interface Activity extends Schema.Schema.Type<typeof Activity> {}

export const Pool = Schema.Struct({
  id: Schema.NonEmptyString,
  connections: Schema.Array(Schema.String),
  measurements: Schema.Array(Measurement),
}).annotate({ identifier: "UsageLimits.Pool" })
export interface Pool extends Schema.Schema.Type<typeof Pool> {}

const Rate = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1_000_000_000 }))
export const Price = Schema.Struct({
  input: Rate,
  output: Rate,
  read: Rate.pipe(optional),
  write: Rate.pipe(optional),
  reasoning: Rate.pipe(optional),
}).annotate({ identifier: "UsageLimits.Price" })
export type Price = typeof Price.Type
export const PriceInput = Schema.Struct({
  providerID: Provider.ID,
  modelID: Model.ID,
  change: Schema.NullOr(Price).pipe(optional),
}).annotate({ identifier: "UsageLimits.PriceInput" })
export type PriceInput = typeof PriceInput.Type
export const PriceSetting = Schema.Struct({ price: Schema.NullOr(Price) }).annotate({
  identifier: "UsageLimits.PriceSetting",
})
export type PriceSetting = typeof PriceSetting.Type

const ConnectionID = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/))
const BudgetTarget = {
  scope: Schema.Literals(["total", "project", "provider", "account"]),
  connectionID: ConnectionID.pipe(optional),
  period: Schema.Literals(["day", "week", "month"]),
}
export const BudgetRule = Schema.Struct({
  limit: Rate.check(Schema.isGreaterThan(0)),
  hard: Schema.Boolean,
}).annotate({ identifier: "UsageLimits.BudgetRule" })
export type BudgetRule = typeof BudgetRule.Type
export const BudgetInput = Schema.Struct({
  ...BudgetTarget,
  change: Schema.NullOr(BudgetRule),
}).annotate({ identifier: "UsageLimits.BudgetInput" })
export type BudgetInput = typeof BudgetInput.Type
export const LocalBudget = Schema.Struct({
  ...BudgetTarget,
  ...BudgetRule.fields,
  start: Instant,
  resetAt: Instant,
  used: Schema.Finite,
  previous: Schema.Finite.pipe(optional),
  hourly: Schema.Finite.pipe(optional),
  daily: Schema.Finite.pipe(optional),
  exhaustedAt: Instant.pipe(optional),
  samples: Schema.Int,
  unconfirmed: Schema.Int,
}).annotate({ identifier: "UsageLimits.LocalBudget" })
export type LocalBudget = typeof LocalBudget.Type

const Milliseconds = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 2_147_483_647 }))
export const Polling = Schema.Struct({
  /** Omit to allow all providers. An empty list turns off every remote reader. */
  providers: Schema.Array(Schema.NonEmptyString).pipe(optional),
  intervalMs: Milliseconds.pipe(optional),
  claudeIntervalMs: Milliseconds.check(Schema.isGreaterThanOrEqualTo(60_000)).pipe(optional),
  timeoutMs: Milliseconds.pipe(optional),
}).annotate({ identifier: "UsageLimits.Polling" })
export interface Polling extends Schema.Schema.Type<typeof Polling> {}

export const Privacy = Schema.Struct({
  remote: Schema.Boolean,
  polling: Polling.pipe(optional),
  metrics: Schema.Boolean.pipe(optional),
  analytics: Schema.Boolean,
  days: Schema.Literals([31, 90, 365]),
}).annotate({ identifier: "UsageLimits.Privacy" })
export interface Privacy extends Schema.Schema.Type<typeof Privacy> {}

export const PrivacyInput = Schema.Union([
  Schema.Struct({ remote: Schema.Boolean }),
  Schema.Struct({ polling: Polling }),
  Schema.Struct({ metrics: Schema.Boolean }),
  Schema.Struct({ analytics: Schema.Boolean }),
  Schema.Struct({ days: Privacy.fields.days }),
  Schema.Struct({ clear: Schema.Literal(true) }),
]).annotate({ identifier: "UsageLimits.PrivacyInput" })
export type PrivacyInput = typeof PrivacyInput.Type

export const Recovery = Schema.Struct({
  wait: Schema.Boolean,
  resume: Schema.Boolean,
  pending: Schema.Array(
    Schema.Struct({
      sessionID: Session.ID,
      id: Schema.NonEmptyString,
      resumeAt: Instant.pipe(optional),
    }),
  ),
}).annotate({ identifier: "UsageLimits.Recovery" })
export interface Recovery extends Schema.Schema.Type<typeof Recovery> {}

export const RecoveryInput = Schema.Union([
  Schema.Struct({ wait: Schema.Boolean }),
  Schema.Struct({ resume: Schema.Boolean }),
  Schema.Struct({ cancel: Schema.NonEmptyString, sessionID: Session.ID }),
]).annotate({ identifier: "UsageLimits.RecoveryInput" })
export type RecoveryInput = typeof RecoveryInput.Type

const MigrationRows = Schema.Array(Schema.Struct({ connection: Schema.String, kind: Schema.String }))
export const Migration = Schema.Struct({
  status: Schema.Literals(["missing", "invalid", "preview", "changed", "applied", "done", "unavailable"]),
  revision: Schema.String.pipe(optional),
  source: Schema.Literals(["gui", "legacy", "inline"]).pipe(optional),
  skipped: Schema.Int.pipe(optional),
  local: Schema.Int.pipe(optional),
  remote: Schema.Int.pipe(optional),
  polling: Polling.pipe(optional),
  wait: Schema.Boolean.pipe(optional),
  resume: Schema.Boolean.pipe(optional),
  preferences: Schema.Struct({
    used: Schema.Boolean.pipe(optional),
    bare: Schema.Boolean.pipe(optional),
    detailed: Schema.Boolean.pipe(optional),
    projection: Schema.Boolean.pipe(optional),
    single: Schema.Boolean.pipe(optional),
    decimals: Schema.Int.pipe(optional),
    spaced: Schema.Boolean.pipe(optional),
    hidden: Schema.Array(Schema.String).pipe(optional),
    order: Schema.Array(Schema.String).pipe(optional),
    mutedRates: Schema.Array(Schema.String).pipe(optional),
    hiddenRows: MigrationRows.pipe(optional),
    rowOrder: MigrationRows.pipe(optional),
    goWindows: Schema.Array(Schema.String).pipe(optional),
    monthly: Schema.Finite.pipe(optional),
    alerts: Schema.Struct({
      enabled: Schema.Array(Schema.Literals(["low", "limited", "reset", "auth", "refreshFailed", "switched"])),
      thresholds: Schema.Array(Schema.Int),
      minutes: Schema.Int,
      windows: Schema.Array(Schema.Literals(["hourly", "fiveHour", "daily", "weekly", "monthly", "yearly"])),
    }).pipe(optional),
  }).pipe(optional),
}).annotate({ identifier: "UsageLimits.Migration" })
export type Migration = typeof Migration.Type

/** Increment only when the meaning of an existing operation changes incompatibly. */
export const contractVersion = 1

/** Catalog pricing for text, independent of subscription quota windows. */
export const TariffPeriod = Schema.Struct({
  providerID: Provider.ID,
  modelID: Model.ID,
  peak: Schema.Boolean,
  /** First time to re-read the tariff, including at the end of calendar coverage. */
  checkAt: Instant,
  /** Absent when a transition is not confirmed. */
  changesAt: Instant.pipe(optional),
}).annotate({ identifier: "UsageLimits.TariffPeriod" })
export interface TariffPeriod extends Schema.Schema.Type<typeof TariffPeriod> {}

export const Snapshot = Schema.Struct({
  observedAt: Instant,
  contractVersion: Schema.Int.pipe(optional),
  serverVersion: Schema.NonEmptyString.pipe(optional),
  metricsAvailable: Schema.Boolean.pipe(optional),
  activity: Schema.Array(Activity),
  pools: Schema.Array(Pool),
  budgets: Schema.Array(LocalBudget).pipe(optional),
  tariffs: Schema.Array(TariffPeriod).pipe(optional),
  privacy: Privacy.pipe(optional),
  recovery: Recovery.pipe(optional),
}).annotate({ identifier: "UsageLimits.Snapshot" })
export interface Snapshot extends Schema.Schema.Type<typeof Snapshot> {}

export const RouteGroup = Schema.Struct({
  backup: Schema.Struct({
    id: ConnectionID,
    limit: BudgetRule.fields.limit,
    period: BudgetTarget.period,
    ask: Schema.Boolean,
  }).pipe(optional),
  mode: Schema.Literals(["manual", "priority", "maximum", "reset", "balanced", "economy", "reserve"]),
  members: Schema.Array(ConnectionID).check(Schema.isUnique(), Schema.isMinLength(1), Schema.isMaxLength(64)),
  allowMetered: Schema.Boolean,
  reserve: Percent,
}).annotate({ identifier: "UsageLimits.RouteGroup" })
export type RouteGroup = typeof RouteGroup.Type
export const RouteInput = Schema.Struct({
  chatOnly: Schema.Boolean.pipe(optional),
  sessionID: Session.ID.pipe(optional),
  providerID: Provider.ID,
  modelID: Model.ID,
  change: Schema.NullOr(RouteGroup).pipe(optional),
}).annotate({ identifier: "UsageLimits.RouteInput" })
export type RouteInput = typeof RouteInput.Type
export const RouteReason = Schema.Literals([
  "backup",
  "active",
  "manual",
  "priority",
  "maximum",
  "reset",
  "balanced",
  "economy",
  "reserve",
  "retry",
])
export type RouteReason = typeof RouteReason.Type
const RouteChoice = Schema.Struct({ id: ConnectionID, reason: RouteReason })
export const RoutePlan = Schema.Struct({
  ceiling: Rate.pipe(optional),
  spending: Schema.Array(
    Schema.Struct({
      period: BudgetTarget.period,
      used: Schema.Finite,
      held: Schema.Finite,
      resetAt: Instant,
    }),
  ).pipe(optional),
  chatOverride: Schema.Boolean.pipe(optional),
  group: Schema.NullOr(RouteGroup),
  options: Schema.Array(Schema.Struct({ id: ConnectionID, included: Schema.Boolean })),
  next: RouteChoice.pipe(optional),
  last: RouteChoice.pipe(optional),
  rejected: Schema.Boolean,
}).annotate({ identifier: "UsageLimits.RoutePlan" })
export type RoutePlan = typeof RoutePlan.Type
export const AnalysisQuery = Schema.Struct({
  boundaries: Schema.Array(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 8640000000000000 }))).check(
    Schema.isMinLength(2),
    Schema.isMaxLength(367),
  ),
  group: Schema.Literals([
    "time",
    "provider",
    "model",
    "connection",
    "project",
    "session",
    "agent",
    "generation",
    "summary",
  ]),
  /** Include subagents of the selected chat and roll up each chat's subtree when grouping by session. */
  tree: Schema.Boolean.pipe(optional),
  /** Five leading disjoint groups and an independently aggregated remainder. */
  top: Schema.Boolean.pipe(optional),
  sort: Schema.Literals([
    "last",
    "reported",
    "estimate",
    "equivalent",
    "historical",
    "attempts",
    "steps",
    "total",
    "failures",
    "speed",
    "latency",
    "ttft",
  ]).pipe(optional),
  ascending: Schema.Boolean.pipe(optional),
  provider: Schema.String.pipe(optional),
  model: Schema.String.pipe(optional),
  connection: ConnectionID.pipe(optional),
  project: Schema.String.pipe(optional),
  session: Schema.String.pipe(optional),
  agent: Schema.String.pipe(optional),
  generation: Schema.String.pipe(optional),
  summary: Schema.String.pipe(optional),
  offset: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)).pipe(optional),
}).annotate({ identifier: "UsageLimits.AnalysisQuery" })
export type AnalysisQuery = typeof AnalysisQuery.Type

const Amount = Schema.NullOr(Schema.Finite)
export const Aggregate = Schema.Struct({
  key: Schema.NullOr(Schema.String),
  parent: Schema.NullOr(Schema.String).pipe(optional),
  first: Amount.pipe(optional),
  imported: Schema.Int.pipe(optional),
  missingTokens: Schema.Int.pipe(optional),
  compactions: Schema.Int.pipe(optional),
  last: Amount,
  attempts: Schema.Int,
  steps: Schema.Int,
  messages: Schema.Int,
  retries: Schema.Int,
  failures: Schema.Int,
  limited: Schema.Int,
  input: Amount,
  output: Amount,
  total: Amount,
  reasoning: Amount,
  read: Amount,
  write: Amount,
  cacheShare: Amount,
  reported: Amount,
  estimate: Amount,
  equivalent: Amount,
  planRequests: Schema.Int,
  freeRequests: Schema.Int,
  historical: Amount,
  unpriced: Schema.Int,
  ttft: Amount,
  latency: Amount,
  speed: Amount,
}).annotate({ identifier: "UsageLimits.Aggregate" })
export type Aggregate = typeof Aggregate.Type
export const Analysis = Schema.Struct({
  rows: Schema.Array(Aggregate),
  total: Aggregate,
  others: Aggregate.pipe(optional),
  more: Schema.Boolean,
}).annotate({ identifier: "UsageLimits.Analysis" })
export type Analysis = typeof Analysis.Type

export const ManualLimit = Schema.Struct({
  connectionID: ConnectionID,
  rpm: Schema.NullOr(Schema.Int.check(Schema.isGreaterThan(0))).pipe(optional),
  kind: ManualKind.pipe(optional),
  limit: Schema.NullOr(Schema.Int.check(Schema.isGreaterThan(0))).pipe(optional),
}).annotate({ identifier: "UsageLimits.ManualLimit" })
export interface ManualLimit extends Schema.Schema.Type<typeof ManualLimit> {}

export const Refresh = Schema.Struct({
  connectionID: ConnectionID.pipe(optional),
  manual: Schema.Boolean,
}).annotate({ identifier: "UsageLimits.Refresh" })
export interface Refresh extends Schema.Schema.Type<typeof Refresh> {}

const Updated = ephemeral({
  type: "usage.updated",
  schema: {
    switched: Schema.Struct({
      connectionID: ConnectionID,
      reason: RouteReason.pipe(optional),
      sessionID: Session.ID.pipe(optional),
    }).pipe(optional),
  },
})
export const Event = { Updated, Definitions: inventory(Updated) }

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
export const ProviderOrder = Schema.Array(Provider.ID).check(
  Schema.isUnique(),
  Schema.isMinLength(1),
  Schema.isMaxLength(128),
)
export const StrategyInput = Schema.Struct({
  folderProfile: Schema.NullOr(Profile).pipe(optional),
  scope: Schema.Literals(["global", "project", "session"]),
  sessionID: Session.ID.pipe(optional),
  change: Schema.Union([
    Schema.Struct({ strategiesEnabled: Schema.Boolean }),
    Schema.Struct({ profile: Schema.NullOr(Profile) }),
    Schema.Struct({ order: Schema.NullOr(RecoveryOrder) }),
    Schema.Struct({ providers: Schema.NullOr(ProviderOrder) }),
    Schema.Struct({ strategy: Strategy, enabled: Schema.NullOr(Schema.Boolean), forProfile: Profile.pipe(optional) }),
    Schema.Struct({ minutes: Schema.NullOr(WaitMinutes) }),
  ]).pipe(optional),
}).annotate({ identifier: "UsageLimits.StrategyInput" })
export interface StrategyInput extends Schema.Schema.Type<typeof StrategyInput> {}
const Source = Schema.Literals(["global", "project", "folder", "parent", "session"])
export const StrategySetting = Schema.Struct({
  policy: Schema.Struct({
    strategiesEnabled: Schema.Boolean.pipe(optional),
    profile: Profile,
    source: Source,
    resetSource: Source,
    order: RecoveryOrder,
    orderInherited: Schema.Boolean,
    providers: ProviderOrder.pipe(optional),
    providersSource: Source.pipe(optional),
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

/** Subscription measurements for display, never authorization or an account identifier. */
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
    credits: ResetCredits,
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
