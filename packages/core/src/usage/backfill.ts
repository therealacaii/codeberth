export * as UsageBackfill from "./backfill.js"

import { Event } from "@opencode/schema/event"
import { SessionEvent } from "@opencode/schema/session-event"
import { eq, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { DatabaseBatch } from "../database/batch.js"
import type { Database } from "../database/database.js"
import { storedAbsolutePath } from "../database/path.js"
import { EventTable } from "../event/sql.js"
import { KVTable } from "../kv/sql.js"
import type { Location } from "../location.js"
import { SessionMessageTable, SessionTable } from "../session/sql.js"
import { UsageAttemptTable } from "./sql.js"

const decode = Schema.decodeUnknownSync(
  Schema.Struct({
    from: Schema.Finite,
    until: Schema.Finite,
    after: Schema.Int,
    sequence: Schema.Int,
    source: Schema.Literals(["messages", "events", "done"]),
  }),
)
const usage = Event.versionedType(SessionEvent.UsageRecorded.type, SessionEvent.UsageRecorded.durable.version)
// The INSERT also binds the scope and the versioned event type.
const size = DatabaseBatch.MaxBoundParameters - 2

// Keep the cursor separate from the observations. Erasing or expiring history must not enable a second import.
export const key = (scope: string) => `usage:backfill:1:${scope}`

export function make(db: Database.Interface["db"], scope: string, location: Location.Ref) {
  const marker = key(scope)
  const directory = storedAbsolutePath(location.directory)
  const read = () => db.select({ value: KVTable.value }).from(KVTable).where(eq(KVTable.key, marker)).get()
  const chunk = Effect.fnUntraced(function* () {
    const cursor = decode((yield* read())?.value)
    if (cursor.source === "done") return false
    const chat = cursor.source === "messages"
    const table = chat ? SessionMessageTable : EventTable
    const time = chat ? sql`m.time_created` : sql`m.created`
    const session = chat ? sql`m.session_id` : sql`m.aggregate_id`
    // Drive both scans from this Location's sessions, then seek within the session's sequence index.
    const rows = yield* db.all<{ id: number; owner: number; seq: number }>(sql`
      SELECT m.rowid AS id, s.rowid AS owner, m.seq
      FROM ${SessionTable} s CROSS JOIN ${table} m
      WHERE s.workspace_id IS ${location.workspaceID ?? null} AND s.directory = ${directory}
        AND s.rowid >= ${cursor.after} AND ${session} = s.id
        AND m.seq > CASE WHEN s.rowid = ${cursor.after} THEN ${cursor.sequence} ELSE -1 END
        AND ${chat ? sql`m.type IN ('assistant', 'compaction')` : sql`m.type = ${usage}`}
        AND ${time} >= ${cursor.from} AND ${time} < ${cursor.until}
        AND (s.fork_session_id IS NULL OR ${time} >= s.time_created)
        AND NOT EXISTS (SELECT 1 FROM session_message move WHERE move.session_id = s.id
          AND move.type = 'location-switched' AND move.time_created >= ${time})
      ORDER BY s.rowid, m.seq LIMIT ${size}
    `)
    const last = rows.at(-1)
    if (last !== undefined) {
      // Compaction messages project the sum of usage events. Read that sum only on servers without the events.
      const filter = chat
        ? sql`(m.type = 'assistant' OR (json_type(m.data, '$.tokens') = 'object'
            AND NOT EXISTS (SELECT 1 FROM event e WHERE e.aggregate_id = s.id AND e.type = ${usage}
              AND json_extract(e.data, '$.source') = 'compaction')))
            AND NOT EXISTS (SELECT 1 FROM usage_attempt a WHERE a.session_id = s.id AND a.message_id = m.id
              AND a.operation = 'chat')`
        : sql`json_extract(m.data, '$.source') IN ('title','compaction','generate')`
      // Only select metering columns. A copied fork prefix, content, native metadata and error bodies stay out.
      yield* db.run(sql`
        INSERT INTO ${UsageAttemptTable}
          (id, scope, project_id, session_id, message_id, user_message_id, agent, step_id, operation,
           provider_id, model_id, time_started, time_first_token, time_ended, outcome, spend)
        SELECT 'legacy:' || m.id, ${scope}, s.project_id, s.id,
          ${chat ? sql`m.id` : sql`NULL`},
          ${
            chat
              ? sql`(SELECT p.id FROM session_message p WHERE m.type = 'assistant' AND p.session_id = s.id AND p.type = 'user' AND p.seq < m.seq
             AND NOT EXISTS (SELECT 1 FROM session_message move WHERE move.session_id = s.id AND move.type = 'location-switched' AND move.seq > p.seq)
             AND (s.fork_session_id IS NULL OR p.time_created >= s.time_created) ORDER BY p.seq DESC LIMIT 1)`
              : sql`NULL`
          },
          json_extract(m.data, '$.agent'), 'legacy:' || m.id,
          ${chat ? sql`CASE m.type WHEN 'assistant' THEN 'chat' ELSE 'compaction' END` : sql`json_extract(m.data, '$.source')`},
          json_extract(m.data, '$.model.providerID'), json_extract(m.data, '$.model.id'), ${time},
          json_extract(m.data, '$.time.firstToken'),
          ${chat ? sql`coalesce(json_extract(m.data, '$.time.streamed'), json_extract(m.data, '$.time.completed'))` : time},
          CASE WHEN json_extract(m.data, '$.error.type') = 'aborted' THEN 'cancelled'
               WHEN json_type(m.data, '$.error') = 'object' THEN 'failed'
               WHEN json_type(m.data, '$.tokens') = 'object' THEN 'completed' ELSE 'interrupted' END,
          CASE WHEN json_type(m.data, '$.tokens') = 'object' THEN json_object(
            'fresh', json_extract(m.data, '$.tokens.input'),
            'read', json_extract(m.data, '$.tokens.cache.read'),
            'write', json_extract(m.data, '$.tokens.cache.write'),
            'reasoning', json_extract(m.data, '$.tokens.reasoning'),
            'input', json_extract(m.data, '$.tokens.input') + json_extract(m.data, '$.tokens.cache.read')
                     + json_extract(m.data, '$.tokens.cache.write'),
            'output', json_extract(m.data, '$.tokens.output') + json_extract(m.data, '$.tokens.reasoning'),
            'total', json_extract(m.data, '$.tokens.input') + json_extract(m.data, '$.tokens.cache.read')
                     + json_extract(m.data, '$.tokens.cache.write') + json_extract(m.data, '$.tokens.output')
                     + json_extract(m.data, '$.tokens.reasoning'),
            'usd', nullif(json_extract(m.data, '$.cost'), 0)
          ) END
        FROM ${table} m JOIN ${SessionTable} s ON s.id = ${session}
        WHERE m.rowid IN ${rows.map((row) => row.id)} AND ${filter}
        ON CONFLICT(id) DO NOTHING
      `)
    }
    const source = rows.length === size ? cursor.source : chat ? "events" : "done"
    yield* db
      .update(KVTable)
      .set({
        value: {
          ...cursor,
          after: source === cursor.source ? (last?.owner ?? 0) : 0,
          sequence: source === cursor.source ? (last?.seq ?? -1) : -1,
          source,
        },
      })
      .where(eq(KVTable.key, marker))
      .run()
    return source !== "done"
  })

  return Effect.fn("UsageBackfill.run")(function* (from: number, until: number) {
    const previous = yield* read()
    if (previous && decode(previous.value).source === "done") return false
    if (!previous)
      yield* db
        .insert(KVTable)
        .values({
          key: marker,
          value: { source: "messages", from, until, after: 0, sequence: -1 },
        })
        .onConflictDoNothing()
        .run()
    while (yield* db.transaction(() => chunk(), { behavior: "immediate" })) yield* Effect.yieldNow
    return true
  }, Effect.orDie)
}
