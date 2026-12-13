export * as CodexQuota from "./codex.js"

import { Effect, Schema } from "effect"

const snapshot = Schema.Struct({
  accountId: Schema.NullOr(Schema.String),
  ordinaryUsageAllowed: Schema.NullOr(Schema.Boolean),
  rateLimits: Schema.Struct({
    limitId: Schema.NullOr(Schema.String),
    spendControlReached: Schema.NullOr(Schema.Boolean),
    rateLimitReachedType: Schema.NullOr(Schema.String),
  }),
  rateLimitResetCredits: Schema.NullOr(
    Schema.Struct({
      availableCount: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
      credits: Schema.NullOr(
        Schema.Array(
          Schema.Struct({
            id: Schema.NonEmptyString,
            resetType: Schema.String,
            status: Schema.String,
            grantedAt: Schema.Int,
            expiresAt: Schema.NullOr(Schema.Int),
          }),
        ),
      ),
    }),
  ),
})
const response = Schema.Struct({
  outcome: Schema.Literals(["reset", "nothingToReset", "noCredit", "alreadyRedeemed"]),
})

/** Transport must remain bound to the same authenticated app-server account for the operation. */
export interface Transport {
  readonly selection?: string
  readonly stillActive?: Effect.Effect<boolean>
  readonly read: () => Effect.Effect<unknown, unknown>
  readonly consume: (params: { idempotencyKey: string; creditId: string }) => Effect.Effect<unknown, unknown>
}

export const read = (client: Transport) => client.read().pipe(Effect.flatMap(Schema.decodeUnknownEffect(snapshot)))

export const consume = (client: Transport, idempotencyKey: string, creditId: string) =>
  client.consume({ idempotencyKey, creditId }).pipe(Effect.flatMap(Schema.decodeUnknownEffect(response)))

export function eligible(state: typeof snapshot.Type, now: number) {
  if (
    state.ordinaryUsageAllowed !== false ||
    state.rateLimits.limitId !== "codex" ||
    state.rateLimits.spendControlReached !== false ||
    state.rateLimits.rateLimitReachedType !== "rate_limit_reached"
  )
    return []
  const bank = state.rateLimitResetCredits
  if (!bank?.credits || bank.availableCount < bank.credits.length) return []
  const ids = new Set(bank.credits.map((credit) => credit.id))
  if (ids.size !== bank.credits.length) return []
  return bank.credits
    .filter(
      (credit) =>
        credit.status === "available" &&
        credit.resetType === "codexRateLimits" &&
        credit.grantedAt <= now / 1000 &&
        (credit.expiresAt === null || credit.expiresAt > now / 1000),
    )
    .toSorted((a, b) => (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity))
}
