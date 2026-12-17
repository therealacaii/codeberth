export * as SessionFolder from "./folder.js"

import { PromptInput } from "@opencode/schema/prompt-input"
import type { Session } from "@opencode/schema/session"
import { eq, gte, lt, and } from "drizzle-orm"
import { Effect, Schema } from "effect"
import type { Database } from "../database/database.js"
import { KVTable } from "../kv/sql.js"
import { folderContext, folderBudget, folderTokens } from "@opencode/util/folder-context"

type DB = Database.Interface["db"]
const valid = Schema.is(PromptInput.Folder)
export const key = (session: string) => `codeberth:folder:${encodeURIComponent(session)}:`

export const read = Effect.fn("SessionFolder.read")(function* (db: DB, session: string, id = "") {
  const row = yield* db
    .select()
    .from(KVTable)
    .where(eq(KVTable.key, key(session) + id))
    .get()
    .pipe(Effect.orDie)
  return valid(row?.value) ? row.value : undefined
})

export const stage = Effect.fn("SessionFolder.stage")(function* (
  db: DB,
  session: Session.Info,
  id: string,
  folder: PromptInput.Folder,
) {
  if (folder.projectID !== session.projectID) return
  const value = Schema.encodeSync(PromptInput.Folder)(folder)
  yield* db
    .insert(KVTable)
    .values({ key: key(session.id) + id, value })
    .onConflictDoNothing()
    .run()
    .pipe(Effect.orDie)
})

// Promote only on delivery, in the same transaction. Queuing a follow-up cannot change a running step.
export const deliver = Effect.fn("SessionFolder.deliver")(function* (db: DB, session: string, id: string) {
  yield* clear(db, session)
  yield* db
    .update(KVTable)
    .set({ key: key(session) })
    .where(eq(KVTable.key, key(session) + id))
    .run()
    .pipe(Effect.orDie)
})

export function clear(db: DB, session: string, id = "") {
  return db
    .delete(KVTable)
    .where(eq(KVTable.key, key(session) + id))
    .run()
    .pipe(Effect.orDie, Effect.asVoid)
}

export function purge(db: DB, session: string) {
  const prefix = key(session)
  return db
    .delete(KVTable)
    .where(and(gte(KVTable.key, prefix), lt(KVTable.key, `${prefix}\uffff`)))
    .run()
    .pipe(Effect.orDie, Effect.asVoid)
}

export function context(folder: PromptInput.Folder | undefined, session: Session.Info) {
  if (!folder || folder.projectID !== session.projectID) return ""
  const text = folderContext(folder)
  return folderTokens(text) <= folderBudget ? text : ""
}

export function guidance(work: PromptInput.Work | undefined) {
  if (!work) return ""
  return [
    work.plan === "off"
      ? ""
      : work.approved
        ? `Follow the user-approved plan. Ask before changing it:\n${work.approved}`
        : `Use plan_update for ${work.plan === "always" ? "every" : "multi-step"} requests. Keep the plan current.`,
    work.tasks === "off"
      ? ""
      : `Use todowrite for ${work.tasks === "always" ? "every" : "multi-step"} requests. Update statuses as you work.`,
    work.artifacts === "off"
      ? ""
      : `Use artifact_create for ${work.artifacts === "always" ? "every user-facing deliverable" : "useful user-facing deliverables"}, not source edits. For revisions create a new artifact with the same title and entry.`,
  ]
    .filter(Boolean)
    .join("\n\n")
}
