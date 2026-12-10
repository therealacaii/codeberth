export * as PersonalMemory from "./personal-memory.js"

import { Schema } from "effect"
import { Project } from "./project.js"

export const Entry = Schema.Struct({
  id: Schema.String.check(Schema.isPattern(/^[a-f0-9-]{36}$/)),
  text: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(1000)),
  projectID: Schema.NullOr(Project.ID),
})
export const Draft = Schema.Struct({
  enabled: Schema.Boolean,
  entries: Schema.Array(Entry).check(Schema.isMaxLength(200)),
})
export const Snapshot = Schema.Struct({ ...Draft.fields, revision: Schema.String })
export type Draft = typeof Draft.Type
export type Snapshot = typeof Snapshot.Type
