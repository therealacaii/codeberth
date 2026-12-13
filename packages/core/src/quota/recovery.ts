export * as QuotaRecovery from "./recovery.js"

import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto"
import { UsageLimits } from "@opencode/schema/usage-limits"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Deferred, Effect, Option, Schema } from "effect"
import { Database } from "../database/database.js"
import { KV } from "../kv.js"
import { KVTable } from "../kv/sql.js"
import { CodexQuota } from "./codex.js"

const operation = Schema.Struct({
  id: Schema.String,
  request: Schema.optionalKey(Schema.String),
  at: Schema.Finite,
  restoredAt: Schema.optionalKey(Schema.Finite),
  credit: Schema.String,
  outcome: UsageLimits.ResetOutcome,
  acknowledged: Schema.optionalKey(Schema.Boolean),
  region: Schema.optionalKey(Schema.String),
  owner: Schema.optionalKey(Schema.String),
})
const decode = Schema.decodeUnknownOption(Schema.Array(operation))
const hash = (value: string) => createHash("sha256").update(value).digest("hex")
const signingKey = randomBytes(32)
const active = new Set<string>()
const waiting = new Map<string, Set<Deferred.Deferred<void>>>()

// Register before reading the ledger so a concurrent commit cannot be missed.
export const restoredAfter = Effect.fn("QuotaRecovery.restoredAfter")(function* (account: string, since: number) {
  const signal = yield* Deferred.make<void>()
  return yield* Effect.acquireUseRelease(
    Effect.sync(() => {
      const listeners = waiting.get(account) ?? new Set<Deferred.Deferred<void>>()
      listeners.add(signal)
      waiting.set(account, listeners)
      return listeners
    }),
    () =>
      Effect.gen(function* () {
        const entries = yield* history(account)
        if (
          entries?.some(
            (item) => (item.outcome === "reset" || item.outcome === "restored") && (item.restoredAt ?? item.at) > since,
          )
        )
          return
        yield* Deferred.await(signal)
      }),
    (listeners) =>
      Effect.sync(() => {
        listeners.delete(signal)
        if (listeners.size === 0) waiting.delete(account)
      }),
  )
})

function notify(account: string) {
  return Effect.forEach(waiting.get(account) ?? [], (signal) => Deferred.succeed(signal, undefined), { discard: true })
}
const prefix = (account: string) => `quota:${account.startsWith("glm:") ? "glm" : "codex"}:${hash(account)}:`
const slot = (account: string, index: number) => `${prefix(account)}${String(index).padStart(12, "0")}`

// A manual confirmation covers one selection of the reviewed account, card and history revision.
// Restarting the server invalidates outstanding confirmations, not the durable journal.
function confirmation(
  account: string,
  credential: string,
  selection: string | undefined,
  card: Grant,
  revision: number,
  expires: number,
) {
  const signature = createHmac("sha256", signingKey)
    .update(JSON.stringify([account, credential, selection, hash(card.id), card.free, revision, expires]))
    .digest("hex")
  return `${expires}.${signature}`
}

function spent(entries: readonly (typeof operation.Type)[], now: number) {
  return entries.filter(
    (item) =>
      (item.outcome === "reset" || item.outcome === "alreadyRedeemed" || item.outcome === "restored") &&
      item.at > now - 86_400_000,
  ).length
}

/** Supplied by server policy, never by model arguments. Omission denies the operation. */
export interface Authorization {
  /** Stable across deliveries of one manual action or recovery attempt. */
  readonly requestID: string
  readonly allowFreeResets: boolean
  readonly reserve: number
  readonly maxIn24Hours: number
  readonly manualCredential?: string
  readonly allowed?: Effect.Effect<boolean>
}

export const history = Effect.fn("QuotaRecovery.history")(function* (account: string) {
  const kv = yield* KV.Service
  const stored = yield* KV.scanAll(kv, prefix(account))
  return Option.getOrUndefined(decode(stored.map((item) => item.value)))
})

export interface Grant {
  id: string
  free?: boolean
  token?: string
  expiresAt?: number
  window?: UsageLimits.ResetStatus["window"]
}

interface Inspection {
  accountId: string | null
  region?: string
  owner?: string
  ordinaryUsageAllowed: boolean | null
  available: number | undefined
  eligible: (now: number) => Grant[]
}

export interface Plan {
  selection?: string
  stillActive: Effect.Effect<boolean>
  inspect: Effect.Effect<Inspection, unknown>
  apply: (request: string, card: Grant) => Effect.Effect<{ outcome: "reset" }, unknown>
}

// Keep confirmations, reconciliation and notifications local to the key. Only the
// spending guard crosses keys. Legacy rows lack both region and owner.
const sharedLimit = Effect.fn("QuotaRecovery.sharedLimit")(function* (state: Inspection, now: number) {
  if (!state.region || !state.accountId) return
  const kv = yield* KV.Service
  const own = prefix(state.accountId)
  const rows = yield* KV.scanAll(kv, "quota:glm:")
  const others = Option.getOrUndefined(decode(rows.filter((row) => !row.key.startsWith(own)).map((row) => row.value)))
  if (!others) return "unavailable" as const
  const shared = others.filter(
    (row) => (!row.region || row.region === state.region) && (!row.owner || !state.owner || row.owner === state.owner),
  )
  if (shared.some((row) => row.outcome === "pending" || row.outcome === "uncertain")) return "busy" as const
  if (spent(shared, now)) return "limit" as const
})

function inspect(client: CodexQuota.Transport | Plan): Plan["inspect"] {
  if ("inspect" in client) return client.inspect
  return CodexQuota.read(client).pipe(
    Effect.map((state) => ({
      accountId: state.accountId,
      ordinaryUsageAllowed: state.ordinaryUsageAllowed,
      available: state.rateLimitResetCredits?.availableCount,
      eligible: (now: number): Grant[] =>
        CodexQuota.eligible(state, now).map((card) => ({
          id: card.id,
          expiresAt: card.expiresAt === null ? undefined : card.expiresAt * 1000,
        })),
    })),
  )
}

export const recover = Effect.fn("QuotaRecovery.recover")(function* <R>(
  open: Effect.Effect<CodexQuota.Transport | Plan, unknown, R>,
  account: string,
  policy?: Authorization,
) {
  if (
    !account ||
    !policy?.allowFreeResets ||
    !policy.requestID.trim() ||
    !Number.isSafeInteger(policy.reserve) ||
    policy.reserve < 0 ||
    !Number.isSafeInteger(policy.maxIn24Hours) ||
    policy.maxIn24Hours < 1
  )
    return "denied" as const
  const entries = yield* history(account)
  if (!entries || entries.some((item) => item.outcome === "pending" || item.outcome === "uncertain"))
    return "uncertain" as const
  const request = hash(policy.requestID)
  if (entries.some((item) => item.request === request)) return "duplicate" as const
  const opened = yield* open.pipe(Effect.option)
  if (Option.isNone(opened)) return "unavailable" as const
  const client = opened.value
  const before = yield* inspect(client).pipe(Effect.option)
  if (Option.isNone(before) || before.value.accountId !== account) return "unavailable" as const
  const now = yield* Clock.currentTimeMillis
  const candidates = before.value.eligible(now)
  const manual = policy.manualCredential
  const expires = Number(policy.requestID.split(".")[0])
  const card = manual
    ? candidates.find(
        (candidate) =>
          expires > now &&
          policy.requestID === confirmation(account, manual, client.selection, candidate, entries.length, expires),
      )
    : candidates[0]
  if (!card && manual && candidates.length) return "denied" as const
  if (!card || candidates.length <= policy.reserve) return "ineligible" as const
  const credit = hash(card.id)
  if (entries.some((item) => item.credit === credit && item.outcome !== "cancelled")) return "duplicate" as const
  if (spent(entries, now) >= policy.maxIn24Hours) return "limit" as const

  // Only one candidate can claim this account's next history slot, even across Locations.
  // Persist the claim before sending. A crash or interruption leaves it pending for reconciliation.
  const key = slot(account, entries.length)
  const db = (yield* Database.Service).db
  const kv = yield* KV.Service
  const id = randomUUID()
  const state = before.value
  const pending = {
    id,
    request,
    credit,
    at: now,
    outcome: "pending",
    ...(state.region && { region: state.region }),
    ...(state.owner && { owner: state.owner }),
  }
  return yield* Effect.scoped(
    Effect.gen(function* () {
      yield* Effect.acquireRelease(
        Effect.sync(() => active.add(id)),
        () => Effect.sync(() => active.delete(id)),
      )
      // BEGIN IMMEDIATE serializes the cross-key check with the durable claim.
      const blocked = yield* db
        .transaction((tx) =>
          Effect.gen(function* () {
            const reason = yield* sharedLimit(state, now)
            if (reason) return reason
            const claimed = yield* tx
              .insert(KVTable)
              .values({ key, value: pending })
              .onConflictDoNothing()
              .returning({ key: KVTable.key })
              .get()
            if (!claimed) return "busy" as const
          }),
        )
        .pipe(Effect.orDie)
      if (blocked) return blocked
      if ((policy.allowed && !(yield* policy.allowed)) || (client.stillActive && !(yield* client.stillActive))) {
        yield* kv.set(key, { ...pending, outcome: "cancelled" })
        return "cancelled" as const
      }
      const send = "apply" in client ? client.apply(id, card) : CodexQuota.consume(client, id, card.id)
      const result = yield* send.pipe(Effect.option)
      const after = yield* inspect(client).pipe(Effect.option)
      // Codex reports an idempotent success for the same redemption, not a rejected card.
      const reply = Option.getOrUndefined(result)?.outcome
      const acknowledged = reply === "reset" || reply === "alreadyRedeemed"
      const outcome =
        reply &&
        Option.isSome(after) &&
        after.value.accountId === account &&
        (!acknowledged || after.value.ordinaryUsageAllowed === true)
          ? acknowledged
            ? "reset"
            : reply
          : "uncertain"
      yield* kv.set(key, {
        ...pending,
        outcome,
        acknowledged,
        ...(outcome === "reset" ? { restoredAt: yield* Clock.currentTimeMillis } : {}),
      })
      if (outcome === "reset") yield* notify(account)
      return outcome
    }),
  )
})

export const manual = Effect.fn("QuotaRecovery.manual")(function* <R>(
  open: Effect.Effect<CodexQuota.Transport | Plan, unknown, R>,
  account: string,
  input: UsageLimits.ResetAction,
  reserve = 0,
) {
  const report = Effect.fn(function* (
    status: UsageLimits.ResetStatus["status"],
    details?: Pick<UsageLimits.ResetStatus, "confirmation" | "available" | "expiresAt" | "window" | "free">,
  ) {
    const entries = yield* history(account)
    return {
      status,
      ...details,
      history: (entries ?? [])
        .slice(-10)
        .reverse()
        .map((entry) => ({ at: entry.at, outcome: entry.outcome })),
    } satisfies UsageLimits.ResetStatus
  })
  // Manual approval covers one card and the reviewed price evidence.
  if (input.action === "confirm") {
    if (!input.confirmation) return yield* report("denied")
    const status = yield* recover(open, account, {
      requestID: input.confirmation,
      manualCredential: input.credentialID,
      allowFreeResets: true,
      reserve: 0,
      maxIn24Hours: 1,
    })
    return yield* report(status)
  }
  const entries = yield* history(account)
  if (!entries) return yield* report("unavailable")
  const index = entries.findIndex((entry) => entry.outcome === "pending" || entry.outcome === "uncertain")
  const unresolved = entries[index]
  if (unresolved && (input.action !== "reconcile" || active.has(unresolved.id))) return yield* report("uncertain")
  if (!unresolved && input.action === "reconcile") return yield* report(entries.at(-1)?.outcome ?? "nothingToReset")

  const opened = yield* open.pipe(Effect.option)
  if (Option.isNone(opened)) return yield* report("unavailable")
  const client = opened.value
  const result = yield* inspect(client).pipe(Effect.option)
  if (
    Option.isNone(result) ||
    result.value.accountId !== account ||
    (client.stillActive && !(yield* client.stillActive))
  )
    return yield* report("unavailable")
  const state = result.value
  if (unresolved) {
    // Missing credits and a lower count are not proof: details may be partial. Access can
    // also return through a scheduled refill, so record recovery separately from a confirmed debit.
    if (state.ordinaryUsageAllowed !== true) return yield* report("uncertain")
    const outcome = unresolved.acknowledged ? "reset" : "restored"
    const db = (yield* Database.Service).db
    const updated = yield* db
      .update(KVTable)
      .set({ value: { ...unresolved, outcome, restoredAt: yield* Clock.currentTimeMillis } })
      .where(
        and(
          eq(KVTable.key, slot(account, index)),
          sql`json_extract(${KVTable.value}, '$.outcome') = ${unresolved.outcome}`,
        ),
      )
      .returning({ key: KVTable.key })
      .get()
      .pipe(Effect.orDie)
    if (updated) yield* notify(account)
    return yield* report(updated ? outcome : "busy")
  }
  const now = yield* Clock.currentTimeMillis
  const available = state.available
  if (spent(entries, now) >= 1) return yield* report("limit", { available })
  const blocked = yield* sharedLimit(state, now)
  if (blocked) return yield* report(blocked, { available })
  const cards = state.eligible(now)
  const choice = input.choice
  const selected =
    choice && "token" in choice
      ? cards.find((item) => item.token === choice.token)
      : choice
        ? cards.filter((item) => !item.window && (item.expiresAt ?? null) === choice.expiresAt)[choice.ordinal]
        : cards[0]
  const card = cards.length > reserve ? selected : undefined
  if (!card) return yield* report(state.ordinaryUsageAllowed === true ? "nothingToReset" : "ineligible", { available })
  const credit = hash(card.id)
  if (entries.some((entry) => entry.credit === credit && entry.outcome !== "cancelled"))
    return yield* report("duplicate", { available })
  return yield* report("ready", {
    available,
    expiresAt: card.expiresAt,
    ...(card.window ? { window: card.window } : {}),
    free: card.free,
    confirmation: confirmation(account, input.credentialID, client.selection, card, entries.length, now + 120_000),
  })
})
