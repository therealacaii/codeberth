import { sql } from "drizzle-orm"
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import type { UsageLedger } from "./ledger.js"
import { SessionTable } from "../session/sql.js"

type Attempt = UsageLedger.Attempt

// An old assistant message can establish spend, but not the key used or the number of HTTP attempts.
export const UsageAttemptTable = sqliteTable(
  "usage_attempt",
  {
    id: text().primaryKey(),
    scope: text().notNull(),
    budget_scope: text(),
    budget_owner: text(),
    project_id: text().$type<Attempt["projectID"]>().notNull(),
    session_id: text()
      .$type<NonNullable<Attempt["sessionID"]>>()
      .references(() => SessionTable.id, { onDelete: "cascade" }),
    message_id: text().$type<NonNullable<Attempt["assistantMessageID"]>>(),
    user_message_id: text().$type<NonNullable<Attempt["userMessageID"]>>(),
    agent: text().$type<NonNullable<Attempt["agent"]>>(),
    step_id: text().notNull(),
    ordinal: integer(),
    operation: text().$type<Attempt["operation"]>().notNull(),
    connection_id: text(),
    route_reason: text().$type<NonNullable<Attempt["reason"]>>(),
    generate_reason: text().$type<NonNullable<Attempt["generateReason"]>>(),
    generation_id: text(),
    generation_retry: text().$type<NonNullable<Attempt["generationRetry"]>>(),
    tool_choice_fallback: integer({ mode: "boolean" }),
    summary_id: text(),
    summary_trigger: text().$type<UsageLedger.Summary["trigger"]>(),
    summary_created: integer(),
    summary_ready: integer(),
    summary_wait: integer(),
    summary_outcome: text().$type<UsageLedger.SummaryOutcome>(),
    provider_id: text().$type<NonNullable<Attempt["providerID"]>>(),
    model_id: text().$type<Attempt["modelID"]>(),
    video_id: text(),
    time_started: integer().notNull(),
    time_first_token: integer(),
    time_ended: integer(),
    status: integer(),
    outcome: text().$type<Attempt["outcome"]>().notNull(),
    spend: text({ mode: "json" }).$type<NonNullable<Attempt["spend"]>>(),
  },
  (table) => [
    index("usage_scope_time_idx").on(table.scope, table.time_started),
    index("usage_budget_time_idx").on(table.budget_scope, table.time_started),
    index("usage_connection_time_idx").on(table.scope, table.connection_id, table.time_started),
    index("usage_session_message_idx").on(table.session_id, table.message_id),
    index("usage_summary_idx")
      .on(table.summary_id)
      .where(sql`${table.summary_id} IS NOT NULL`),
    uniqueIndex("usage_video_charge_idx")
      .on(table.scope, table.video_id)
      .where(sql`${table.video_id} IS NOT NULL AND ${table.spend} IS NOT NULL AND ${table.operation} = 'video-result'`),
  ],
)
