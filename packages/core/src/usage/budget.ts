export * as UsageBudget from "./budget.js"

import { ProjectID } from "@opencode/schema/project-id"
import { Provider } from "@opencode/schema/provider"
import { UsageLimits } from "@opencode/schema/usage-limits"
import { makeLocationNode } from "@opencode/util/effect/app-node"
import { and, eq, gte, lte, sql } from "drizzle-orm"
import { Context, Effect, Layer, Option, Schema } from "effect"
import { Database } from "../database/database.js"
import { KV } from "../kv.js"
import { Location } from "../location.js"
import { UsageRegistry } from "./registry.js"
import type { UsageLedger } from "./ledger.js"
import { UsageAttemptTable } from "./sql.js"

type Input = UsageLimits.BudgetInput
type Target = {
  scope: Input["scope"]
  id: string
  connectionID?: string
}
type Dispatch = { budgetOwner: string; providerID?: string }
const periods = ["day", "week", "month"] as const
type Backup = NonNullable<UsageLimits.RouteGroup["backup"]>
const balance = Schema.decodeUnknownOption(
  Schema.Struct({
    start: Schema.Finite,
    used: Schema.Finite,
    held: Schema.Finite,
  }),
)
const hour = 3_600_000
const day = 24 * hour
const stored = Schema.Struct({
  ...UsageLimits.BudgetRule.fields,
  carried: Schema.optionalKey(
    Schema.Struct({ start: Schema.Finite, usd: Schema.Finite, previous: Schema.optionalKey(Schema.Finite) }),
  ),
})
const decode = Schema.decodeUnknownOption(stored)
const targetKey = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Tuple([UsageLimits.BudgetInput.fields.scope, Schema.String, UsageLimits.BudgetInput.fields.period]),
  ),
)
// Use the smallest reported billing unit (Copilot nano-AIU), including after clearing analytics.
const cost = sql`case when json_extract(spend,'$.pricing')='provider' then round(json_extract(spend,'$.usd') * 1e11) end`
function add(a: number, b: number) {
  return (Math.round(a * 1e11) + Math.round(b * 1e11)) / 1e11
}

function window(period: Input["period"], now: number) {
  const date = new Date(now)
  if (period === "month") {
    const first = (offset: number) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1)
    return { previous: first(-1), start: first(0), resetAt: first(1) }
  }
  const today = Math.floor(now / day) * day
  const start = period === "week" ? today - ((date.getUTCDay() + 6) % 7) * day : today
  const duration = period === "week" ? day * 7 : day
  return { previous: start - duration, start, resetAt: start + duration }
}

export class Service extends Context.Service<Service, ReturnType<typeof make>>()("@opencode/UsageBudget") {}

export const node = makeLocationNode({
  service: Service,
  deps: [
    Database.node,
    KV.node,
    Location.node,
    UsageRegistry.identity,
    UsageRegistry.scopeKey,
    UsageRegistry.budgetScope,
  ],
  layer: Layer.effect(
    Service,
    Effect.gen(function* () {
      const database = yield* Database.Service
      const kv = yield* KV.Service
      const location = yield* Location.Service
      const scope = yield* UsageRegistry.ScopeKey
      const boundary = yield* UsageRegistry.BudgetScope
      const identify = yield* UsageRegistry.Identity
      return Service.of(make(database.db, kv, location.project.id, scope, boundary, identify))
    }),
  ),
})

function make(
  db: Database.Interface["db"],
  kv: KV.Interface,
  project: ProjectID,
  scope: string,
  boundary: string,
  identify: typeof UsageRegistry.Identity.Service,
) {
  const prefix = `usage:budget:${boundary}:`
  // One aggregate per UTC period, shared across chats, keys and projects. An
  // interrupted request with unknown cost keeps its hold until the period ends.
  const spending = Effect.fn("UsageBudget.spending")(function* (now: number) {
    return yield* Effect.forEach(periods, (period) =>
      Effect.gen(function* () {
        const range = window(period, now)
        const key = `usage:backup:${boundary}:${period}`
        const value = yield* kv.get(key)
        const row = Option.getOrUndefined(balance(value))
        if (value !== undefined && !row) return yield* Effect.die("Invalid API budget")
        const current = row?.start === range.start ? row : undefined
        return {
          key,
          period,
          start: range.start,
          resetAt: range.resetAt,
          used: current?.used ?? 0,
          held: current?.held ?? 0,
        }
      }),
    )
  })
  const reserve = (now: number, policy: Backup, amount: number) =>
    db
      .transaction(
        () =>
          Effect.gen(function* () {
            const rows = yield* spending(now)
            const row = rows.find((item) => item.period === policy.period)!
            if (!(amount > 0) || !Number.isFinite(amount) || add(add(row.used, row.held), amount) > policy.limit)
              return false
            for (const item of rows)
              yield* kv.set(item.key, { start: item.start, used: item.used, held: add(item.held, amount) })
            return true
          }),
        { behavior: "immediate" },
      )
      .pipe(Effect.orDie)
  const settle = (started: number, amount: number, usd: number) =>
    db
      .transaction(
        () =>
          Effect.gen(function* () {
            for (const period of periods) {
              const key = `usage:backup:${boundary}:${period}`
              const row = Option.getOrUndefined(balance(yield* kv.get(key)))
              if (!row || row.start !== window(period, started).start) continue
              yield* kv.set(key, {
                start: row.start,
                used: add(row.used, usd),
                held: Math.max(0, add(row.held, -amount)),
              })
            }
          }),
        { behavior: "immediate" },
      )
      .pipe(Effect.orDie)
  const key = (target: Target, period: Input["period"]) => prefix + JSON.stringify([target.scope, target.id, period])
  // Unversioned folders all use ProjectID.global, but are not the same project.
  const common: Target[] = [
    { scope: "total", id: "" },
    { scope: "project", id: project === ProjectID.global ? scope : project },
  ]
  const targets = (entries: readonly UsageRegistry.Entry[]) => [
    ...common,
    ...entries.flatMap(({ route, connection }): Target[] => {
      const owner = identify(route, "budget")
      const connectionID = connection.id
      const account: Target = { scope: "account", id: owner.accountID ?? owner.id, connectionID }
      if (!connection.providerID) return [account]
      return [account, { scope: "provider", id: connection.providerID, connectionID }]
    }),
  ]
  const change = Effect.fn("UsageBudget.change")(function* (input: Input, entries: readonly UsageRegistry.Entry[]) {
    const target = targets(entries).find(
      (item) => item.scope === input.scope && item.connectionID === input.connectionID,
    )
    if (!target) return false
    const id = key(target, input.period)
    if (input.change === null) yield* kv.remove(id)
    else {
      const previous = Option.getOrUndefined(decode(yield* kv.get(id)))
      yield* kv.set(id, { ...input.change, ...(previous?.carried && { carried: previous.carried }) })
    }
    return true
  })

  const table = UsageAttemptTable
  // Only an explicitly configured budget keeps its period total independently
  // of analytics. Never copy a session, individual charge or timestamp into KV.
  const carry = Effect.fn("UsageBudget.carry")(function* (now: number, attempt?: UsageLedger.Attempt) {
    const spend = attempt?.spend
    if (attempt && (spend?.pricing !== "provider" || !spend.usd)) return
    for (const row of yield* KV.scanAll(kv, prefix)) {
      const target = Option.getOrUndefined(targetKey(row.key.slice(prefix.length)))
      const rule = Option.getOrUndefined(decode(row.value))
      if (!target || !rule) continue
      const [kind, id, period] = target
      if (attempt && kind === "project" && id !== common[1].id) continue
      const range = window(period, now)
      const start = range.start
      if (
        attempt &&
        (attempt.started < range.previous ||
          (kind === "account" && id !== attempt.budgetOwner) ||
          (kind === "provider" && id !== attempt.providerID))
      )
        continue
      const amount = attempt
        ? spend?.usd
        : (yield* db
            .select({ usd: sql<number | null>`sum(${cost}) / 1e11` })
            .from(table)
            .where(
              and(
                eq(table.scope, scope),
                eq(table.budget_scope, boundary),
                gte(table.time_started, start),
                lte(table.time_started, now),
                // The same folder can change projects, for example after git init.
                kind === "project" && id !== scope ? eq(table.project_id, ProjectID.make(id)) : undefined,
                kind === "account" ? eq(table.budget_owner, id) : undefined,
                kind === "provider" ? eq(table.provider_id, Provider.ID.make(id)) : undefined,
              ),
            )
            .get()
            .pipe(Effect.orDie))?.usd
      if (!amount) continue
      // A late completion belongs to its start period, even after the first new charge.
      const current = rule.carried?.start === start ? rule.carried : undefined
      const previous = rule.carried?.start === range.previous ? rule.carried.usd : current?.previous
      const carried =
        attempt && attempt.started < start
          ? current
            ? { ...current, previous: add(previous ?? 0, amount) }
            : { start: range.previous, usd: add(previous ?? 0, amount) }
          : { start, usd: add(current?.usd ?? 0, amount), ...(previous !== undefined && { previous }) }
      yield* kv.set(row.key, { limit: rule.limit, hard: rule.hard, carried })
    }
  })
  const read = Effect.fn("UsageBudget.read")(function* (
    now: number,
    selection: readonly UsageRegistry.Entry[] | Dispatch,
  ) {
    const rules = new Map((yield* KV.scanAll(kv, prefix)).map((row) => [row.key, row.value]))
    const rows: UsageLimits.LocalBudget[] = []
    if (!rules.size) return { rows, blocked: false }
    const check = "budgetOwner" in selection
    const allowed: Target[] = check
      ? [
          ...common,
          { scope: "account", id: selection.budgetOwner },
          ...(selection.providerID ? [{ scope: "provider" as const, id: selection.providerID }] : []),
        ]
      : targets(selection)
    for (const target of allowed) {
      for (const period of periods) {
        const id = key(target, period)
        if (!rules.has(id)) continue
        const rule = Option.getOrUndefined(decode(rules.get(id)))
        // More than one connection may refer to this account or provider.
        rules.delete(id)
        if (!rule || (check && !rule.hard)) continue
        const range = window(period, now)
        const filter =
          target.scope === "project"
            ? project === ProjectID.global
              ? eq(table.scope, scope)
              : eq(table.project_id, project)
            : target.scope === "provider"
              ? eq(table.provider_id, Provider.ID.make(target.id))
              : target.scope === "account"
                ? eq(table.budget_owner, target.id)
                : undefined
        const aggregate = rule.carried?.start === range.start ? rule.carried : undefined
        const carried = aggregate?.usd ?? 0
        const previous = rule.carried?.start === range.previous ? rule.carried.usd : aggregate?.previous
        const current = sql`time_started >= ${range.start}`
        const used = sql<number | null>`sum(${cost}) filter(where ${current}) / 1e11`
        const where = and(
          eq(table.budget_scope, boundary),
          gte(table.time_started, check ? range.start : range.previous),
          lte(table.time_started, now),
          filter,
        )
        if (check) {
          const value = yield* db.select({ used }).from(table).where(where).get().pipe(Effect.orDie)
          if (add(value?.used ?? 0, carried) >= rule.limit) return { rows, blocked: true }
          continue
        }
        const data = yield* db
          .select({
            used,
            samples: sql<number>`count(${cost}) filter(where ${current})`,
            unconfirmed: sql<number>`count(*) filter(where ${current} and ${cost} is null and coalesce(json_extract(spend,'$.pricing'),'') not in ('free','subscription'))`,
            previous: sql<number | null>`sum(${cost}) filter(where time_started < ${range.start}) / 1e11`,
            first: sql<number | null>`min(time_started) filter(where ${current} and ${cost} is not null)`,
            last: sql<number | null>`max(time_started) filter(where ${current} and ${cost} is not null)`,
          })
          .from(table)
          .where(where)
          .get()
          .pipe(Effect.orDie)
        if (!data) continue
        const total = add(data.used ?? 0, carried)
        const hourly =
          total > 0 && data.samples >= 3 && data.first !== null && data.last !== null && data.last - data.first >= hour
            ? (total * hour) / (now - range.start)
            : undefined
        const reached = hourly && total < rule.limit ? now + ((rule.limit - total) * hour) / hourly : undefined
        rows.push({
          limit: rule.limit,
          hard: rule.hard,
          scope: target.scope,
          connectionID: target.connectionID,
          period,
          start: range.start,
          resetAt: range.resetAt,
          used: total,
          samples: data.samples,
          unconfirmed: data.unconfirmed,
          previous: previous === undefined ? (data.previous ?? undefined) : add(data.previous ?? 0, previous),
          hourly,
          daily: hourly === undefined ? undefined : hourly * 24,
          exhaustedAt: reached !== undefined && reached < range.resetAt ? Math.ceil(reached) : undefined,
        })
      }
    }
    return { rows, blocked: false }
  })
  return {
    reserve,
    settle,
    spending,
    change: (input: Input, entries: readonly UsageRegistry.Entry[]) =>
      db.transaction(() => change(input, entries), { behavior: "immediate" }).pipe(Effect.orDie),
    preserve: (now: number) => carry(now),
    debit: (attempt: UsageLedger.Attempt) =>
      attempt.spend?.pricing === "provider" && attempt.spend.usd
        ? db.transaction(() => carry(attempt.ended, attempt), { behavior: "immediate" }).pipe(Effect.orDie)
        : Effect.void,
    list: (now: number, entries: readonly UsageRegistry.Entry[]) =>
      read(now, entries).pipe(Effect.map((result) => result.rows)),
    blocked: (now: number, dispatch: Dispatch) => read(now, dispatch).pipe(Effect.map((result) => result.blocked)),
  }
}
