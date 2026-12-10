import { constants } from "node:fs"
import { open, readdir, readFile, realpath, stat } from "node:fs/promises"
import { createHash } from "node:crypto"
import { homedir } from "node:os"
import path from "node:path"
import { Option, Predicate, Schema } from "effect"
import { chatSource, type ChatRef, type ImportedChat, type LocalChat } from "../../shared/ipc-rpc/chat-import"
import { readAntigravity } from "./chat-import-antigravity"

const StringField = Schema.optional(Schema.String)

const TextPart = Schema.Struct({ type: StringField, text: StringField })

const TextContent = Schema.Union([Schema.String, Schema.Array(TextPart)])

const TranscriptRecord = Schema.Struct({
  type: StringField,
  sessionId: StringField,
  cwd: StringField,
  timestamp: StringField,
  customTitle: StringField,
  isSidechain: Schema.optional(Schema.Boolean),
  isMeta: Schema.optional(Schema.Boolean),
  role: StringField,
  content: Schema.optional(TextContent),
  message: Schema.optional(Schema.Struct({ content: Schema.optional(TextContent) })),
  payload: Schema.optional(
    Schema.Struct({
      type: StringField,
      id: StringField,
      cwd: StringField,
      timestamp: StringField,
      message: StringField,
      role: StringField,
      content: Schema.optional(TextContent),
    }),
  ),
})

const readRecord = Schema.decodeUnknownOption(Schema.fromJsonString(TranscriptRecord))

const maxSize = 64 * 1024 * 1024

const previewSize = 128 * 1024

const codexName = /^rollout-.*\.jsonl$/i

const claudeName = /^[a-f\d-]{36}\.jsonl$/i

const stores = {
  claude: { depth: 1, pattern: claudeName },
  codex: { depth: 3, pattern: codexName },
  "codex-archived": { depth: 0, pattern: codexName },
  kimi: { depth: 2, pattern: /^context\.jsonl$/ },
  cursor: { depth: 3, pattern: /^[\w-]+\.jsonl$/i },
  antigravity: { depth: 0, pattern: /^[a-f\d-]{36}\.db$/i },
  "antigravity-cli": { depth: 0, pattern: /^[a-f\d-]{36}\.db$/i },
} as const

const KimiProjects = Schema.Struct({ work_dirs: Schema.Array(Schema.Struct({ path: Schema.String })) })

const decodeKimiProjects = Schema.decodeUnknownOption(Schema.fromJsonString(KimiProjects))

type Message = { role: "user" | "assistant"; text: string; time: number }

function roots(home: string) {
  const codex = home === homedir() && process.env.CODEX_HOME ? process.env.CODEX_HOME : path.join(home, ".codex")

  const claude =
    home === homedir() && process.env.CLAUDE_CONFIG_DIR ? process.env.CLAUDE_CONFIG_DIR : path.join(home, ".claude")

  const kimi = home === homedir() && process.env.KIMI_SHARE_DIR ? process.env.KIMI_SHARE_DIR : path.join(home, ".kimi")

  return {
    claude: path.resolve(claude, "projects"),
    codex: path.resolve(codex, "sessions"),
    "codex-archived": path.resolve(codex, "archived_sessions"),
    kimi: path.resolve(kimi, "sessions"),
    cursor: path.resolve(home, ".cursor", "projects"),
    antigravity: path.resolve(home, ".gemini", "antigravity", "conversations"),
    "antigravity-cli": path.resolve(home, ".gemini", "antigravity-cli", "conversations"),
  }
}

async function* logs(dir: string, depth: number, pattern: RegExp, cursor = false): AsyncGenerator<string> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])

  for (const entry of entries) {
    const file = path.join(dir, entry.name)

    if (entry.isFile() && pattern.test(entry.name)) yield file

    if (!depth || !entry.isDirectory()) continue

    if (cursor && depth === 2 && entry.name !== "agent-transcripts") continue
    yield* logs(file, depth - 1, pattern, cursor)
  }
}

async function logPath(root: string, ref: ChatRef) {
  const base = await realpath(root).catch(() => undefined)

  if (!base) return
  const parts = ref.file.split("/")
  const store = stores[ref.store]

  if (
    parts.some((part) => !part || part === "." || part === ".." || /[\\:\0]/.test(part)) ||
    (ref.store === "cursor"
      ? parts[1] !== "agent-transcripts" || parts.length < 3 || parts.length > 4
      : parts.length !== store.depth + 1) ||
    !store.pattern.test(parts.at(-1) ?? "")
  )
    return

  const file = path.join(base, ...parts)

  if ((await realpath(file).catch(() => undefined)) === file) return file
}

async function readLog(file: string, limit?: number) {
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK).catch(
    () => undefined,
  )

  if (!handle) return

  try {
    const stat = await handle.stat()

    if (!stat.isFile() || stat.size > maxSize) return
    const data = Buffer.alloc(Math.min(limit ?? maxSize, stat.size))
    const { bytesRead } = await handle.read(data, { offset: 0, length: data.length, position: 0 })

    return { text: data.toString("utf8", 0, bytesRead), modified: Math.floor(stat.mtimeMs) }
  } finally {
    await handle.close()
  }
}

function textContent(value: typeof TextContent.Type | undefined) {
  if (Predicate.isString(value)) return value

  if (!value) return ""

  return value
    .flatMap((part) => {
      if (part.type !== "text" && part.type !== "input_text" && part.type !== "output_text") return []

      return part.text ? [part.text] : []
    })
    .join("\n\n")
}

function hash(parts: readonly (string | number)[]) {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 40)
}

function parse(ref: ChatRef, text: string, modified: number, kimiDirectory?: string) {
  const source = chatSource(ref.store)

  const records = text.split("\n").flatMap((line) => {
    const value = readRecord(line)

    return Option.isSome(value) ? [value.value] : []
  })

  const claude =
    source === "claude"
      ? (records.find((item) => item.sessionId && item.cwd && !item.isSidechain) ??
        records.find((item) => item.sessionId && !item.isSidechain))
      : undefined

  const codex = source === "codex" ? records.find((item) => item.type === "session_meta")?.payload : undefined
  const cursor = source === "cursor" ? records.find((item) => item.cwd) : undefined

  const originalID =
    source === "kimi"
      ? ref.file.split("/").at(-2)
      : (claude?.sessionId ??
        codex?.id ??
        (source === "cursor" ? path.basename(ref.file, path.extname(ref.file)) : undefined))

  if (!originalID) return

  const directory = claude?.cwd ?? codex?.cwd ?? cursor?.cwd ?? kimiDirectory

  const title = records.reduce<string | undefined>((title, record) => {
    if (record.type === "custom-title" && record.customTitle) return record.customTitle

    return title
  }, undefined)

  // Codex stores both UI events and the model-facing items. Prefer events for real user prompts;
  // the model-facing user role can also contain injected instructions and environment context.
  const codexUsers = records.some((record) => record.type === "event_msg" && record.payload?.type === "user_message")

  const messages = records.flatMap((record): Message[] => {
    const payload = record.payload
    const time = Date.parse(record.timestamp ?? "")
    const timestamp = Number.isFinite(time) ? time : modified

    if (source === "cursor") {
      if (record.role !== "user" && record.role !== "assistant") return []
      const text = textContent(record.message?.content)

      return text.trim() ? [{ role: record.role, text, time: timestamp }] : []
    }

    if (source === "kimi") {
      if (record.role !== "user" && record.role !== "assistant") return []
      const text = textContent(record.content)

      if (record.role === "user" && /^(?:<system-reminder>|<notification>|<system>CHECKPOINT)/i.test(text.trim()))
        return []

      return text.trim() ? [{ role: record.role, text, time: timestamp }] : []
    }

    if (source === "claude") {
      if (
        record.sessionId !== originalID ||
        record.isSidechain === true ||
        record.isMeta === true ||
        (record.type !== "user" && record.type !== "assistant")
      )
        return []
      const text = textContent(record.message?.content)

      return text.trim() ? [{ role: record.type, text, time: timestamp }] : []
    }

    if (codexUsers && record.type === "event_msg" && payload?.type === "user_message") {
      if (!payload.message?.trim()) return []

      return [{ role: "user", text: payload.message, time: timestamp }]
    }

    if (record.type !== "response_item" || payload?.type !== "message") return []

    if (payload.role !== "assistant" && (payload.role !== "user" || codexUsers)) return []
    const text = textContent(payload.content)

    return text.trim() ? [{ role: payload.role, text, time: timestamp }] : []
  })

  if ((source === "kimi" || source === "cursor") && !messages.length) return
  const created = Date.parse(claude?.timestamp ?? codex?.timestamp ?? cursor?.timestamp ?? "")

  return transcript(ref, originalID, messages, modified, directory, title, created)
}

function transcript(
  ref: ChatRef,
  originalID: string,
  messages: Message[],
  modified: number,
  directory?: string,
  title?: string,
  created?: number,
) {
  const firstUser = messages.find((message) => message.role === "user")

  const chat = {
    ...ref,
    id: "ses_import_" + hash([chatSource(ref.store), originalID]),
    title: (title || firstUser?.text || ref.file.split("/").at(-1) || originalID)
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 160),
    directory,
    updated: Math.max(modified, messages.at(-1)?.time ?? 0),
  }

  return {
    chat,
    messages,
    created: created !== undefined && Number.isFinite(created) ? created : (messages[0]?.time ?? modified),
  }
}

async function readSource(root: string, ref: ChatRef, preview: boolean, directory?: string) {
  const file = await logPath(root, ref)

  if (!file) return

  if (chatSource(ref.store) === "antigravity") {
    const info = await stat(file)

    if (!info.isFile()) return
    const modified = Math.floor(info.mtimeMs)
    const history = readAntigravity(file, modified, preview)

    if (!history) return

    return transcript(
      ref,
      path.basename(ref.file, path.extname(ref.file)).toLowerCase(),
      history.messages,
      modified,
      history.directory,
      undefined,
      history.created,
    )
  }

  const data = await readLog(file, preview ? previewSize : undefined)

  return data && parse(ref, data.text, data.modified, directory)
}

export async function discoverChats(home: string): Promise<LocalChat[]> {
  const locations = roots(home)

  const sources = await Promise.all(
    (["claude", "codex", "codex-archived", "kimi", "cursor", "antigravity", "antigravity-cli"] as const).map(
      async (store) => {
        const root = locations[store]
        const base = await realpath(root).catch(() => undefined)

        if (!base) return []
        const chats: LocalChat[] = []

        const projects =
          store === "kimi"
            ? await readFile(path.resolve(root, "..", "kimi.json"), "utf8")
                .then(decodeKimiProjects)
                .then(Option.getOrUndefined)
                .catch(() => undefined)
            : undefined

        for await (const file of logs(base, stores[store].depth, stores[store].pattern, store === "cursor")) {
          const ref = { store, file: path.relative(base, file).split(path.sep).join("/") }

          const directory = projects?.work_dirs.find(
            (entry) => createHash("md5").update(entry.path).digest("hex") === ref.file.split("/")[0],
          )?.path

          const found = await readSource(base, ref, true, directory).catch(() => undefined)

          if (found) chats.push(found.chat)
        }

        return chats
      },
    ),
  )

  const unique = new Map<string, LocalChat>()

  for (const chat of sources.flat().sort((a, b) => b.updated - a.updated)) {
    if (!unique.has(chat.id)) unique.set(chat.id, chat)
  }

  return [...unique.values()]
}

export async function loadChat(home: string, ref: ChatRef): Promise<ImportedChat | null> {
  const history = await readSource(roots(home)[ref.store], ref, false)

  if (!history || history.messages.length === 0) return null
  const source = chatSource(ref.store)

  return {
    chat: history.chat,
    created: history.created,
    messages: history.messages.map((message, index): Schema.Json => {
      // Revert compares IDs, so the imported transcript must sort in its original order before new messages.
      const id = `msg_000000000000${hash([history.chat.id]).slice(0, 14)}${index.toString(16).padStart(8, "0")}`

      if (message.role === "user") return { id, type: "user", text: message.text, time: { created: message.time } }

      return {
        id,
        type: "assistant",
        agent: "build",
        model: { id: source, providerID: source },
        finish: "stop",
        content: [{ type: "text", text: message.text }],
        time: { created: message.time, completed: message.time },
      }
    }),
  }
}
