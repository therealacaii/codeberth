export * as ClaudeAccounts from "./accounts.js"

import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk"
import { Effect, Option, Schema } from "effect"
import { ClaudeAgentError } from "../language-model/claude-agent-error.js"
import type { ClaudeSessions } from "./sessions.js"
import { UsageTransport } from "../../../../usage/transport.js"

export interface Storage {
  readonly get: (key: string) => Effect.Effect<unknown>
  readonly set: (key: string, value: string) => Effect.Effect<void>
}

export interface Interface {
  readonly run: (request: ClaudeSessions.Request, configDirs: readonly string[]) => Effect.Effect<void, Error>
}

export const LAST = "last-account"
export const key = (sessionID: string) => `accounts/${sessionID}`

export function make(input: { readonly sessions: ClaudeSessions.Interface; readonly storage: Storage }) {
  const read = Effect.fn("ClaudeAccounts.read")(function* (key: string) {
    return Option.getOrUndefined(Schema.decodeUnknownOption(Schema.String)(yield* input.storage.get(key)))
  })

  const rotate = Effect.fn("ClaudeAccounts.rotate")(function* (
    request: ClaudeSessions.Request,
    configDirs: readonly string[],
    usage?: UsageTransport.AccountObserver,
  ) {
    const connection = request.connection
    const own = request.sessionID ? yield* read(key(request.sessionID)) : undefined
    const last = yield* read(LAST)
    // Side calls and new forks start on their parent chat's account, which has its transcript and prompt cache.
    const parent = !own && request.sourceID ? yield* read(key(request.sourceID)) : undefined
    const from = own ?? parent ?? last
    const start = from ? Math.max(0, configDirs.indexOf(from)) : 0
    const dirs = [...configDirs.slice(start), ...configDirs.slice(0, start)]
    for (let i = 0; i < dirs.length; i++) {
      const dir = dirs[i]
      const attempt = watch(request.emit)
      if (usage) yield* usage.select(dir)
      yield* input.sessions.run({
        ...request,
        connection: { ...connection, CLAUDE_CONFIG_DIR: dir },
        emit: attempt.emit,
      })
      const error = attempt.error()
      if (usage && error?.limited) yield* usage.rejected(attempt.limit(), attempt.status())
      if (!error) {
        // A side call never moves its chat, because the side call's model may have hit a limit of its own.
        if (request.sessionID && dir !== own) yield* input.storage.set(key(request.sessionID), dir)
        if (dir !== last) yield* input.storage.set(LAST, dir)
        attempt.flush()
        return
      }
      // Only a limit is worth another account. A retry after Claude has shown output would repeat that output.
      if (!error.limited || attempt.shown() || i === dirs.length - 1) {
        attempt.flush()
        return
      }
      yield* Effect.logInfo("Claude account refused the request, retrying on the next one")
    }
  })

  return {
    run(request, configDirs) {
      // Capture the request's observer before crossing into the plugin's Effect runtime.
      if (configDirs.length < 2 || request.connection?.ANTHROPIC_API_KEY || request.connection?.ANTHROPIC_AUTH_TOKEN)
        return input.sessions.run(request)
      return rotate(request, configDirs, UsageTransport.accounts.getStore()?.())
    },
  } satisfies Interface
}

function watch(emit: (message: SDKMessage) => void) {
  const failure = ClaudeAgentError.make()
  let held: SDKMessage[] | undefined = []
  let error: ClaudeAgentError.Failure | undefined
  let limit: unknown
  let status: number | undefined

  const flush = () => {
    if (!held) return
    const messages = held
    held = undefined
    for (const message of messages) emit(message)
  }

  return {
    emit(message: SDKMessage) {
      if (message.type === "rate_limit_event" && message.rate_limit_info.status === "rejected")
        limit = message.rate_limit_info
      if (message.type === "result" && message.subtype === "success") status = message.api_error_status ?? undefined
      const failed = failure(message)
      if (failed) error = failed
      if (!held) {
        emit(message)
        return
      }
      const visible = message.type === "stream_event" || (message.type === "assistant" && !message.error)
      if (!visible) {
        held.push(message)
        return
      }
      flush()
      emit(message)
    },
    flush,
    shown: () => held === undefined,
    error: () => error,
    limit: () => limit,
    status: () => status,
  }
}
