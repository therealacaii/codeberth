import { Schema } from "effect"
import { Plugin, Store } from "@opencode/plugin/gui"
import { builtinCatalog } from "@opencode/plugin/gui/builtin"
import en from "./i18n/en"

const ChatModel = Schema.Struct({
  providerID: Schema.String,
  id: Schema.String,
  variant: Schema.optional(Schema.String),
})

const Turn = Schema.Struct({
  question: Schema.String,
  quote: Schema.optional(Schema.String),
  answer: Schema.optional(Schema.String),
  agent: Schema.optional(Schema.String),
  model: Schema.optional(ChatModel),
  created: Schema.optional(Schema.Number),
  duration: Schema.optional(Schema.Number),
})

const Chats = Schema.Struct({
  sidebarCollapsed: Schema.optional(Schema.Boolean),
  chats: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      ...Turn.fields,
      followUps: Schema.optional(Schema.Array(Turn)),
    }),
  ),
})

export default Plugin.define({
  stores: {
    // Each open /btw tab's conversation, kept until the tab closes.
    chats: Store.session(Chats, { chats: [] }),
  },
  i18n: builtinCatalog({ en, ru: () => import("./i18n/ru") }),
})
