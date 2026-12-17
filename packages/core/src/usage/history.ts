export * as UsageHistory from "./history.js"

import { makeLocationNode } from "@opencode/util/effect/app-node"
import { and, desc, eq, gt, gte, inArray, isNotNull, isNull, lt, lte, sql } from "drizzle-orm"
import { Model } from "@opencode/schema/model"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Context, Effect, Layer } from "effect"
import { Database } from "../database/database.js"
import { storedAbsolutePath } from "../database/path.js"
import { Location } from "../location.js"
import { UsageBackfill } from "./backfill.js"
import { SessionTable } from "../session/sql.js"
import type { UsageLedger } from "./ledger.js"
import { UsageRegistry } from "./registry.js"
import { UsageAttemptTable } from "./sql.js"

type Attempt = UsageLedger.Attempt
const table = UsageAttemptTable

export class Service extends Context.Service<Service, ReturnType<typeof make>>()("@opencode/UsageHistory") {}

export const node = makeLocationNode({
  service: Service,
  deps: [Database.node, UsageRegistry.scopeKey, UsageRegistry.budgetScope, Location.node],
  layer: Layer.effect(
    Service,
    Effect.gen(function* () {
      const db = (yield* Database.Service).db
      const scope = yield* UsageRegistry.ScopeKey
      const budget = yield* UsageRegistry.BudgetScope
      const location = yield* Location.Service
      return Service.of(make(db, scope, location, budget))
    }),
  ),
})

function make(db: Database.Interface["db"], scope: string, location: Location.Ref, budget: string) {
  const here = eq(table.scope, scope)
  const start = (item: Attempt) =>
    db
      .insert(table)
      .values({
        id: item.id,
        scope,
        budget_scope: item.local ? null : budget,
        budget_owner: item.local ? null : item.budgetOwner,
        project_id: item.projectID,
        session_id: item.sessionID,
        message_id: item.assistantMessageID,
        user_message_id: item.userMessageID,
        agent: item.agent,
        step_id: item.stepID,
        ordinal: item.number,
        operation: item.operation,
        connection_id: item.connectionID,
        route_reason: item.reason,
        generate_reason: item.generateReason,
        generation_id: item.generationID,
        generation_retry: item.generationRetry,
        tool_choice_fallback: item.toolChoiceFallback,
        summary_id: item.summary?.id,
        summary_trigger: item.summary?.trigger,
        summary_created: item.summary?.created,
        provider_id: item.providerID,
        model_id: item.modelID,
        video_id: item.videoID,
        time_started: item.started,
        // An unfinished dispatch remains visible after a crash, without claiming it was billed.
        outcome: "interrupted",
      })
      .onConflictDoNothing()
      .run()
      .pipe(Effect.orDie)

  // Only a pending dispatch can settle. Replayed responses and late completions after erasure are no-ops.
  const finish = (item: Attempt) => {
    const spend =
      item.operation === "video-result" && item.spend && item.videoID
        ? sql`CASE WHEN NOT EXISTS (
          SELECT 1 FROM usage_attempt WHERE scope = ${scope} AND video_id = ${item.videoID}
          AND operation = 'video-result' AND spend IS NOT NULL
        ) THEN ${JSON.stringify(item.spend)} END`
        : item.spend
    return db
      .update(table)
      .set({
        status: item.status,
        time_ended: item.ended,
        time_first_token: item.firstToken,
        outcome: item.outcome,
        spend,
      })
      .where(and(here, eq(table.id, item.id), isNull(table.time_ended)))
      .run()
      .pipe(Effect.orDie)
  }

  const minute = Effect.fn("UsageHistory.minute")(function* (now: number, ids?: string[]) {
    const rows = yield* db
      .select({ id: table.connection_id, time: table.time_started })
      .from(table)
      .where(
        and(
          here,
          ids && inArray(table.connection_id, ids),
          gt(table.time_started, now - 60_000),
          lte(table.time_started, now),
        ),
      )
      .orderBy(table.time_started)
      .all()
      .pipe(Effect.orDie)
    const times = new Map<string, number[]>()
    for (const row of rows) {
      if (!row.id) continue
      const values = times.get(row.id)
      if (values) values.push(row.time)
      else times.set(row.id, [row.time])
    }
    return times
  })

  // Keep the last minute across midnight. A missing usage report must not count as zero tokens.
  const activity = Effect.fn("UsageHistory.activity")(function* (now: number, midnight: number, ids?: string[]) {
    const rows = yield* db
      .select({
        id: table.connection_id,
        modelID: table.model_id,
        last: sql<number>`max(time_started)`,
        today: sql<number>`count(*) filter (where time_started >= ${midnight})`,
        reported: sql<
          number | null
        >`sum(json_extract(spend,'$.usd')) filter (where time_started >= ${midnight} and json_extract(spend,'$.pricing')='provider')`,
        estimate: sql<
          number | null
        >`sum(json_extract(spend,'$.usd')) filter (where time_started >= ${midnight} and json_extract(spend,'$.pricing')='estimate')`,
        equivalent: sql<
          number | null
        >`sum(json_extract(spend,'$.equivalent')) filter (where time_started >= ${midnight})`,
        planRequests: sql<number>`count(*) filter (where time_started >= ${midnight} and json_extract(spend,'$.pricing')='subscription')`,
        freeRequests: sql<number>`count(*) filter (where time_started >= ${midnight} and json_extract(spend,'$.pricing')='free')`,
        unpriced: sql<number>`count(*) filter (where time_started >= ${midnight} and json_extract(spend,'$.usd') is null and json_extract(spend,'$.pricing') is not 'subscription')`,
        tokens: sql<number | null>`sum(json_extract(spend, '$.total')) filter (where time_started >= ${midnight})`,
        minute: sql<number | null>`sum(json_extract(spend, '$.total')) filter (where time_started > ${now - 60_000})`,
      })
      .from(table)
      .where(
        and(
          here,
          ids && inArray(table.connection_id, ids),
          gte(table.time_started, Math.min(midnight, now - 59_999)),
          lte(table.time_started, now),
          isNotNull(table.connection_id),
        ),
      )
      .groupBy(table.connection_id, table.model_id)
      .orderBy(sql`max(time_started) desc`)
      .all()
      .pipe(Effect.orDie)
    return Map.groupBy(rows, (row) => row.id)
  })

  const recent = Effect.fn("UsageHistory.recent")(function* () {
    const rows = yield* db
      .select({ item: table, parent: SessionTable.parent_id })
      .from(table)
      .leftJoin(SessionTable, eq(SessionTable.id, table.session_id))
      .where(and(here, isNotNull(table.ordinal)))
      .orderBy(desc(table.time_started), sql`usage_attempt.rowid DESC`)
      .limit(256)
      .all()
      .pipe(Effect.orDie)
    return rows.reverse().flatMap(({ item, parent }): Attempt[] => {
      if (!item.connection_id || !item.model_id || !item.ordinal) return []
      return [
        {
          id: item.id,
          projectID: item.project_id,
          sessionID: item.session_id ?? undefined,
          parentID: parent ?? undefined,
          assistantMessageID: item.message_id ?? undefined,
          userMessageID: item.user_message_id ?? undefined,
          agent: item.agent ?? undefined,
          stepID: item.step_id,
          number: item.ordinal,
          operation: item.operation,
          connectionID: item.connection_id,
          reason: item.route_reason ?? undefined,
          generateReason: item.generate_reason ?? undefined,
          generationID: item.generation_id ?? undefined,
          generationRetry: item.generation_retry ?? undefined,
          toolChoiceFallback: item.tool_choice_fallback ?? undefined,
          summary:
            item.summary_id && item.summary_trigger && item.summary_created !== null
              ? {
                  id: item.summary_id,
                  trigger: item.summary_trigger,
                  created: item.summary_created,
                  ready: item.summary_ready ?? undefined,
                  wait: item.summary_wait ?? undefined,
                  outcome: item.summary_outcome ?? undefined,
                }
              : undefined,
          providerID: item.provider_id ?? undefined,
          modelID: item.model_id,
          videoID: item.video_id ?? undefined,
          started: item.time_started,
          firstToken: item.time_first_token ?? undefined,
          ended: item.time_ended ?? item.time_started,
          status: item.status ?? undefined,
          outcome: item.outcome,
          spend: item.spend ?? undefined,
        },
      ]
    })
  })

  // Range aggregates read only indexed observations, never the session transcript.
  const totals = (from: number, to: number, connection?: string, models?: readonly string[]) =>
    db
      .select({
        messages: sql<number>`count(distinct user_message_id)`,
        steps: sql<number>`count(distinct step_id)`,
        attempts: sql<number>`count(ordinal)`,
        first: sql<number | null>`min(time_started)`,
        unpriced: sql<number>`count(*) filter (where json_extract(spend,'$.usd') is null and json_extract(spend,'$.pricing') is not 'subscription')`,
        retries: sql<number>`count(*) filter (where ordinal > 1)`,
        failures: sql<number>`count(*) filter (where outcome = 'failed')`,
        unknownRoute: sql<number>`count(*) filter (where connection_id is null)`,
        tokens: sql<number | null>`sum(json_extract(spend, '$.total'))`,
        usd: sql<number | null>`sum(json_extract(spend, '$.usd'))`,
      })
      .from(table)
      .where(
        and(
          here,
          gte(table.time_started, from),
          lt(table.time_started, to),
          connection === undefined ? undefined : eq(table.connection_id, connection),
          models
            ? inArray(
                table.model_id,
                models.map((id) => Model.ID.make(id)),
              )
            : undefined,
        ),
      )
      .get()
      .pipe(Effect.orDie)

  const manual = Effect.fn("UsageHistory.manual")(function* (now: number, limits: Map<string, unknown>) {
    const result = new Map<string, UsageLimits.Measurement[]>()
    const day = 86400000
    const start = Math.floor(now / day) * day
    const date = new Date(now)
    const week = start - ((date.getUTCDay() + 6) % 7) * day
    const month = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)
    const next = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)
    const periods = {
      tpm: [now - 59999, 0],
      dailyRequests: [start, start + day],
      dailyTokens: [start, start + day],
      weeklyRequests: [week, week + 7 * day],
      weeklyTokens: [week, week + 7 * day],
      monthlyRequests: [month, next],
      monthlyTokens: [month, next],
    } as const
    const windows = [...limits].flatMap(([key, limit]) => {
      const [id, suffix] = key.split(":")
      const kind = Object.keys(periods).find((name): name is keyof typeof periods => name === suffix)
      if (!kind || typeof limit !== "number" || !Number.isSafeInteger(limit) || limit <= 0) return []
      return [{ id, kind, limit, start: periods[kind][0] }]
    })
    if (!windows.length) return result
    const rows = yield* db
      .all<{ idx: number; requests: number; tokens: number | null; missing: number; first: number | null }>(
        sql`
      SELECT w.key AS idx,count(${table.id}) AS requests,sum(json_extract(spend,'$.total')) AS tokens,
        count(${table.id}) filter(where json_extract(spend,'$.total') is null) AS missing,min(time_started) AS first
      FROM json_each(${JSON.stringify(windows)}) w LEFT JOIN ${table}
        ON ${here} AND connection_id=json_extract(w.value,'$.id') AND time_started>=json_extract(w.value,'$.start') AND time_started<=${now}
      GROUP BY w.key`,
      )
      .pipe(Effect.orDie)
    for (const row of rows) {
      const item = windows[row.idx]
      const tokens = item.kind === "tpm" || item.kind.endsWith("Tokens")
      const unit = tokens ? "tokens" : "requests"
      const used = tokens ? (row.missing ? undefined : (row.tokens ?? 0)) : row.requests
      const end = periods[item.kind][1]
      const reset = end || (row.first === null ? undefined : row.first + 60000)
      const values = result.get(item.id) ?? []
      values.push({
        manualKind: item.kind,
        scope: { type: "connection", id: item.id },
        source: "manual",
        unit,
        resource: unit,
        state: used === undefined ? "unknown" : "known",
        used,
        limit: item.limit,
        remaining: used === undefined ? undefined : Math.max(0, item.limit - used),
        observedAt: now,
        successfulAt: now,
        freshUntil: reset,
        resetsAt: end || undefined,
        window: end ? { type: "fixed", start: item.start, end } : { type: "rolling", durationMs: 60000 },
      })
      result.set(item.id, values)
    }
    return result
  })

  const analysis = Effect.fn("UsageHistory.analysis")(function* (input: UsageLimits.AnalysisQuery) {
    const points = input.boundaries
    if (points.some((point, i) => i > 0 && point <= points[i - 1])) return null
    const tree = input.tree && input.group === "session"
    if (input.top && (tree || input.group === "time" || input.offset)) return null
    const visible = sql`SELECT id AS sid, parent_id AS parent FROM ${SessionTable}
      WHERE directory = ${storedAbsolutePath(location.directory)} AND workspace_id IS ${location.workspaceID ?? null}`
    const dimensions = {
      provider: table.provider_id,
      model: table.model_id,
      connection: table.connection_id,
      project: table.project_id,
      session: table.session_id,
      agent: table.agent,
      generation: sql`CASE WHEN operation='generate' THEN coalesce(generate_reason,'unknown') END`,
      summary: sql`CASE WHEN summary_id IS NOT NULL THEN coalesce(summary_outcome,'unknown') END`,
    }
    const filter = and(
      here,
      input.group === "generation" ? eq(table.operation, "generate") : undefined,
      input.group === "summary" ? isNotNull(table.summary_id) : undefined,
      ...Object.entries(dimensions).map(([field, column]) => {
        const value = input[field as keyof typeof dimensions]
        if (input.tree && field === "session" && value !== undefined)
          return sql`${column} IN (
            WITH RECURSIVE visible AS (${visible}), descendants(id) AS (
              SELECT sid FROM visible WHERE sid = ${value}
              UNION SELECT sid FROM visible JOIN descendants ON visible.parent = descendants.id
            ) SELECT id FROM descendants
          )`
        return value === undefined ? undefined : sql`${column} = ${value}`
      }),
    )
    const where = and(filter, gte(table.time_started, points[0]), lt(table.time_started, points[points.length - 1]))
    const metrics = sql`
      min(time_started) AS first, max(time_started) AS last, count(ordinal) AS attempts,
      count(${table.id}) filter (where ordinal is null) AS imported,
      count(${table.id}) filter (where json_extract(spend,'$.total') is null) AS missingTokens,
      count(*) filter (where operation='compaction') AS compactions,
      count(distinct step_id) AS steps, count(distinct user_message_id) AS messages,
      count(*) filter (where ordinal > 1) AS retries,
      count(*) filter (where outcome='failed') AS failures,
      count(*) filter (where status=429) AS limited,
      sum(json_extract(spend,'$.input')) AS input,
      sum(json_extract(spend,'$.output')) AS output,
      sum(json_extract(spend,'$.total')) AS total,
      sum(json_extract(spend,'$.reasoning')) AS reasoning,
      sum(json_extract(spend,'$.read')) AS read,
      sum(json_extract(spend,'$.write')) AS write,
      1.0 * sum(json_extract(spend,'$.read')) filter (where json_extract(spend,'$.input')>0)
        / nullif(sum(json_extract(spend,'$.input')) filter (where json_extract(spend,'$.read') is not null),0) AS cacheShare,
      sum(json_extract(spend,'$.usd')) filter (where json_extract(spend,'$.pricing')='provider') AS reported,
      sum(json_extract(spend,'$.usd')) filter (where json_extract(spend,'$.pricing')='estimate') AS estimate,
      sum(json_extract(spend,'$.equivalent')) AS equivalent,
      count(*) filter (where json_extract(spend,'$.pricing')='subscription') AS planRequests,
      count(*) filter (where json_extract(spend,'$.pricing')='free') AS freeRequests,
      sum(json_extract(spend,'$.usd')) filter (where ordinal is null and json_extract(spend,'$.usd')>0) AS historical,
      count(${table.id}) filter (where (json_extract(spend,'$.usd') is null and json_extract(spend,'$.pricing') is not 'subscription')
        or (ordinal is null and json_extract(spend,'$.usd')=0)) AS unpriced,
      avg(time_first_token-time_started) filter (where time_first_token>=time_started) AS ttft,
      avg(time_ended-time_started) filter (where time_ended>=time_started) AS latency,
      1000.0 * sum(json_extract(spend,'$.output')) filter (where time_ended>time_first_token)
        / nullif(sum(time_ended-time_first_token) filter (where time_ended>time_first_token and json_extract(spend,'$.output') is not null),0) AS speed`
    // Distinct steps and messages can span buckets; totals must use the full range.
    const [total] = yield* db
      .all<UsageLimits.Aggregate>(sql`SELECT NULL AS key, ${metrics} FROM ${table} WHERE ${where}`)
      .pipe(Effect.orDie)
    if (input.group === "time") {
      // Only bind the bucket's time range here. With both ranges SQLite can
      // seek over the whole report for each bucket and filter after the scan.
      const intervals = points.slice(1).map((end, i) => [points[i], end])
      const rows = yield* db
        .all<UsageLimits.Aggregate>(
          sql`
        SELECT cast(json_extract(b.value,'$[0]') as text) AS key, ${metrics}
        FROM json_each(${JSON.stringify(intervals)}) b LEFT JOIN ${table}
          ON ${filter} AND time_started>=json_extract(b.value,'$[0]') AND time_started<json_extract(b.value,'$[1]')
        GROUP BY b.key ORDER BY b.key`,
        )
        .pipe(Effect.orDie)
      return { total, rows, more: false }
    }
    const field = dimensions[input.group]
    const sort = sql.identifier(input.sort ?? "last")
    const direction = input.ascending ? sql`ASC` : sql`DESC`
    if (tree) {
      // One (ancestor, leaf) pair per subtree. Never follow forks or cross a Location.
      // The total above counts each physical attempt once, even when rows overlap.
      const rows = yield* db
        .all<UsageLimits.Aggregate>(
          sql`
        WITH RECURSIVE visible AS (${visible}),
        matching AS (SELECT * FROM ${table} WHERE ${where}),
        links(root, leaf) AS (
          SELECT DISTINCT session_id, session_id FROM matching
          UNION
          SELECT p.sid, links.leaf FROM links
          JOIN visible c ON c.sid = links.root JOIN visible p ON p.sid = c.parent
          WHERE links.root IS NOT ${input.session ?? null}
        )
        SELECT root AS key,
          (SELECT p.sid FROM visible c JOIN visible p ON p.sid=c.parent WHERE c.sid=root) AS parent,
          ${metrics}
        FROM links JOIN matching AS usage_attempt ON usage_attempt.session_id IS links.leaf
        GROUP BY root ORDER BY ${sort} ${direction} NULLS LAST, root LIMIT 201 OFFSET ${input.offset ?? 0}
      `,
        )
        .pipe(Effect.orDie)
      return { total, rows: rows.slice(0, 200), more: rows.length > 200 }
    }
    const rows = yield* db
      .all<UsageLimits.Aggregate>(
        sql`
      SELECT ${field} AS key, ${metrics} FROM ${table} WHERE ${where}
      GROUP BY ${field} ORDER BY ${sort} ${direction} NULLS LAST, ${field} LIMIT ${input.top ? 6 : 201} OFFSET ${input.offset ?? 0}`,
      )
      .pipe(Effect.orDie)
    if (input.top && rows.length > 5) {
      const leaders = rows.slice(0, 5)
      const rest = and(where, ...leaders.map((row) => sql`${field} IS NOT ${row.key}`))
      const [others] = yield* db
        .all<UsageLimits.Aggregate>(sql`SELECT NULL AS key, ${metrics} FROM ${table} WHERE ${rest}`)
        .pipe(Effect.orDie)
      return { total, rows: leaders, others, more: false }
    }
    return { total, rows: rows.slice(0, 200), more: rows.length > 200 }
  })

  const prune = (before: number) =>
    db
      .delete(table)
      .where(and(here, lt(table.time_started, before)))
      .run()
      .pipe(Effect.orDie)

  return {
    start,
    finish,
    recent,
    lastRoute: Effect.fn("UsageHistory.lastRoute")(function* (input: UsageLimits.RouteInput) {
      if (!input.sessionID) return
      const row = yield* db
        .select({ id: table.connection_id, reason: table.route_reason })
        .from(table)
        .where(
          and(
            here,
            eq(table.session_id, input.sessionID),
            eq(table.operation, "chat"),
            eq(table.provider_id, input.providerID),
            eq(table.model_id, input.modelID),
            isNotNull(table.ordinal),
          ),
        )
        .orderBy(desc(table.time_started), sql`usage_attempt.rowid DESC`)
        .limit(1)
        .get()
        .pipe(Effect.orDie)
      if (row?.id) return { id: row.id, reason: row.reason ?? ("active" as const) }
    }),
    summary: (id: string, update: Pick<UsageLedger.Summary, "ready" | "wait" | "outcome">) =>
      db
        .update(table)
        .set({ summary_ready: update.ready, summary_wait: update.wait, summary_outcome: update.outcome })
        .where(and(here, eq(table.summary_id, id), isNull(table.summary_outcome)))
        .run()
        .pipe(
          Effect.asVoid,
          Effect.catchCause(() => Effect.logWarning("Usage summary update failed")),
        ),
    minute,
    activity,
    totals,
    analysis,
    manual,
    prune,
    backfill: UsageBackfill.make(db, scope, location),
  }
}
