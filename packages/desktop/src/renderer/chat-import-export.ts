import { Option, Predicate, Schema } from "effect"

const Content = Schema.Union([Schema.String, Schema.Array(Schema.Struct({ text: Schema.optional(Schema.String) }))])

const Portable = Schema.Struct({
  format: Schema.Literal("codeberth-chat"),
  source: Schema.String.check(Schema.isNonEmpty()),
  id: Schema.String.check(Schema.isNonEmpty()),
  title: Schema.optional(Schema.String),
  directory: Schema.optional(Schema.String),
  messages: Schema.Array(Schema.Struct({ role: Schema.Literals(["user", "assistant"]), text: Schema.String })),
})

const Gemini = Schema.Struct({
  sessionId: Schema.String.check(Schema.isNonEmpty()),
  projectHash: Schema.String,
  startTime: Schema.String,
  lastUpdated: Schema.String,
  messages: Schema.Array(
    Schema.Struct({ type: Schema.String, timestamp: Schema.String, content: Schema.optional(Content) }),
  ),
})

const decodePortable = Schema.decodeUnknownOption(Schema.fromJsonString(Portable))

const decodeGemini = Schema.decodeUnknownOption(Schema.fromJsonString(Gemini))

function readGemini(text: string, modified: number) {
  const decoded = Option.getOrUndefined(decodeGemini(text))

  if (!decoded) return
  const created = Date.parse(decoded.startTime)
  const updated = Date.parse(decoded.lastUpdated)

  const messages = decoded.messages.flatMap((message) => {
    if (message.type !== "user" && message.type !== "gemini") return []

    const content = Predicate.isString(message.content)
      ? message.content
      : (message.content?.map((part) => part.text ?? "").join("\n") ?? "")

    if (!content.trim()) return []
    const time = Date.parse(message.timestamp)

    return [
      {
        role: message.type === "user" ? ("user" as const) : ("assistant" as const),
        text: content,
        time: Number.isFinite(time) ? time : modified,
      },
    ]
  })

  return {
    id: decoded.sessionId,
    source: "Gemini CLI",
    directory: undefined,
    title: undefined,
    created: Number.isFinite(created) ? created : modified,
    updated: Number.isFinite(updated) ? updated : modified,
    messages,
  }
}

export async function readExternalExport(text: string, file: Pick<File, "name" | "lastModified">) {
  const portable = Option.getOrUndefined(decodePortable(text))

  const parsed = portable
    ? {
        ...portable,
        created: file.lastModified,
        updated: file.lastModified,
        messages: portable.messages.flatMap((message) =>
          message.text.trim() ? [{ ...message, time: file.lastModified }] : [],
        ),
      }
    : readGemini(text, file.lastModified)

  if (!parsed || !parsed.messages.length) return

  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify([parsed.source.trim().toLowerCase(), parsed.id])),
  )

  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
  const title = parsed.title ?? parsed.messages.find((message) => message.role === "user")?.text ?? file.name

  return {
    id: `ses_import_file_${hash.slice(0, 40)}`,
    source: parsed.source,
    kind: portable ? ("other" as const) : ("gemini" as const),
    title: title.replace(/\s+/g, " ").trim().slice(0, 160),
    directory: parsed.directory,
    created: parsed.created,
    updated: parsed.updated,
    messages: parsed.messages.map((message, index): Schema.Json => {
      const id = `msg_000000000000${hash.slice(0, 14)}${index.toString(16).padStart(8, "0")}`

      if (message.role === "user") return { id, type: "user", text: message.text, time: { created: message.time } }

      return {
        id,
        type: "assistant",
        agent: "build",
        model: { id: parsed.source, providerID: "imported" },
        finish: "stop",
        content: [{ type: "text", text: message.text }],
        time: { created: message.time, completed: message.time },
      }
    }),
  }
}
