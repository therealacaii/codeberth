import { constants } from "node:fs"
import { open, readdir, realpath } from "node:fs/promises"
import path from "node:path"
import type { ContextDocument, ProjectContext } from "../../shared/ipc-rpc/project-context"

const maxFileBytes = 256 * 1024

const rootRules = [
  ["AGENTS.md", "AGENTS.md"],
  ["AGENTS.override.md", "Codex"],
  ["CLAUDE.md", "Claude Code"],
  [".claude/CLAUDE.md", "Claude Code"],
  ["GEMINI.md", "Gemini CLI / Antigravity"],
  [".agents/AGENTS.md", "Antigravity"],
  [".agents/GEMINI.md", "Antigravity"],
  [".cursorrules", "Cursor"],
] as const

async function readDocument(root: string, relative: string) {
  const file = path.join(root, relative)

  if ((await realpath(file).catch(() => undefined)) !== file) return

  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK).catch(
    () => undefined,
  )

  if (!handle) return

  try {
    const stat = await handle.stat()

    if (!stat.isFile() || stat.size > maxFileBytes) return
    const bytes = Buffer.alloc(Math.min(stat.size + 1, maxFileBytes + 1))
    const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0)

    if (bytesRead > maxFileBytes) return
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, bytesRead))

    if (!text.trim()) return

    return { text, updated: Math.floor(stat.mtimeMs) }
  } finally {
    await handle.close()
  }
}

async function listFiles(root: string, relative: string, extension: string) {
  const directory = path.join(root, relative)

  if ((await realpath(directory).catch(() => undefined)) !== directory) return []
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => [])

  return entries.flatMap((entry) => (entry.isFile() && entry.name.endsWith(extension) ? [entry.name] : [])).sort()
}

export async function discoverProjectContext(
  directory: string,
  homes: { claude: string; codex: string },
): Promise<ProjectContext> {
  const root = await realpath(directory)
  const documents: ContextDocument[] = []
  let size = 0

  async function add(
    root: string,
    relative: string,
    kind: ContextDocument["kind"],
    source: string,
    alwaysApply?: RegExp,
  ) {
    const file = await readDocument(root, relative).catch(() => undefined)

    if (!file) return
    const frontmatter = file.text.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/)
    const header = frontmatter?.[1] ?? ""

    if (alwaysApply && !alwaysApply.test(header)) return

    const text =
      kind === "memory" || alwaysApply ? file.text.slice(frontmatter?.[0].length ?? 0).trim() : file.text.trim()

    if (!text || size + Buffer.byteLength(text) > 2 * 1024 * 1024) return
    size += Buffer.byteLength(text)
    documents.push({
      kind,
      source,
      path: kind === "memory" ? "memory/" + path.basename(relative) : relative,
      text,
      updated: file.updated,
    })
  }

  for (const [file, source] of rootRules) await add(root, file, "instructions", source)

  for (const file of (await listFiles(root, ".cursor/rules", ".mdc")).slice(0, 100)) {
    await add(root, `.cursor/rules/${file}`, "instructions", "Cursor", /^alwaysApply:[ \t]*true[ \t]*\r?$/m)
  }

  for (const folder of [".agents/rules", ".agent/rules"]) {
    for (const file of (await listFiles(root, folder, ".md")).slice(0, 100)) {
      await add(
        root,
        `${folder}/${file}`,
        "instructions",
        "Antigravity",
        /^trigger:[ \t]*["']?always_on["']?[ \t]*\r?$/m,
      )
    }
  }

  const claude = await realpath(homes.claude).catch(() => undefined)

  if (claude) {
    // Claude uses its percent-free project storage key, not the basename of the checkout.
    const project = root.replace(/[^a-zA-Z0-9]/g, "-")
    const memory = `projects/${project}/memory`

    for (const file of (await listFiles(claude, memory, ".md")).slice(0, 100)) {
      await add(claude, `${memory}/${file}`, "memory", "Claude Code")
    }
  }

  const codex = await realpath(homes.codex).catch(() => undefined)

  if (codex) {
    const notes = await codexNotes(codex, root)

    for (const note of notes) {
      if (size + Buffer.byteLength(note.text) > 2 * 1024 * 1024) continue
      size += Buffer.byteLength(note.text)
      documents.push(note)
    }
  }

  return { directory: root, documents: documents.sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0)) }
}

async function codexNotes(home: string, project: string) {
  // Both Codex stores can contain a summary of the same chat. Only rollout summaries have a project CWD
  // in their structured header; the consolidated memory files span projects.
  const notes = new Map<string, ContextDocument & { updated: number }>()

  for (const store of ["memories_v2", "memories"]) {
    const directory = `${store}/rollout_summaries`
    const files = (await listFiles(home, directory, ".md")).slice(-1000).reverse()

    for (const name of files) {
      const relative = `${directory}/${name}`
      const file = await readDocument(home, relative).catch(() => undefined)
      const parts = file?.text.match(/^([\s\S]*?)\r?\n\r?\n([\s\S]*)$/)
      const header = parts?.[1] ?? ""
      const text = parts?.[2]?.trim()
      const id = header.match(/^thread_id: ([^\r\n]+)$/m)?.[1]?.trim()
      const cwd = header.match(/^cwd: ([^\r\n]+)$/m)?.[1]?.trim()

      if (!file || !text || !id || !cwd || !path.isAbsolute(cwd)) continue
      const local = path.relative(project, await realpath(cwd).catch(() => cwd))

      if (path.isAbsolute(local) || local === ".." || local.startsWith(".." + path.sep)) continue
      const date = Date.parse(header.match(/^updated_at: ([^\r\n]+)$/m)?.[1] ?? "")
      const updated = Number.isFinite(date) ? date : file.updated
      const previous = notes.get(id)

      if (!previous || updated > previous.updated) {
        notes.set(id, { kind: "memory", source: "Codex", path: relative, text, updated })
      }
    }
  }

  return [...notes.values()].sort((a, b) => b.updated - a.updated)
}
