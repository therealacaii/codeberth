export * as VideoRecord from "./video-record.js"

import { and, eq, sql } from "drizzle-orm"
import { Effect } from "effect"
import type { Database } from "./database/database.js"
import { KVTable } from "./kv/sql.js"

export const prefix = "video:"

// Download retries belong to the same job, even across a restart or history
// erasure. Only a flag lives on the running job; finish replaces the record.
export function settle<A>(db: Database.Interface["db"], id: string, write: (first: boolean) => Effect.Effect<A>) {
  return db
    .transaction(
      () =>
        Effect.gen(function* () {
          const row = yield* db
            .update(KVTable)
            .set({ value: sql`json_set(${KVTable.value}, '$.usageRecorded', 1)` })
            .where(
              and(
                eq(KVTable.key, prefix + id),
                sql`json_extract(${KVTable.value}, '$.status') = 'running'`,
                sql`json_extract(${KVTable.value}, '$.usageRecorded') is null`,
              ),
            )
            .returning({ key: KVTable.key })
            .get()
          return yield* write(!!row)
        }),
      { behavior: "immediate" },
    )
    .pipe(Effect.orDie)
}
