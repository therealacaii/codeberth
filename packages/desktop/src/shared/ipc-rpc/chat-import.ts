import { Schema } from "effect"
import { Rpc } from "effect/rpc"

export const ChatRef = Schema.Struct({
  store: Schema.Literals(["claude", "codex", "codex-archived", "kimi", "cursor", "antigravity", "antigravity-cli"]),
  file: Schema.String,
})

export type ChatRef = typeof ChatRef.Type

export function chatSource(store: ChatRef["store"]) {
  if (store === "codex-archived") return "codex"

  if (store === "antigravity-cli") return "antigravity"

  return store
}

const LocalChat = Schema.Struct({
  ...ChatRef.fields,
  id: Schema.String,
  title: Schema.String,
  directory: Schema.optional(Schema.String),
  updated: Schema.Number,
})

export type LocalChat = typeof LocalChat.Type

export const ImportedChat = Schema.Struct({
  chat: LocalChat,
  created: Schema.Number,
  messages: Schema.Array(Schema.Json),
})

export type ImportedChat = typeof ImportedChat.Type

export const FilesDiscoverChats = Rpc.make("FilesDiscoverChats", {
  success: Schema.Array(LocalChat),
})

export const FilesLoadChat = Rpc.make("FilesLoadChat", {
  payload: ChatRef,
  success: Schema.NullOr(ImportedChat),
})
