import { createConnection } from "node:net"
import path from "node:path"
import { Plugin, Tool } from "@opencode/plugin/effect"
import { Effect, Option, Schema } from "effect"
import { SimulatorAction } from "../../../gui-plugins/src/simulator/action"

const Reply = Schema.Struct({
  ok: Schema.Boolean,
  image: Schema.optionalKey(Schema.String),
})
const decodeReply = Schema.decodeUnknownOption(Schema.fromJsonString(Reply))

export default Plugin.define({
  id: "opencode.preview.simulator",
  effect: (ctx) =>
    Effect.gen(function* () {
      const socketPath = process.env.OPENCODE_PREVIEW_SIMULATOR_SOCKET
      if (process.platform !== "darwin" || !socketPath || !path.isAbsolute(socketPath) || ctx.location.workspaceID)
        return

      yield* ctx.tool
        .transform((editor) => {
          editor.namespace({
            name: "simulator",
            description: "Use the iOS Simulator device explicitly assigned to this Codeberth Desktop session.",
          })
          editor.add({
            name: "control",
            description:
              "Tap or swipe using normalized screen coordinates, show Home, capture the screen, launch a bundle ID, or install a .app inside this workspace. The user must first give this session control in the Simulator panel.",
            input: SimulatorAction,
            options: { namespace: "simulator", permission: "simulator", codemode: true },
            execute: (action, tool) =>
              Effect.gen(function* () {
                yield* ctx.permission.assert({
                  sessionID: tool.sessionID,
                  agent: tool.agent,
                  action: "simulator",
                  resources: [action.type],
                  source: { type: "tool", messageID: tool.messageID, id: tool.id },
                })

                const reply = yield* Effect.tryPromise({
                  try: (signal) => request(socketPath, tool.sessionID, action, signal),
                  catch: () =>
                    new Tool.Error({
                      message:
                        "Simulator action failed. Check that the device is still assigned and this session has control.",
                    }),
                })
                if (!reply.ok)
                  return yield* new Tool.Error({
                    message: "Simulator action was refused or failed. Check the Simulator panel in this session.",
                  })

                return reply.image
                  ? {
                      content: [
                        { type: "file" as const, uri: `data:image/png;base64,${reply.image}`, mime: "image/png" },
                      ],
                    }
                  : { content: "Simulator action completed." }
              }),
          })
        })
        .pipe(Effect.orDie)
    }),
})

function request(socketPath: string, session: string, action: SimulatorAction, signal: AbortSignal) {
  return new Promise<typeof Reply.Type>((resolve, reject) => {
    const socket = createConnection(socketPath)
    const stop = () => socket.destroy(new Error("Simulator action cancelled"))
    signal.addEventListener("abort", stop, { once: true })
    socket.once("close", () => {
      signal.removeEventListener("abort", stop)
      reject(new Error("Simulator disconnected"))
    })
    socket.on("error", reject)
    socket.setTimeout(30000, stop)
    socket.setEncoding("utf8")
    let data = ""

    socket.once("connect", () => socket.end(JSON.stringify({ session, action })))
    socket.on("data", (chunk: string) => {
      data += chunk
      if (data.length > 12 * 1024 * 1024) stop()
    })
    socket.once("end", () => {
      const decoded = decodeReply(data)
      if (Option.isNone(decoded)) return reject(new Error("Simulator response was invalid"))
      resolve(decoded.value)
    })

    if (signal.aborted) stop()
  })
}
