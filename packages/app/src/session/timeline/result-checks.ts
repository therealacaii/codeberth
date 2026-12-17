import type { JsonValue, SessionMessageInfo } from "@opencode/client/promise"
import { executeCallRows } from "@opencode/session-ui/timeline-next/codemode"
import { Predicate } from "effect"

const kinds = ["test", "lint", "types", "build", "check"] as const

const writes = (name: string) => ["edit", "write", "patch", "apply_patch"].includes(name)

type CheckKind = (typeof kinds)[number]

type Check = {
  kind: CheckKind
  command: string
  directory?: string
  status: "passed" | "failed" | "unknown"
}

export function resultChecks(messages: readonly SessionMessageInfo[], reverted?: string) {
  const end = reverted ? messages.findIndex((message) => message.id === reverted) : messages.length

  if (end < 0) return

  const start = messages.findLastIndex((message, index) => index < end && message.type === "user")
  const result = messages.slice(start + 1, end)
  const answer = result.findLast((message) => message.type === "assistant")

  if (!answer?.time.completed || !answer.content.some((part) => part.type === "text" && part.text.trim())) return

  const checks = new Map<string, Check>()
  const stale = new Set<CheckKind>()
  let edited = false

  const edit = () => {
    edited = true

    for (const check of checks.values()) stale.add(check.kind)
    checks.clear()
  }

  const record = (
    input: JsonValue | undefined,
    workdir: JsonValue | undefined,
    done: boolean,
    exit: JsonValue | undefined,
  ) => {
    if (!Predicate.isString(input)) return
    const command = input.trim()
    const kind = checkKind(command)

    if (!kind) return

    const directory = Predicate.isString(workdir) ? workdir : undefined
    // The final exit code of a pipeline or command chain need not belong to the check.
    const confirmed = done && Predicate.isNumber(exit) && Number.isInteger(exit) && !/[;&|<>()`$\r\n]/.test(command)
    const status = !confirmed ? "unknown" : exit === 0 ? "passed" : "failed"

    checks.set(`${directory ?? ""}\0${command}`, { kind, command, directory, status })
  }

  for (const message of result) {
    if (message.type === "shell") record(message.command, undefined, message.status === "exited", message.exit)

    if (message.type !== "assistant") continue

    for (const part of message.content) {
      if (part.type !== "tool" || part.state.status === "streaming") continue

      const state = part.state
      const metadata = state.metadata
      const complete = state.status === "completed"

      if (complete && writes(part.name)) edit()

      if (part.name === "shell" || part.name === "bash")
        record(
          state.input.command,
          state.input.workdir,
          complete && !metadata?.timeout && !metadata?.killed,
          metadata?.exit,
        )

      if (part.name !== "execute" || !metadata) continue

      const calls = [...executeCallRows(metadata)]

      for (const call of calls) {
        if (call.status === "completed" && writes(call.tool)) edit()

        if (call.tool !== "shell" && call.tool !== "bash") continue

        record(
          call.input.command,
          call.input.workdir,
          call.status === "completed" && !call.metadata?.timeout && !call.metadata?.killed,
          call.metadata?.exit,
        )
      }

      if (Array.isArray(metadata.files) && metadata.files.length && !calls.some((call) => writes(call.tool))) edit()
    }
  }

  if (!checks.size && !edited) return
  const recorded = [...checks.values()]
  const seen = new Set(recorded.map((check) => check.kind))

  const missing = kinds.filter((kind) => !seen.has(kind))

  return { recorded, missing, edited, outdated: missing.filter((kind) => stale.has(kind)) }
}

function checkKind(command: string): CheckKind | undefined {
  if (/(?:^|\s)--(?:help|version|list|dry-run)(?=\s|=|$)/.test(command)) return

  if (/^pytest\b/.test(command) && /\s(?:--collect-only|--collectonly|--co)(?=\s|$)/.test(command)) return

  if (/^tsc\b/.test(command) && /\s--(?:showConfig|listFilesOnly|init|all)(?=\s|$)/i.test(command)) return

  if (/^(?:bun\s+check|tsc|cargo\s+check)(?=\s|$)/.test(command)) return "types"

  if (/^(?:pytest|(?:bunx|npx)\s+(?:playwright\s+test|vitest\s+run)|(?:cargo|go)\s+test)(?=\s|$)/.test(command))
    return "test"

  if (/^(?:cargo\s+clippy|go\s+vet|eslint|oxlint)(?=\s|$)/.test(command)) return "lint"

  if (/^(?:cargo|go)\s+build(?=\s|$)/.test(command)) return "build"

  const script = /^(?:bun|npm|pnpm|yarn)\s+(?:run\s+)?(test|lint|typecheck|build|check)(?=[:\s]|$)/.exec(command)?.[1]

  if (script === "typecheck") return "types"

  if (script === "test" || script === "lint" || script === "build" || script === "check") return script
}
