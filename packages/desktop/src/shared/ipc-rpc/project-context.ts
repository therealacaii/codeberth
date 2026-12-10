import { Schema } from "effect"
import { Rpc } from "effect/rpc"

const ContextDocument = Schema.Struct({
  kind: Schema.Literals(["memory", "instructions"]),
  source: Schema.String,
  path: Schema.String,
  text: Schema.String,
  updated: Schema.optional(Schema.Number),
})

export type ContextDocument = typeof ContextDocument.Type

const ProjectContext = Schema.Struct({
  directory: Schema.String,
  documents: Schema.Array(ContextDocument),
})

export type ProjectContext = typeof ProjectContext.Type

export const FilesPickProjectContext = Rpc.make("FilesPickProjectContext", {
  payload: { title: Schema.String, defaultPath: Schema.String },
  success: Schema.NullOr(ProjectContext),
})
