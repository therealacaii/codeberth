export * as CodexAppServer from "./codex-app-server.js"

import { spawn } from "node:child_process"
import path from "node:path"
import { createInterface } from "node:readline"
import { FSUtil } from "@opencode/util/fs-util"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Clock, Effect, Option, Schema } from "effect"
import { Credential } from "../credential.js"
import { Integration } from "../integration.js"
import { KV } from "../kv.js"
import { QuotaRecovery } from "./recovery.js"

const openai = Integration.ID.make("openai")
const bundled = "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex"
const message = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      id: Schema.optionalKey(Schema.Int),
      method: Schema.optionalKey(Schema.String),
      params: Schema.optionalKey(Schema.Unknown),
      result: Schema.optionalKey(Schema.Unknown),
      error: Schema.optionalKey(Schema.Unknown),
    }),
  ),
)
const initialized = Schema.decodeUnknownEffect(Schema.Struct({ codexHome: Schema.String }))
const login = Schema.decodeUnknownEffect(Schema.Struct({ type: Schema.Literal("chatgptAuthTokens") }))
const completed = Schema.is(Schema.Struct({ loginId: Schema.Null, success: Schema.Literal(true), error: Schema.Null }))
const external = Schema.is(Schema.Struct({ authMode: Schema.Literal("chatgptAuthTokens") }))

// One private process per operation. Never select a binary from the project or inherit
// the user's Codex profile. Only the access token travels over the private stdin pipe.
const connect = Effect.fn("CodexAppServer.connect")(function* (
  command: readonly [string, ...string[]],
  account: string,
  access: string,
) {
  const fs = yield* FSUtil.Service
  const home = yield* fs.realPath(yield* fs.makeTempDirectoryScoped({ prefix: "codeberth-codex-" }))
  const session = yield* Effect.acquireRelease(
    Effect.try(() => {
      const args = [
        ...command.slice(1),
        "-c",
        'cli_auth_credentials_store="ephemeral"',
        "app-server",
        "--listen",
        "stdio://",
      ]
      const child = spawn(command[0], args, {
        cwd: home,
        env: { HOME: home, CODEX_HOME: home, XDG_CONFIG_HOME: home, TMPDIR: home },
        stdio: ["pipe", "pipe", "ignore"],
      })
      const closed = new Promise<void>((resolve) => child.once("close", () => resolve()))
      const lines = createInterface({ input: child.stdout, crlfDelay: Infinity })
      let stopped = false
      const stop = () => {
        if (stopped) return
        stopped = true
        lines.close()
        if (child.pid && child.exitCode === null && !child.killed) child.kill("SIGKILL")
      }
      child.on("error", stop)
      child.stdin.on("error", stop)
      lines.on("error", stop)
      return { child, lines, stop, closed, stopped: () => stopped }
    }),
    (session) =>
      Effect.promise(() => {
        session.stop()
        return session.closed
      }),
  )
  const input = session.lines[Symbol.asyncIterator]()
  let sequence = 0
  let authenticated = false
  // The protocol is sequential here. Notifications may interleave; server requests
  // (notably auth refresh) must never switch identities or trigger an automatic replay.
  const request = (method: string, params: unknown) =>
    Effect.tryPromise({
      try: async () => {
        if (session.stopped()) throw new Error()
        const id = ++sequence
        const signingIn = method === "account/login/start"
        let result: unknown
        session.child.stdin.write(JSON.stringify({ id, method, params }) + "\n")
        while (true) {
          const line = await input.next()
          if (line.done) throw new Error()
          const frame = Option.getOrUndefined(message(line.value))
          if (!frame) throw new Error()
          if (frame.method && frame.id === undefined) {
            if (frame.method === "account/login/completed") {
              if (!signingIn || !completed(frame.params)) throw new Error()
              authenticated = true
            }
            if (frame.method === "account/updated" && authenticated && !external(frame.params)) throw new Error()
          } else {
            if (frame.id !== id || frame.method || frame.error !== undefined || frame.result === undefined)
              throw new Error()
            result = frame.result
          }
          // Login acknowledgement and completion can arrive in either order.
          if (result !== undefined && (!signingIn || authenticated)) return result
        }
      },
      catch: () => new Error("Codex RPC unavailable"),
    }).pipe(
      Effect.timeout("20 seconds"),
      Effect.onError(() => Effect.sync(session.stop)),
    )

  const init = yield* request("initialize", {
    clientInfo: { name: "codeberth", version: "1.0.0" },
    capabilities: { experimentalApi: true },
  }).pipe(Effect.flatMap(initialized))
  if (init.codexHome !== home) return yield* Effect.fail("profile")
  session.child.stdin.write('{"method":"initialized"}\n')
  yield* request("account/login/start", {
    type: "chatgptAuthTokens",
    accessToken: access,
    chatgptAccountId: account,
  }).pipe(Effect.flatMap(login))
  return {
    read: () => request("account/rateLimits/read", { supportsLunaReserve: false, excludeResetCreditDetails: false }),
    consume: (params: { idempotencyKey: string; creditId: string }) =>
      request("account/rateLimitResetCredit/consume", params),
  }
})

const open = Effect.fn("CodexAppServer.open")(function* (
  expectedAccount: string,
  command: readonly [string, ...string[]],
  credentialID?: string,
) {
  if (!path.isAbsolute(command[0])) return yield* Effect.fail("unavailable")
  const integrations = yield* Integration.Service
  const credentials = yield* Credential.Service
  const kv = yield* KV.Service
  const active = Effect.gen(function* () {
    const selection = yield* kv.get(Credential.selectionKey(openai))
    if (selection !== undefined && typeof selection !== "string") return
    const connection = yield* integrations.connection.active(openai)
    if (connection?.type !== "credential") return
    if (credentialID && connection.id !== credentialID) return
    const saved = yield* credentials.get(connection.id)
    if (saved?.integrationID !== openai || saved.value.type !== "oauth") return
    const value = saved.value
    if (value.methodID !== "chatgpt-browser" && value.methodID !== "chatgpt-headless") return
    if (
      value.metadata?.accountID !== expectedAccount ||
      !value.access ||
      Credential.expiring(value, yield* Clock.currentTimeMillis)
    )
      return
    return { id: connection.id, access: value.access, selection }
  })
  const selected = yield* active
  if (!selected) return yield* Effect.fail("unavailable")
  const client = yield* connect(command, expectedAccount, selected.access)
  return {
    ...client,
    selection: selected.selection,
    stillActive: Effect.map(
      active,
      (current) =>
        current?.id === selected.id && current.access === selected.access && current.selection === selected.selection,
    ),
  }
})

/** Server composition only. Neither executable nor policy is accepted from a tool or HTTP payload. */
export const recover = Effect.fn("CodexAppServer.recover")(function* (
  expectedAccount: string,
  policy?: QuotaRecovery.Authorization,
  command: readonly [string, ...string[]] = [bundled],
) {
  if (!expectedAccount.trim() || !policy?.allowFreeResets) return "denied" as const
  return yield* Effect.scoped(QuotaRecovery.recover(open(expectedAccount, command), expectedAccount, policy))
})

export const preview = Effect.fn("CodexAppServer.preview")(function* (
  account: string,
  command: readonly [string, ...string[]] = [bundled],
) {
  const integrations = yield* Integration.Service
  const connection = yield* integrations.connection.active(openai)
  if (connection?.type !== "credential") return
  const review = yield* Effect.scoped(
    QuotaRecovery.manual(
      open(account, command, connection.id),
      account,
      { credentialID: connection.id, action: "review" },
      1,
    ),
  )
  return { available: review.available, ready: review.status === "ready" }
})

export const manual = Effect.fn("CodexAppServer.manual")(function* (
  input: UsageLimits.ResetAction,
  command: readonly [string, ...string[]] = [bundled],
) {
  const credentials = yield* Credential.Service
  const integrations = yield* Integration.Service
  const connection = yield* integrations.connection.active(openai)
  const unavailable: UsageLimits.ResetStatus = { status: "unavailable", history: [] }
  if (connection?.type !== "credential" || connection.id !== input.credentialID) return unavailable
  const saved = yield* credentials.get(connection.id)
  if (saved?.integrationID !== openai || saved.value.type !== "oauth") return unavailable
  if (saved.value.methodID !== "chatgpt-browser" && saved.value.methodID !== "chatgpt-headless") return unavailable
  const account = saved.value.metadata?.accountID
  if (typeof account !== "string" || !account.trim()) return unavailable
  return yield* Effect.scoped(QuotaRecovery.manual(open(account, command, connection.id), account, input))
})
