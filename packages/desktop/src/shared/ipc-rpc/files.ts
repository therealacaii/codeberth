import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { Transferable } from "effect/workers"
import { FilesDiscoverChats, FilesLoadChat } from "./chat-import"
import { FilesPickProjectContext } from "./project-context"

const OptionalString = Schema.optional(Schema.String)

const PickerOptions = Schema.Struct({
  multiple: Schema.optional(Schema.Boolean),
  title: OptionalString,
  defaultPath: OptionalString,
})

const FilePickerOptions = Schema.Struct({
  multiple: Schema.optional(Schema.Boolean),
  title: OptionalString,
  defaultPath: OptionalString,
  extensions: Schema.optional(Schema.Array(Schema.String)),
})

const SavePickerOptions = Schema.Struct({ title: OptionalString, defaultPath: OptionalString })

const PickedFiles = Schema.Struct({
  token: Schema.String,
  files: Schema.Array(Schema.Struct({ path: Schema.String, name: Schema.String, size: Schema.Number })),
})

const ClipboardImage = Schema.Struct({ buffer: Transferable.Uint8Array, width: Schema.Number, height: Schema.Number })

export const FilesOpenDirectoryPicker = Rpc.make("FilesOpenDirectoryPicker", {
  payload: { options: Schema.optional(PickerOptions) },
  success: Schema.NullOr(Schema.Union([Schema.String, Schema.Array(Schema.String)])),
})

export const FilesOpenFilePicker = Rpc.make("FilesOpenFilePicker", {
  payload: { options: Schema.optional(FilePickerOptions) },
  success: Schema.NullOr(PickedFiles),
})

export const FilesReadPickedFile = Rpc.make("FilesReadPickedFile", {
  payload: { token: Schema.String, path: Schema.String },
  success: Transferable.Uint8Array,
})

export const FilesReleasePickedFiles = Rpc.make("FilesReleasePickedFiles", {
  payload: { token: Schema.String },
})

export const FilesSaveFile = Rpc.make("FilesSaveFile", {
  payload: { options: SavePickerOptions, content: Schema.String },
  success: Schema.Boolean,
})

export const FilesOpenExternal = Rpc.make("FilesOpenExternal", {
  payload: { url: Schema.String },
})

export const FilesOpenBrowser = Rpc.make("FilesOpenBrowser", {
  payload: { url: Schema.String },
  success: Schema.Boolean,
})

export const FilesOpenPath = Rpc.make("FilesOpenPath", {
  payload: { path: Schema.String, application: Schema.optional(Schema.String) },
  success: Schema.NullOr(Schema.String),
})

export const LocalServerPorts = Rpc.make("LocalServerPorts", {
  payload: { pid: Schema.Int },
  success: Schema.Array(Schema.Struct({ host: Schema.String, port: Schema.Int })),
})

export const FilesMenu = Rpc.make("FilesMenu", {
  payload: {
    kind: Schema.Literals(["file", "link", "attachment", "image"]),
    path: Schema.String,
    selection: OptionalString,
    readable: Schema.Boolean,
  },
  success: Schema.Literals(["closed", "save", "copy", "failed"]),
})

export const FilesExport = Rpc.make("FilesExport", {
  payload: { name: Schema.String, bytes: Transferable.Uint8Array, copy: Schema.Boolean },
  success: Schema.Boolean,
})

export const FilesOpenDirectory = Rpc.make("FilesOpenDirectory", {
  payload: { path: Schema.String },
  success: Schema.Boolean,
})

export const FilesRevealPath = Rpc.make("FilesRevealPath", {
  payload: { path: Schema.String },
  success: Schema.Boolean,
})

export const FileActions = Schema.Struct({
  apps: Schema.Array(Schema.Struct({ name: Schema.String, path: Schema.String, id: Schema.String })),
  text: Schema.Boolean,
})

export const FilesActions = Rpc.make("FilesActions", {
  payload: { path: Schema.String },
  success: Schema.NullOr(FileActions),
})

export const FilesSaveCopy = Rpc.make("FilesSaveCopy", {
  payload: { path: Schema.String },
  success: Schema.Boolean,
})

// Starts a Windows system drag of a local file for a renderer that cancelled its own `dragstart`. Answers once the drag
// ends; false when none started.
export const FilesStartDrag = Rpc.make("FilesStartDrag", {
  payload: { path: Schema.String },
  success: Schema.Boolean,
})

export const FilesReadClipboardImage = Rpc.make("FilesReadClipboardImage", {
  success: Schema.NullOr(ClipboardImage),
})

export const FilesWriteClipboardText = Rpc.make("FilesWriteClipboardText", {
  payload: { text: Schema.String },
})

export const FileRpcs = RpcGroup.make(
  FilesPickProjectContext,
  FilesDiscoverChats,
  FilesLoadChat,
  FilesOpenDirectoryPicker,
  FilesOpenFilePicker,
  FilesReadPickedFile,
  FilesReleasePickedFiles,
  FilesSaveFile,
  FilesOpenExternal,
  FilesOpenBrowser,
  FilesOpenPath,
  FilesOpenDirectory,
  FilesRevealPath,
  LocalServerPorts,
  FilesMenu,
  FilesExport,
  FilesActions,
  FilesSaveCopy,
  FilesStartDrag,
  FilesReadClipboardImage,
  FilesWriteClipboardText,
)
