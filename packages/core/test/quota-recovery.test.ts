import { expect } from "bun:test"
import { Database } from "@opencode/core/database/database"
import { KV } from "@opencode/core/kv"
import type { CodexQuota } from "@opencode/core/quota/codex"
import { QuotaRecovery } from "@opencode/core/quota/recovery"
import { Strategies } from "@opencode/core/quota/strategies"
import { Credential } from "@opencode/core/credential"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { testEffect } from "./lib/effect"

const it = testEffect(LayerNode.compile(LayerNode.group([KV.node, Database.node])))
const policy = { requestID: "manual", allowFreeResets: true, reserve: 1, maxIn24Hours: 1 }
const credit = { status: "available", resetType: "codexRateLimits", grantedAt: 0 }

function fixture(accountId: string) {
  const state = {
    accountId,
    ordinaryUsageAllowed: false,
    rateLimits: { limitId: "codex", spendControlReached: false, rateLimitReachedType: "rate_limit_reached" },
    rateLimitResetCredits: {
      availableCount: 3,
      credits: [
        { ...credit, id: "expired", expiresAt: 0 },
        { ...credit, id: "permanent", expiresAt: null },
        { ...credit, id: "first", expiresAt: 4_000_000_000 },
      ],
    },
  }
  const calls: { idempotencyKey: string; creditId: string }[] = []
  const client: CodexQuota.Transport = {
    read: () => Effect.succeed(state),
    consume: (params) =>
      Effect.sync(() => {
        calls.push(params)
        state.ordinaryUsageAllowed = true
        return { outcome: "reset" }
      }),
  }
  return { state, calls, client, open: Effect.succeed(client) }
}

it.effect("waiting takes priority and only a confirmed automatic reset can resume an opted-in session", () =>
  Effect.gen(function* () {
    const settings = (resume: boolean) =>
      Effect.succeed([
        { strategy: "wait", enabled: true, inherited: true, wait: { minutes: 30, inherited: true } },
        { strategy: "autoReset", enabled: true, inherited: false },
        { strategy: "resume", enabled: resume, inherited: false },
      ] as const)
    const item = fixture("automatic")
    const reset = QuotaRecovery.recover(item.open, "automatic", policy)
    expect(yield* Strategies.retry(settings(true), 60_000, reset)).toBe(60_000)
    expect(item.calls).toHaveLength(0)
    expect(yield* Strategies.retry(settings(true), 3_600_000, reset)).toBe(0)
    expect(yield* Strategies.retry(settings(true), undefined, reset)).toBeUndefined()
    expect(item.calls).toHaveLength(1)
    const paused = fixture("paused")
    expect(
      yield* Strategies.retry(settings(false), undefined, QuotaRecovery.recover(paused.open, "paused", policy)),
    ).toBeUndefined()
    expect(paused.calls).toHaveLength(1)
    const lost = fixture("unknown")
    const transport = Effect.succeed({ ...lost.client, consume: () => Effect.fail("lost") })
    expect(
      yield* Strategies.retry(settings(true), undefined, QuotaRecovery.recover(transport, "unknown", policy)),
    ).toBeUndefined()
    expect(yield* QuotaRecovery.history("unknown")).toMatchObject([{ outcome: "uncertain" }])
  }),
)

it.effect("only a confirmed reset wakes same-account waiters, including a late observer", () =>
  Effect.gen(function* () {
    const account = "coordinated"
    const item = fixture(account)
    const waiting = QuotaRecovery.restoredAfter(account, 0)
    const others = yield* Effect.forEach([1, 2, 3], () => waiting.pipe(Effect.forkChild({ startImmediately: true })))
    const separate = yield* QuotaRecovery.restoredAfter("another", 0).pipe(Effect.forkChild({ startImmediately: true }))
    yield* TestClock.adjust("1 second")
    expect(yield* QuotaRecovery.recover(item.open, account, policy)).toBe("reset")
    yield* Effect.forEach(others, (fiber) => Fiber.join(fiber))
    yield* waiting
    expect(separate.pollUnsafe()).toBeUndefined()
    expect(item.calls).toHaveLength(1)
  }),
)

it.effect("only one session can spend the next reset, and the rolling cap survives another request", () =>
  Effect.gen(function* () {
    const account = "shared"
    const first = fixture(account)
    const second = fixture(account)
    const results = yield* Effect.all(
      [first, second].map((item) => QuotaRecovery.recover(item.open, account, policy)),
      { concurrency: 2 },
    )
    expect(results).toContain("reset")
    const calls = [...first.calls, ...second.calls]
    expect(calls).toHaveLength(1)
    expect(calls[0]?.creditId).toBe("first")
    expect(yield* QuotaRecovery.history(account)).toMatchObject([{ id: calls[0]?.idempotencyKey, outcome: "reset" }])
    const next = fixture(account)
    next.state.rateLimitResetCredits.credits[2]!.id = "new"
    expect(yield* QuotaRecovery.recover(next.open, account, { ...policy, maxIn24Hours: 3 })).toBe("duplicate")
    expect(yield* QuotaRecovery.recover(next.open, account, { ...policy, requestID: "next" })).toBe("limit")
    expect(next.calls).toHaveLength(0)
  }),
)

it.effect("unknown permission, wrong account, spend controls and reserve cannot authorize a reset", () =>
  Effect.gen(function* () {
    const account = "restricted"
    const item = fixture(account)
    expect(yield* QuotaRecovery.recover(item.open, account)).toBe("denied")
    expect(yield* QuotaRecovery.recover(item.open, "other", policy)).toBe("unavailable")
    expect(yield* QuotaRecovery.recover(item.open, account, { ...policy, reserve: 2 })).toBe("ineligible")
    const missing = { ...item.client, read: () => Effect.succeed({ ...item.state, ordinaryUsageAllowed: null }) }
    expect(yield* QuotaRecovery.recover(Effect.succeed(missing), account, policy)).toBe("ineligible")
    expect(yield* QuotaRecovery.recover(item.open, account, { ...policy, allowed: Effect.succeed(false) })).toBe(
      "cancelled",
    )
    item.state.rateLimits.spendControlReached = true
    expect(yield* QuotaRecovery.recover(item.open, account, { ...policy, requestID: "next" })).toBe("ineligible")
    expect(item.calls).toHaveLength(0)
  }),
)

it.effect("GLM keys share a spending limit across concurrent claims without sharing history", () =>
  Effect.gen(function* () {
    const calls: string[] = []
    const attempt = (key: string, owner?: string) => {
      const accountId = `glm:zai:${key}`
      const client: QuotaRecovery.Plan = {
        stillActive: Effect.succeed(true),
        inspect: Effect.sync(() => ({
          accountId,
          region: "zai",
          owner,
          ordinaryUsageAllowed: calls.includes(key),
          available: 2,
          eligible: () => [{ id: `${key}-first` }, { id: `${key}-last` }],
        })),
        apply: () =>
          Effect.sync(() => {
            calls.push(key)
            return { outcome: "reset" as const }
          }),
      }
      return QuotaRecovery.recover(Effect.succeed(client), accountId, { ...policy, requestID: key })
    }
    const results = yield* Effect.all([attempt("one", "atlas"), attempt("two", "atlas")], { concurrency: 2 })
    expect(calls).toHaveLength(1)
    expect(results).toContain("reset")
    expect(results.some((status) => status === "busy" || status === "limit")).toBe(true)
    expect(yield* attempt("three", "atlas")).toBe("limit")
    expect(yield* QuotaRecovery.history("glm:zai:three")).toEqual([])
    expect(yield* attempt("unknown")).toBe("limit")
    expect(yield* attempt("four", "delta")).toBe("reset")
    yield* TestClock.adjust("24 hours")
    expect(yield* attempt("three", "atlas")).toBe("reset")
  }),
)

it.effect("a lost response triggers a fresh read and blocks a second client even with another credit", () =>
  Effect.gen(function* () {
    const account = "interrupted"
    const item = fixture(account)
    let reads = 0
    const lost = {
      read: () =>
        Effect.sync(() => {
          reads++
          return item.state
        }),
      consume: () => Effect.fail("connection closed"),
    }
    expect(yield* QuotaRecovery.recover(Effect.succeed(lost), account, policy)).toBe("uncertain")
    expect(reads).toBe(2)
    item.state.rateLimitResetCredits.credits[2]!.id = "other"
    expect(yield* QuotaRecovery.recover(item.open, account, { ...policy, requestID: "other" })).toBe("uncertain")
    const reconcile = { action: "reconcile", credentialID: Credential.ID.create() } as const
    const check = QuotaRecovery.manual(item.open, account, reconcile)
    const observer = QuotaRecovery.restoredAfter(account, 0)
    const waiting = yield* observer.pipe(Effect.forkChild({ startImmediately: true }))
    yield* TestClock.adjust("1 second")
    item.state.rateLimitResetCredits.credits = []
    expect((yield* check).status).toBe("uncertain")
    item.state.ordinaryUsageAllowed = true
    item.state.accountId = "wrong"
    expect((yield* check).status).toBe("unavailable")
    expect(waiting.pollUnsafe()).toBeUndefined()
    item.state.accountId = account
    expect((yield* check).status).toBe("restored")
    yield* Fiber.join(waiting)
    yield* observer
    expect((yield* check).status).toBe("restored")
    expect(yield* QuotaRecovery.history(account)).toMatchObject([{ outcome: "restored" }])
    expect(item.calls).toHaveLength(0)
  }),
)

it.effect("interruption during consume leaves a durable claim before another session can spend", () =>
  Effect.gen(function* () {
    const account = "pending"
    const item = fixture(account)
    const started = yield* Deferred.make<void>()
    const client = {
      ...item.client,
      consume: () => Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never)),
    }
    const fiber = yield* QuotaRecovery.recover(Effect.succeed(client), account, policy).pipe(Effect.forkChild())
    yield* Deferred.await(started)
    const check = QuotaRecovery.manual(item.open, account, {
      action: "reconcile",
      credentialID: Credential.ID.create(),
    })
    item.state.ordinaryUsageAllowed = true
    expect((yield* check).status).toBe("uncertain")
    yield* Fiber.interrupt(fiber)
    expect(yield* QuotaRecovery.history(account)).toMatchObject([{ outcome: "pending" }])
    expect(yield* QuotaRecovery.recover(item.open, account, policy)).toBe("uncertain")
    expect((yield* check).status).toBe("restored")
    expect(item.calls).toHaveLength(0)
  }),
)

it.effect("a manual choice can spend the second matching reset, never a replacement", () =>
  Effect.gen(function* () {
    const item = fixture("choice")
    const credentialID = Credential.ID.create()
    const credits = item.state.rateLimitResetCredits.credits
    credits.push({ ...credit, id: "another", expiresAt: null })
    item.state.rateLimitResetCredits.availableCount = credits.length
    const review = yield* QuotaRecovery.manual(item.open, "choice", {
      credentialID,
      action: "review",
      choice: { expiresAt: null, ordinal: 1 },
    })
    expect(review.status).toBe("ready")
    const confirm = QuotaRecovery.manual(item.open, "choice", {
      credentialID,
      action: "confirm",
      confirmation: review.confirmation,
    })
    credits[3].id = "replacement"
    expect((yield* confirm).status).toBe("denied")
    expect(item.calls).toHaveLength(0)
    credits[3].id = "another"
    credits.reverse()
    expect((yield* confirm).status).toBe("reset")
    expect(item.calls.map((call) => call.creditId)).toEqual(["another"])
  }),
)

it.effect("manual approval expires and cannot move to another card; confirmed recovery requires a fresh read", () =>
  Effect.gen(function* () {
    const account = "approval"
    const item = fixture(account)
    const credentialID = Credential.ID.create()
    const review = QuotaRecovery.manual(item.open, account, { credentialID, action: "review" })
    const approval = yield* review
    const confirm = QuotaRecovery.manual(item.open, account, {
      credentialID,
      action: "confirm",
      confirmation: approval.confirmation,
    })
    item.state.rateLimitResetCredits.credits[2]!.id = "replacement"
    expect((yield* confirm).status).toBe("denied")
    item.state.rateLimitResetCredits.credits[2]!.id = "first"
    yield* TestClock.adjust("121 seconds")
    expect((yield* confirm).status).toBe("denied")
    const slow = Effect.succeed({ ...item.client, consume: () => Effect.succeed({ outcome: "reset" }) })
    const result = yield* QuotaRecovery.manual(slow, account, {
      credentialID,
      action: "confirm",
      confirmation: (yield* review).confirmation,
    })
    expect(result.status).toBe("uncertain")
    item.state.ordinaryUsageAllowed = true
    const checked = yield* QuotaRecovery.manual(item.open, account, { credentialID, action: "reconcile" })
    expect(checked.status).toBe("reset")
    expect(item.calls).toHaveLength(0)
  }),
)
