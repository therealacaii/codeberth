export * as ChatFolder from "./chat-folder.js"

import { Schema } from "effect"
import { Rpc } from "./rpc.js"

const Request = Schema.Struct({
  requestID: Schema.String,
  directory: Schema.String,
  projectID: Schema.String,
  source: Schema.String,
  folder: Schema.optionalKey(Schema.String),
  action: Schema.Union([
    Schema.Struct({ type: Schema.Literal("create"), title: Schema.String }),
    Schema.Struct({ type: Schema.Literal("move"), sessionID: Schema.String }),
  ]),
})

export const Result = Schema.Union([
  Schema.Struct({ type: Schema.Literal("placed"), sessionID: Schema.String, folder: Schema.String }),
  Schema.Struct({
    type: Schema.Literals(["missing", "ambiguous", "failed"]),
    sessionID: Schema.optionalKey(Schema.String),
  }),
])

export const Definition = Rpc.define({
  id: "opencode.tools",
  events: { requested: { schema: Schema.toStandardSchemaV1(Request) } },
  methods: {
    claim: {
      input: Schema.toStandardSchemaV1(Schema.Struct({ requestID: Schema.String })),
      output: Schema.toStandardSchemaV1(Schema.Boolean),
    },
    complete: {
      input: Schema.toStandardSchemaV1(Schema.Struct({ requestID: Schema.String, result: Result })),
      output: Schema.toStandardSchemaV1(Schema.Boolean),
    },
  },
})
