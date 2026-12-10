import { execFile, spawn, type ChildProcess } from "node:child_process"
import { createServer, type Socket } from "node:net"
import { mkdtemp, realpath, rm, stat } from "node:fs/promises"
import { homedir, tmpdir } from "node:os"
import path from "node:path"
import { promisify } from "node:util"
import { Option, Schema } from "effect"
import type { Plugin } from "@opencode/plugin/gui/main"
import { app, shell } from "electron"
import { installTools } from "./install-tools"
import { Device, Inventory, RuntimeDownload, Simulator } from "./contract"
import { SimulatorAction } from "./action"
import { INPUT_HELPER } from "./input-helper"
import { downloadRuntime } from "./runtime-download"

const exec = promisify(execFile)

const developerDirectory = () =>
  exec("/usr/bin/xcode-select", ["-p"], { timeout: 5000 }).then(
    (result) => result.stdout.trim(),
    () => "",
  )

const InventoryRow = Schema.fromJsonString(
  Schema.Struct({
    udid: Device.fields.id,
    name: Schema.String,
    os_version: Schema.String,
    state: Schema.String,
  }),
)

const AgentRequest = Schema.fromJsonString(
  Schema.Struct({
    session: Schema.String,
    action: SimulatorAction,
  }),
)

const decodeRow = Schema.decodeUnknownOption(InventoryRow)

const decodeRequest = Schema.decodeUnknownOption(AgentRequest)

const JPEG_START = Buffer.from([0xff, 0xd8])

const JPEG_END = Buffer.from([0xff, 0xd9])

const MAX_FRAME = 4 * 1024 * 1024

type BoundDevice = {
  window: number
  session: string
  directory: string
  device: string
  binding: string
  stream?: { process: ChildProcess; latest?: Buffer; awaiting?: number }
  sequence: number
  companion?: { process: ChildProcess; socket: string; ready: Promise<void> }
  granted: boolean
  input?: AbortController
}

const setup: Plugin.MainSetup = (ctx) => {
  if (process.platform !== "darwin") return
  const override = process.env.OPENCODE_PREVIEW_SIMULATOR_TOOLS

  if (!override && (!import.meta.env.OPENCODE_CODEBERTH_PREVIEW || process.arch !== "arm64")) return
  const tools = override || path.join(app.getPath("userData"), "simulator", "idb-1.8.0")
  let installingTools: Promise<void> | undefined

  const helper = path.join(tools, "idb_companion")
  const python = path.join(tools, "venv/bin/python")
  const video = path.join(tools, "sim-video")

  const deviceSet =
    process.env.OPENCODE_PREVIEW_SIMULATOR_DEVICE_SET ?? path.join(homedir(), "Library/Developer/CoreSimulator/Devices")

  const devicesArg = ["--device-set-path", deviceSet]
  const bindings = new Map<string, BoundDevice>()
  const sockets = new Set<Socket>()
  const scratch = mkdtemp(path.join(tmpdir(), "ocs-"))
  let download: { controller: AbortController; done: Promise<void> } | undefined
  let downloadState: typeof RuntimeDownload.Type = { status: "idle" }

  const setDownloadState = (state: typeof RuntimeDownload.Type) => {
    downloadState = state
    provider.changed()
  }

  const list = async (): Promise<typeof Inventory.Type> => {
    const xcode = await developerDirectory()

    const simctl = await stat(path.join(xcode, "usr/bin/simctl")).then(
      () => true,
      () => false,
    )

    if (!simctl) return { status: "missingXcode" }

    const toolsReady = await Promise.all([helper, video, python].map((file) => stat(file))).then(
      (files) => files.every((file) => file.isFile()),
      () => false,
    )

    if (!toolsReady) return { status: "missingTools" }

    return exec(helper, [...devicesArg, "--list", "1", "--only", "simulator", "--log-level", "info"], {
      timeout: 10000,
    }).then(
      (result) => ({
        status: "ready",
        devices: result.stdout.split("\n").flatMap((line) => {
          const row = decodeRow(line)

          if (Option.isNone(row)) return []

          return [
            {
              id: row.value.udid,
              name: row.value.name,
              runtime: row.value.os_version,
              booted: row.value.state === "Booted",
            },
          ]
        }),
      }),
      () => ({ status: "unavailable" }),
    )
  }

  const owned = (binding: string, window: number) => {
    const item = bindings.get(binding)

    if (!item || item.window !== window) throw new Error("Simulator binding is unavailable")

    return item
  }

  const release = (item: BoundDevice) => {
    bindings.delete(item.binding)
    item.input?.abort()
    item.stream?.process.kill()
    item.companion?.process.kill()
  }

  const sendFrame = (item: BoundDevice) => {
    const stream = item.stream

    // Keep at most one frame in transit and replace any waiting frame with the newest capture.
    if (!stream?.latest || stream.awaiting !== undefined) return

    const jpeg = stream.latest.toString("base64")
    stream.latest = undefined
    stream.awaiting = ++item.sequence
    provider.emit("frame", { binding: item.binding, sequence: stream.awaiting, jpeg }, item.window)
  }

  const getCompanion = async (item: BoundDevice) => {
    if (item.companion) return item.companion
    const base = await scratch

    if (bindings.get(item.binding) !== item) throw new Error("Simulator binding closed")

    if (item.companion) return item.companion

    const socket = path.join(base, item.binding.slice(0, 12))

    const child = spawn(
      helper,
      [...devicesArg, "--udid", item.device, "--grpc-domain-sock", socket, "--log-level", "info"],
      {
        stdio: ["ignore", "pipe", "ignore"],
      },
    )

    const ready = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        child.kill()
        reject(new Error("Simulator input timed out"))
      }, 10000)

      child.stdout.once("data", () => {
        clearTimeout(timer)
        resolve()
      })
      child.once("close", () => {
        clearTimeout(timer)

        if (item.companion?.process === child) item.companion = undefined
        reject(new Error("Simulator input stopped"))
        void rm(socket, { force: true })
      })
      child.once("error", reject)
    })

    item.companion = { process: child, socket, ready }

    return item.companion
  }

  const act = async (item: BoundDevice, action: SimulatorAction, agent: boolean, signal?: AbortSignal) => {
    if (item.input || item.granted !== agent) throw new Error("Simulator control is unavailable")
    const cancel = new AbortController()
    item.input = cancel

    try {
      const input = await getCompanion(item)
      await input.ready
      const combined = signal ? AbortSignal.any([signal, cancel.signal]) : cancel.signal
      combined.throwIfAborted()

      const safe =
        action.type === "install" ? { ...action, path: await appInWorkspace(item.directory, action.path) } : action

      combined.throwIfAborted()

      const result = await exec(python, ["-c", INPUT_HELPER, input.socket, JSON.stringify(safe)], {
        encoding: "buffer",
        timeout: 20000,
        maxBuffer: 8 * 1024 * 1024,
        signal: combined,
      })

      if (agent && action.type === "launch") provider.emit("launched", { binding: item.binding }, item.window)

      return action.type === "screenshot" ? result.stdout.toString("base64") : undefined
    } finally {
      if (item.input === cancel) item.input = undefined
    }
  }

  const provider = ctx.provide(Simulator, {
    state: () => downloadState,
    list,
    openXcodeStore: () => shell.openExternal("https://apps.apple.com/app/xcode/id497799835"),
    async installTools() {
      if (override || (await list()).status !== "missingTools") return
      installingTools ??= developerDirectory()
        .then((developer) => installTools(tools, developer, ctx.signal))
        .finally(() => {
          installingTools = undefined
        })
      await installingTools
    },
    downloadRuntime(input) {
      if (download || ctx.signal.aborted) return false

      const controller = new AbortController()
      const signal = AbortSignal.any([controller.signal, ctx.signal])

      setDownloadState({ status: "downloading" })

      const done = (async () => {
        const developer = await developerDirectory()

        if (!path.isAbsolute(developer)) throw new Error("Full Xcode installation not selected")

        return downloadRuntime({
          developer,
          deviceSet,
          scratch: await scratch,
          version: input.version,
          signal,
          installing: () => setDownloadState({ status: "installing" }),
        })
      })()
        .then(
          (runtime) => setDownloadState({ status: "installed", runtime }),
          (cause) => {
            if (signal.aborted) return setDownloadState({ status: "cancelled" })

            ctx.log.write("warn", "iOS simulator runtime setup failed", { cause: String(cause) })
            setDownloadState({ status: downloadState.status === "installing" ? "installFailed" : "downloadFailed" })
          },
        )
        .finally(() => {
          download = undefined
        })

      download = { controller, done }

      return true
    },
    cancelRuntimeDownload() {
      if (downloadState.status !== "downloading" || !download) return

      setDownloadState({ status: "cancelling" })
      download.controller.abort()
    },
    async boot(input) {
      const inventory = await list()

      if (inventory.status !== "ready") throw new Error("No simulator inventory")
      const device = inventory.devices.find((item) => item.id === input.device)

      if (!device) throw new Error("Unknown simulator")

      if (!device.booted)
        await exec(helper, [...devicesArg, "--boot", device.id, "--log-level", "info"], { timeout: 90000 })
    },
    async bind(input, caller) {
      if (bindings.has(input.binding)) throw new Error("Simulator binding already exists")
      const inventory = await list()

      if (
        inventory.status !== "ready" ||
        !inventory.devices.some((device) => device.id === input.device && device.booted)
      )
        throw new Error("Simulator device is unavailable")

      if (!ctx.windows.get(caller.window)) throw new Error("Simulator window closed")

      const previous = [...bindings.values()].find(
        (item) => item.session === input.session && item.window === caller.window,
      )

      if (
        [...bindings.values()].some(
          (item) => item !== previous && (item.session === input.session || item.device === input.device),
        )
      )
        throw new Error("Simulator device or session is already bound")

      if (previous) release(previous)
      bindings.set(input.binding, { ...input, window: caller.window, granted: false, sequence: 0 })
    },
    show(input, caller) {
      const item = owned(input.binding, caller.window)

      if (!input.visible) {
        const active = item.stream
        item.stream = undefined
        active?.process.kill()

        return
      }

      if (item.stream) return

      const stream = spawn(
        video,
        [
          "stream",
          "--set",
          deviceSet,
          "--udid",
          item.device,
          "--scale",
          "0.4",
          "--fps",
          "30",
          "--encoding",
          "mjpeg",
          "-",
        ],
        { stdio: ["pipe", "pipe", "ignore"] },
      )

      const state: NonNullable<BoundDevice["stream"]> = { process: stream }
      item.stream = state
      let buffer = Buffer.alloc(0)
      const startup = setTimeout(() => stream.kill(), 10000)

      stream.stdout.on("data", (chunk: Buffer) => {
        if (item.stream !== state) return
        buffer = Buffer.concat([buffer, chunk])

        while (buffer.length > 1) {
          const start = buffer.indexOf(JPEG_START)

          if (start < 0) {
            buffer = buffer.subarray(-1)
            break
          }

          const end = buffer.indexOf(JPEG_END, start + JPEG_START.length)

          if (end < 0) {
            buffer = buffer.length <= MAX_FRAME ? buffer.subarray(start) : Buffer.alloc(0)
            break
          }

          clearTimeout(startup)
          state.latest = buffer.subarray(start, end + JPEG_END.length)
          buffer = buffer.subarray(end + JPEG_END.length)
        }

        sendFrame(item)
      })

      stream.on("error", () => stream.kill())
      stream.on("close", () => {
        clearTimeout(startup)

        if (item.stream !== state) return
        item.stream = undefined
        provider.emit("stopped", { binding: item.binding }, item.window)
      })
    },
    frameConsumed(input, caller) {
      const item = bindings.get(input.binding)

      if (!item || item.window !== caller.window || item.stream?.awaiting !== input.sequence) return

      item.stream.awaiting = undefined
      sendFrame(item)
    },
    grant(input, caller) {
      const item = owned(input.binding, caller.window)

      if (input.allowed && !broker.listening) return false
      item.input?.abort()
      item.granted = input.allowed

      return item.granted
    },
    async gesture(input, caller) {
      await act(owned(input.binding, caller.window), input.gesture, false)
    },
    close(input, caller) {
      const item = bindings.get(input.binding)

      if (item?.window === caller.window) release(item)
    },
  })

  // Only an explicitly configured private socket can receive requests from the local server plugin.
  const agentSocket = process.env.OPENCODE_PREVIEW_SIMULATOR_SOCKET

  const broker = createServer({ allowHalfOpen: true }, (socket) => {
    sockets.add(socket)
    socket.setTimeout(30000, () => socket.destroy())
    socket.once("close", () => sockets.delete(socket))
    socket.on("error", () => socket.destroy())
    socket.setEncoding("utf8")
    let body = ""

    socket.on("data", (chunk: string) => {
      body += chunk

      if (body.length > 4096) socket.destroy()
    })
    socket.once("end", () => {
      const request = decodeRequest(body)

      const item = Option.isSome(request)
        ? [...bindings.values()].find((binding) => binding.granted && binding.session === request.value.session)
        : undefined

      if (!item || Option.isNone(request)) {
        socket.end(JSON.stringify({ ok: false }))

        return
      }

      const cancel = new AbortController()
      socket.once("close", () => cancel.abort())
      void act(item, request.value.action, true, cancel.signal).then(
        (image) => socket.end(JSON.stringify({ ok: true, image })),
        () => socket.end(JSON.stringify({ ok: false })),
      )
    })
  })

  broker.on("error", (cause) =>
    ctx.log.write("warn", "Simulator agent connection unavailable", { cause: String(cause) }),
  )

  if (agentSocket && path.isAbsolute(agentSocket)) {
    void stat(path.dirname(agentSocket)).then(
      (folder) => {
        if (
          !ctx.signal.aborted &&
          folder.isDirectory() &&
          folder.uid === process.getuid?.() &&
          (folder.mode & 0o077) === 0
        )
          broker.listen(agentSocket)
      },
      () => undefined,
    )
  }

  ctx.windows.on("close", (window) => {
    for (const item of bindings.values()) if (item.window === window.id) release(item)
  })

  ctx.onCleanup(async () => {
    download?.controller.abort()
    await download?.done

    for (const item of bindings.values()) release(item)
    sockets.forEach((socket) => socket.destroy())
    broker.close()
    await rm(await scratch, { recursive: true, force: true })
  })
}

async function appInWorkspace(directory: string, input: string) {
  const root = await realpath(directory)
  const app = await realpath(path.resolve(root, input))
  const relative = path.relative(root, app)

  if (
    !relative ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.extname(app) !== ".app" ||
    !(await stat(app)).isDirectory()
  )
    throw new Error("Install requires a .app directory inside the session workspace")

  return app
}

export default setup
