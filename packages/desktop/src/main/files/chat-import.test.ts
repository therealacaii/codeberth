import { expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"
import { pathToFileURL } from "node:url"
import { discoverChats, loadChat } from "./chat-import"

test("discovers both apps and keeps Codex's identity when a chat moves to the archive", async () => {
  const home = await mkdtemp(path.join(tmpdir(), "chat-import-"))

  try {
    const id = "b10bdce5-8805-4373-aea3-062a331299c1"
    const project = path.join(home, "work")
    const claudeDir = path.join(home, ".claude", "projects", "work")
    const codexDir = path.join(home, ".codex", "sessions", "2026", "12", "10")
    const archive = path.join(home, ".codex", "archived_sessions")
    await Promise.all([claudeDir, codexDir, archive].map((dir) => mkdir(dir, { recursive: true })))

    const timestamp = "2026-12-10T12:00:00Z"

    const claude = [
      { type: "queue-operation", sessionId: id, timestamp },
      { type: "user", sessionId: id, cwd: project, timestamp, message: { content: "Claude question" } },
      { type: "user", sessionId: id, message: { content: [{ type: "tool_result", content: "Tool output" }] } },
      { type: "assistant", sessionId: id, message: { content: [{ type: "text", text: "Claude answer" }] } },
    ]

    const codex = [
      { type: "session_meta", payload: { id, cwd: project, timestamp } },
      { type: "response_item", payload: { type: "message", role: "user", content: "Injected context" } },
      { type: "event_msg", payload: { type: "user_message", message: "Codex question" } },
      { type: "response_item", payload: { type: "message", role: "assistant", content: "Codex answer" } },
    ]

    const filename = `rollout-${id}.jsonl`
    const rollout = path.join(codexDir, filename)
    await Promise.all([
      writeFile(path.join(claudeDir, `${id}.jsonl`), claude.map((record) => JSON.stringify(record)).join("\n")),
      writeFile(rollout, codex.map((record) => JSON.stringify(record)).join("\n")),
    ])

    const chats = await discoverChats(home)
    const claudeChat = chats.find((chat) => chat.store === "claude")
    const codexChat = chats.find((chat) => chat.store === "codex")

    if (!claudeChat || !codexChat) throw new Error("Missing source")
    expect(chats).toHaveLength(2)
    expect(claudeChat.id).not.toBe(codexChat.id)
    expect(claudeChat.directory).toBe(project)
    expect(codexChat.directory).toBe(project)
    expect((await loadChat(home, claudeChat))?.messages).toMatchObject([
      { type: "user", text: "Claude question" },
      { type: "assistant", content: [{ type: "text", text: "Claude answer" }] },
    ])
    const imported = await loadChat(home, codexChat)
    expect(imported?.messages).toMatchObject([
      { type: "user", text: "Codex question" },
      { type: "assistant", content: [{ type: "text", text: "Codex answer" }] },
    ])

    await rename(rollout, path.join(archive, filename))
    const archived = (await discoverChats(home)).find((chat) => chat.store === "codex-archived")

    if (!archived) throw new Error("Missing archived chat")
    expect(archived.id).toBe(codexChat.id)
    expect((await loadChat(home, archived))?.messages).toEqual(imported?.messages)
    expect(await loadChat(home, { store: "claude", file: `../${id}.jsonl` })).toBeNull()
  } finally {
    await rm(home, { recursive: true, force: true })
  }
})

test("discovers a Kimi project without importing its checkpoint markers", async () => {
  const home = await mkdtemp(path.join(tmpdir(), "chat-import-kimi-"))

  try {
    const project = path.join(home, "work")
    const hash = createHash("md5").update(project).digest("hex")
    const dir = path.join(home, ".kimi", "sessions", hash, "session-id")
    await mkdir(dir, { recursive: true })
    await writeFile(path.join(home, ".kimi", "kimi.json"), JSON.stringify({ work_dirs: [{ path: project }] }))

    const history = [
      { role: "user", content: [{ type: "text", text: "<system>CHECKPOINT" }] },
      { role: "user", content: [{ type: "text", text: "Kimi question" }] },
      { role: "assistant", content: [{ type: "text", text: "Kimi answer" }] },
    ]

    await writeFile(path.join(dir, "context.jsonl"), history.map((record) => JSON.stringify(record)).join("\n"))

    const [chat] = await discoverChats(home)

    if (!chat) throw new Error("Missing Kimi chat")
    expect(chat).toMatchObject({ store: "kimi", directory: project, title: "Kimi question" })
    expect((await loadChat(home, chat))?.messages).toMatchObject([
      { type: "user", text: "Kimi question" },
      { type: "assistant", content: [{ type: "text", text: "Kimi answer" }] },
    ])
  } finally {
    await rm(home, { recursive: true, force: true })
  }
})

test("imports Cursor transcripts and deduplicates an Antigravity conversation present in the IDE and CLI", async () => {
  const home = await mkdtemp(path.join(tmpdir(), "chat-import-cursor-agy-"))

  try {
    const id = "b10bdce5-8805-4373-aea3-062a331299c1"
    const cursor = path.join(home, ".cursor", "projects", "workspace", "agent-transcripts")
    const ide = path.join(home, ".gemini", "antigravity", "conversations")
    const cli = path.join(home, ".gemini", "antigravity-cli", "conversations")
    const project = path.join(home, "work")
    await Promise.all([path.join(cursor, id, "subagents"), ide, cli].map((dir) => mkdir(dir, { recursive: true })))

    const cursorMessages = [
      { role: "user", cwd: project, message: { content: [{ type: "text", text: "Cursor question" }] } },
      { role: "assistant", message: { content: [{ type: "text", text: "Cursor answer" }] } },
    ]
      .map((record) => JSON.stringify(record))
      .join("\n")

    await Promise.all([
      writeFile(path.join(cursor, id, `${id}.jsonl`), cursorMessages),
      writeFile(path.join(cursor, id, "subagents", "child.jsonl"), cursorMessages),
    ])

    const antigravity = path.join(ide, `${id}.db`)

    const encode = (field: number, content: Uint8Array | string) => {
      const bytes = Buffer.from(content)
      const tag = (field << 3) | 2
      const header = tag < 128 ? [tag, bytes.length] : [(tag & 127) | 128, tag >>> 7, bytes.length]

      return Buffer.concat([Buffer.from(header), bytes])
    }

    const db = new DatabaseSync(antigravity)

    try {
      db.exec(`
        CREATE TABLE trajectory_metadata_blob(id TEXT PRIMARY KEY, data BLOB);
        CREATE TABLE steps(idx INTEGER PRIMARY KEY, step_type INTEGER, step_format INTEGER, step_payload BLOB);
      `)
      db.prepare("INSERT INTO trajectory_metadata_blob VALUES ('main', ?)").run(encode(7, pathToFileURL(project).href))
      const add = db.prepare("INSERT INTO steps VALUES (?, ?, 0, ?)")
      add.run(0, 14, encode(19, encode(3, encode(1, "Antigravity question"))))
      add.run(1, 21, encode(1, "Ignored tool"))
      add.run(2, 15, encode(20, Buffer.concat([encode(3, "Private reasoning"), encode(1, "Antigravity answer")])))
    } finally {
      db.close()
    }

    await copyFile(antigravity, path.join(cli, `${id}.db`))
    const [before, chats] = await Promise.all([readFile(antigravity), discoverChats(home)])
    const cursorChat = chats.find((chat) => chat.store === "cursor")
    const antigravityChat = chats.find((chat) => chat.store === "antigravity" || chat.store === "antigravity-cli")

    if (!cursorChat || !antigravityChat) throw new Error("Missing discovered chats")
    expect(chats).toHaveLength(2)
    expect(cursorChat.id).not.toBe(antigravityChat.id)
    expect(cursorChat.directory).toBe(project)
    expect(antigravityChat.directory).toBe(project)
    expect((await loadChat(home, cursorChat))?.messages).toMatchObject([
      { type: "user", text: "Cursor question" },
      { type: "assistant", content: [{ type: "text", text: "Cursor answer" }] },
    ])
    const imported = await loadChat(home, { store: "antigravity", file: `${id}.db` })
    expect(imported?.messages).toMatchObject([
      { type: "user", text: "Antigravity question" },
      { type: "assistant", content: [{ type: "text", text: "Antigravity answer" }] },
    ])
    expect(imported?.chat.id).toBe(antigravityChat.id)
    expect(
      await loadChat(home, { store: "cursor", file: `workspace/agent-transcripts/${id}/subagents/child.jsonl` }),
    ).toBeNull()
    expect(await readFile(antigravity)).toEqual(before)
  } finally {
    await rm(home, { recursive: true, force: true })
  }
})
