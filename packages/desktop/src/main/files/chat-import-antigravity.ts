import { DatabaseSync } from "node:sqlite"
import { fileURLToPath } from "node:url"
import { Option, Schema } from "effect"

const decodeBytes = Schema.decodeUnknownOption(Schema.Uint8Array)

const decoder = new TextDecoder("utf-8", { fatal: true })

const fixedWireSizes = new Map([
  [1, 8],
  [5, 4],
])

const stepTypes = { user: 14, assistant: 15 }

const maxBytes = 64 * 1024 * 1024

type Cursor = { offset: number }

function varint(bytes: Uint8Array, cursor: Cursor) {
  let value = 0n

  for (let shift = 0n; shift < 64n && cursor.offset < bytes.length; shift += 7n) {
    const byte = bytes[cursor.offset++] ?? 0

    if (shift === 63n && byte > 1) break
    value |= BigInt(byte & 0x7f) << shift

    if (byte < 128) return value
  }

  throw new Error("Invalid protobuf varint")
}

// The format-0 step payloads are gemini_coder.Step messages. We only read the documented wire fields
// for visible prompts and responses; see agy-reader's recovered trajectory and cortex descriptors.
function fields(bytes: Uint8Array, wanted: number) {
  const values: Uint8Array[] = []
  const cursor = { offset: 0 }

  while (cursor.offset < bytes.length) {
    const tag = Number(varint(bytes, cursor))

    if (tag < 8 || tag > 0xffffffff) throw new Error("Invalid protobuf field")
    const wire = tag & 7

    if (wire === 0) {
      varint(bytes, cursor)
      continue
    }

    const length = fixedWireSizes.get(wire)
    const size = wire === 2 ? Number(varint(bytes, cursor)) : length

    if (size === undefined || cursor.offset + size > bytes.length) throw new Error("Invalid protobuf length")

    if (wire === 2 && tag >>> 3 === wanted) values.push(bytes.subarray(cursor.offset, cursor.offset + size))

    cursor.offset += size
  }

  return values
}

function milliseconds(bytes: Uint8Array | undefined) {
  if (!bytes) return

  // google.protobuf.Timestamp: seconds = 1, nanos = 2.
  const cursor = { offset: 0 }
  let seconds = 0n
  let nanos = 0n

  while (cursor.offset < bytes.length) {
    const tag = varint(bytes, cursor)

    if (tag !== 8n && tag !== 16n) return
    const value = varint(bytes, cursor)

    if (tag === 8n) seconds = BigInt.asIntN(64, value)

    if (tag === 16n) nanos = value
  }

  const time = Number(seconds) * 1_000 + Math.floor(Number(nanos) / 1_000_000)

  if (!Number.isSafeInteger(time) || Math.abs(time) > 8.64e15 || nanos >= 1_000_000_000n) return

  return time
}

function text(bytes: Uint8Array, field: number) {
  return decoder.decode(fields(bytes, field).at(-1))
}

function workspace(metadata: Uint8Array) {
  const uris = fields(metadata, 7).map((value) => decoder.decode(value))
  const folders = uris.length ? uris : fields(metadata, 1).map((value) => text(value, 1))
  const unique = [...new Set(folders.filter((value) => value.startsWith("file:")))]

  if (unique.length !== 1 || !unique[0]) return

  try {
    return fileURLToPath(unique[0])
  } catch {
    return undefined
  }
}

export function readAntigravity(file: string, modified: number, preview: boolean) {
  const db = new DatabaseSync(file, { readOnly: true, allowExtension: false, timeout: 0 })

  try {
    db.exec("PRAGMA trusted_schema = OFF; BEGIN")

    const row = db
      .prepare("SELECT data FROM trajectory_metadata_blob WHERE id = 'main' AND length(data) <= ?")
      .get(maxBytes)

    const metadata = Option.getOrUndefined(decodeBytes(row?.data))

    // Child trajectories belong to the parent's execution and aren't independent user chats.
    if (metadata && text(metadata, 5)) return

    const messages: { role: "user" | "assistant"; text: string; time: number }[] = []

    const steps = db.prepare(`
      SELECT step_type, step_format, CASE WHEN length(step_payload) <= ? THEN step_payload END AS step_payload
      FROM steps
      WHERE step_type IN (?, ?) ORDER BY idx LIMIT ?
    `)

    let remaining = maxBytes
    let rows = 0

    for (const step of steps.iterate(maxBytes, stepTypes.user, stepTypes.assistant, preview ? 24 : 100_001)) {
      if (++rows > 100_000 || step.step_format !== 0) return
      const bytes = Option.getOrUndefined(decodeBytes(step.step_payload))

      if (!bytes || bytes.byteLength > remaining) return
      remaining -= bytes.byteLength

      const role = step.step_type === stepTypes.user ? "user" : "assistant"
      // Step.user_input = 19, Step.planner_response = 20, Step.metadata = 5.
      const content = fields(bytes, role === "user" ? 19 : 20).at(-1)

      if (!content) return

      // User input: text items, then legacy query. Assistant: UI's edited response, then original.
      const visible =
        role === "user"
          ? fields(content, 3)
              .map((item) => text(item, 1))
              .join("")
              .trim() ||
            text(content, 1) ||
            text(content, 2)
          : text(content, 8) || text(content, 1)

      if (!visible.trim()) continue
      const timing = fields(bytes, 5).at(-1)
      const time = timing ? (milliseconds(fields(timing, 1).at(-1)) ?? modified) : modified

      messages.push({ role, text: visible, time })
    }

    if (!messages.length) return
    const first = messages[0]?.time ?? modified

    return {
      messages,
      directory: metadata && workspace(metadata),
      created: metadata ? (milliseconds(fields(metadata, 2).at(-1)) ?? first) : first,
    }
  } finally {
    db.close()
  }
}
