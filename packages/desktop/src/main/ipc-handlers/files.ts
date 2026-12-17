import { Effect, Predicate } from "effect"
import { homedir } from "node:os"
import path from "node:path"
import { FileRpcs } from "../../shared/ipc-rpc"
import { DesktopFiles, openExternalURL } from "../files"
import { discoverChats, loadChat } from "../files/chat-import"
import { discoverProjectContext } from "../files/project-context"
import { IpcPortHandoff } from "../ipc-transport"
import { sender } from "./context"
import { localServerPorts } from "../files/local-server-ports"
import { exportBytes, fileMenu } from "../files/context-menu"

export const fileHandlers = FileRpcs.toLayer(
  Effect.gen(function* () {
    const files = yield* DesktopFiles.Service
    const handoff = yield* IpcPortHandoff

    return FileRpcs.of({
      FilesPickProjectContext: (options) =>
        files.openDirectoryPicker(options).pipe(
          Effect.flatMap((directory) =>
            Predicate.isString(directory)
              ? Effect.promise(() =>
                  discoverProjectContext(directory, {
                    claude: process.env.CLAUDE_CONFIG_DIR || path.join(homedir(), ".claude"),
                    codex: process.env.CODEX_HOME || path.join(homedir(), ".codex"),
                  }),
                )
              : Effect.succeed(null),
          ),
        ),
      FilesDiscoverChats: () => Effect.promise(() => discoverChats(homedir())),
      FilesLoadChat: (ref) => Effect.promise(() => loadChat(homedir(), ref).catch(() => null)),
      FilesOpenDirectoryPicker: ({ options }) => files.openDirectoryPicker(options),
      FilesOpenFilePicker: ({ options }, context) =>
        files
          .openFilePicker(
            sender(handoff, context).id,
            options ? { ...options, extensions: options.extensions && [...options.extensions] } : undefined,
          )
          .pipe(Effect.orDie),
      FilesReadPickedFile: ({ token, path }, context) =>
        files.readPickedFile(sender(handoff, context).id, token, path).pipe(
          Effect.map((buffer) => new Uint8Array(buffer)),
          Effect.orDie,
        ),
      FilesReleasePickedFiles: ({ token }, context) =>
        Effect.sync(() => files.releasePickedFiles(sender(handoff, context).id, token)),
      FilesSaveFile: ({ options, content }) => files.saveFile(options, content).pipe(Effect.orDie),
      FilesOpenExternal: ({ url }) => openExternalURL(url).pipe(Effect.asVoid),
      FilesOpenBrowser: ({ url }) => (/^https?:/i.test(url) ? openExternalURL(url) : Effect.succeed(false)),
      FilesOpenPath: ({ path, application }) =>
        files.openPath(path, application).pipe(
          Effect.map((result) => result ?? null),
          Effect.orDie,
        ),
      FilesRevealPath: ({ path }) => files.revealPath(path),
      FilesOpenDirectory: ({ path }) => files.openDirectory(path),
      LocalServerPorts: ({ pid }) => Effect.promise(() => localServerPorts(pid).catch(() => [])),
      FilesMenu: (target, context) =>
        Effect.gen(function* () {
          const contents = sender(handoff, context)

          const actions =
            target.kind === "file" || target.kind === "link" ? yield* files.fileActions(target.path) : null

          const result = yield* Effect.promise(() => fileMenu(contents, target, actions))

          if (Predicate.isObject(result)) {
            if (target.kind === "link" && !result.application)
              return (yield* openExternalURL(target.path)) ? ("closed" as const) : ("failed" as const)

            return yield* files
              .openPath(target.path, result.application)
              .pipe(Effect.match({ onSuccess: () => "closed" as const, onFailure: () => "failed" as const }))
          }

          if (result === "save" && target.kind === "file") {
            return yield* files
              .saveFileCopy(target.path)
              .pipe(Effect.match({ onSuccess: () => "closed" as const, onFailure: () => "failed" as const }))
          }

          return result
        }),
      FilesExport: (input, context) =>
        Effect.promise(() => exportBytes(sender(handoff, context), input).catch(() => false)),
      FilesActions: ({ path }) => files.fileActions(path),
      FilesSaveCopy: ({ path }) => files.saveFileCopy(path).pipe(Effect.orDie),
      FilesStartDrag: ({ path }, context) => files.startDrag(sender(handoff, context), path),
      FilesReadClipboardImage: () => files.readClipboardImage(),
      FilesWriteClipboardText: ({ text }) => files.writeClipboardText(text),
    })
  }),
)
