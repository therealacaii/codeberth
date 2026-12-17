import { Schema } from "effect"
import { Plugin, Store } from "@opencode/plugin/gui"
import { builtinCatalog } from "@opencode/plugin/gui/builtin"
import en from "./i18n/en"

const ChatModel = Schema.Struct({
  providerID: Schema.String,
  id: Schema.String,
  variant: Schema.optional(Schema.String),
})

const Files = Schema.Array(Schema.Struct({ name: Schema.String, mime: Schema.String, data: Schema.String }))

const Sources = Schema.Array(
  Schema.Struct({
    text: Schema.String,
    revealID: Schema.String,
    partID: Schema.String,
    side: Schema.optional(Schema.Boolean),
  }),
)

const Turn = Schema.Struct({
  files: Schema.optional(Files),
  question: Schema.String,
  quote: Schema.optional(Schema.String),
  sources: Schema.optional(Sources),
  answer: Schema.optional(Schema.String),
  stopped: Schema.optional(Schema.Boolean),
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
      draft: Schema.optional(Schema.String),
      draftQuote: Schema.optional(Schema.String),
      draftSources: Schema.optional(Sources),
      attachments: Schema.optional(Files),
      queue: Schema.optional(
        Schema.Array(
          Schema.Struct({
            id: Schema.String,
            question: Schema.String,
            quote: Schema.optional(Schema.String),
            sources: Schema.optional(Sources),
            edit: Schema.optional(Schema.String),
            files: Schema.optional(Files),
          }),
        ),
      ),
      sessionID: Schema.optional(Schema.String),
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
  i18n: builtinCatalog({
    en,
    ar: () => import("./i18n/ar"),
    de: () => import("./i18n/de"),
    es: () => import("./i18n/es"),
    fr: () => import("./i18n/fr"),
    hi: () => import("./i18n/hi"),
    it: () => import("./i18n/it"),
    ja: () => import("./i18n/ja"),
    ko: () => import("./i18n/ko"),
    ru: () => import("./i18n/ru"),
    tr: () => import("./i18n/tr"),
    uk: () => import("./i18n/uk"),
    zh: () => import("./i18n/zh"),
    zht: () => import("./i18n/zht"),
  }),
})
