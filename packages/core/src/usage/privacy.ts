export * as UsagePrivacy from "./privacy.js"

import { UsageLimits } from "@opencode/schema/usage-limits"
import { makeLocationNode } from "@opencode/util/effect/app-node"
import { and, eq, gte, lt } from "drizzle-orm"
import { Clock, Context, Deferred, Effect, Layer, Option, Schema, Semaphore } from "effect"
import { Database } from "../database/database.js"
import { KV } from "../kv.js"
import { KVTable } from "../kv/sql.js"
import { UsageBackfill } from "./backfill.js"
import { UsageRegistry } from "./registry.js"
import { UsageAttemptTable } from "./sql.js"

export class Service extends Context.Service<Service, ReturnType<typeof make>>()("@opencode/UsagePrivacy") {}

export const node = makeLocationNode({
  service: Service,
  deps: [Database.node, KV.node, UsageRegistry.scopeKey],
  layer: Layer.effect(
    Service,
    Effect.gen(function* () {
      const database = yield* Database.Service
      const kv = yield* KV.Service
      const scope = yield* UsageRegistry.ScopeKey
      const key = `usage:privacy:${scope}`
      const value = yield* kv.get(key)
      const settings =
        value === undefined
          ? ({ remote: true, analytics: true, days: 90 } as const)
          : Option.getOrElse(Schema.decodeUnknownOption(UsageLimits.Privacy)(value), () => ({
              remote: false,
              analytics: false,
              days: 90 as const,
            }))
      return Service.of(make(database.db, kv, scope, key, settings, yield* Semaphore.make(1)))
    }),
  ),
})

function make(
  db: Database.Interface["db"],
  kv: KV.Interface,
  scope: string,
  key: string,
  initial: UsageLimits.Privacy,
  lock: Semaphore.Semaphore,
) {
  let settings = initial
  let analytics = 0
  let remote = Deferred.makeUnsafe<void>()
  const here = eq(UsageAttemptTable.scope, scope)
  const cutoff = (now: number) => now - settings.days * 86_400_000
  const change = (input: UsageLimits.PrivacyInput, preserve: Effect.Effect<void>, reset: () => void) =>
    lock.withPermit(
      Effect.gen(function* () {
        const clear = "clear" in input
        const next = clear ? settings : { ...settings, ...input }
        const now = yield* Clock.currentTimeMillis
        yield* db
          .transaction(
            () =>
              Effect.gen(function* () {
                if (clear || !next.analytics) {
                  // A running import re-reads this cursor in the same transaction as each page.
                  yield* kv.set(UsageBackfill.key(scope), { source: "done", from: 0, until: 0, after: 0, sequence: -1 })
                }
                if (clear) {
                  yield* preserve
                  yield* db.delete(UsageAttemptTable).where(here).run()
                  const prefix = `usage:remote:1:${scope}:`
                  yield* db
                    .delete(KVTable)
                    .where(and(gte(KVTable.key, prefix), lt(KVTable.key, KV.prefixEnd(prefix)!)))
                    .run()
                  return
                }
                if (next.days < settings.days) {
                  yield* db
                    .delete(UsageAttemptTable)
                    .where(and(here, lt(UsageAttemptTable.time_started, now - next.days * 86_400_000)))
                    .run()
                }
                yield* kv.set(key, { ...next })
              }),
            { behavior: "immediate" },
          )
          .pipe(Effect.orDie)
        if (clear || next.analytics !== settings.analytics) analytics++
        if (clear || next.remote !== settings.remote || "polling" in input) {
          const previous = remote
          remote = Deferred.makeUnsafe<void>()
          yield* Deferred.succeed(previous, undefined)
        }
        settings = next
        if (clear) reset()
        return next
      }).pipe(Effect.uninterruptible),
    )
  return {
    current: () => settings,
    allows: (provider: string) => settings.remote && (settings.polling?.providers?.includes(provider) ?? true),
    cutoff,
    change,
    write: lock.withPermit,
    analytics: () => (settings.analytics ? analytics : undefined),
    remote: () => (settings.remote ? remote : undefined),
  }
}
