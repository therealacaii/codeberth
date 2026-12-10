import { expect, test } from "bun:test"
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { discoverProjectContext } from "./project-context"

test("discovers project memory and unconditional rules without following linked files", async () => {
  const temp = await mkdtemp(path.join(tmpdir(), "project-context-"))

  try {
    const project = path.join(await realpath(temp), "project")
    const claude = path.join(temp, ".claude")
    const memory = path.join(claude, "projects", project.replace(/[^a-zA-Z0-9]/g, "-"), "memory")
    const cursor = path.join(project, ".cursor", "rules")
    const antigravity = path.join(project, ".agents", "rules")
    await Promise.all([memory, cursor, antigravity].map((directory) => mkdir(directory, { recursive: true })))
    await Promise.all([
      writeFile(path.join(project, "CLAUDE.md"), "Use this command"),
      writeFile(path.join(cursor, "always.mdc"), "---\nalwaysApply: true\n---\nCursor rule"),
      writeFile(path.join(cursor, "scoped.mdc"), '---\nglobs: "*.ts"\n---\nScoped rule'),
      writeFile(path.join(antigravity, "always.md"), "---\ntrigger: always_on\n---\nAntigravity rule"),
      writeFile(path.join(antigravity, "manual.md"), "---\ntrigger: manual\n---\nManual rule"),
      writeFile(path.join(memory, "note.md"), "---\nname: Weekly routine\n---\nCurrent note"),
      writeFile(path.join(temp, "outside.md"), "Outside project"),
    ])
    await symlink(path.join(temp, "outside.md"), path.join(project, "AGENTS.md"))

    const found = await discoverProjectContext(project, { claude, codex: path.join(temp, ".codex") })
    expect(found.documents.map((item) => [item.kind, item.source, item.text]).sort()).toEqual([
      ["instructions", "Antigravity", "Antigravity rule"],
      ["instructions", "Claude Code", "Use this command"],
      ["instructions", "Cursor", "Cursor rule"],
      ["memory", "Claude Code", "Current note"],
    ])
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
})

test("finds Codex notes only for the selected project and keeps the latest copy of each thread", async () => {
  const temp = await mkdtemp(path.join(tmpdir(), "project-context-codex-"))

  try {
    const root = await realpath(temp)
    const project = path.join(root, "project")
    const inside = path.join(project, "src")
    const sibling = path.join(root, "project-other")
    const codex = path.join(root, "codex-profile")
    const v1 = path.join(codex, "memories", "rollout_summaries")
    const v2 = path.join(codex, "memories_v2", "rollout_summaries")
    await Promise.all([inside, sibling, v1, v2].map((directory) => mkdir(directory, { recursive: true })))

    const note = (thread: string, cwd: string, date: string, text: string) =>
      `thread_id: ${thread}\nupdated_at: ${date}\nrollout_path: /unused.jsonl\ncwd: ${cwd}\n\n${text}\n`

    const old = "2026-12-01T10:00:00Z"
    const latest = "2026-12-09T10:00:00Z"
    await Promise.all([
      writeFile(path.join(v1, "same.md"), note("same", project, old, "Old copy")),
      writeFile(path.join(v2, "same.md"), note("same", inside, latest, "Updated copy")),
      writeFile(path.join(v1, "legacy.md"), note("legacy", project, old, "Independent v1 note")),
      writeFile(path.join(v2, "other.md"), note("other", sibling, latest, "Unrelated project")),
      writeFile(path.join(v2, "no-project.md"), `thread_id: unscoped\n\ncwd: ${project}\nNot a project note`),
      writeFile(path.join(codex, "memories_v2", "memory_summary.md"), "Global summary"),
    ])

    const found = await discoverProjectContext(project, { claude: path.join(root, ".claude"), codex })
    expect(found.documents).toEqual([
      {
        kind: "memory",
        source: "Codex",
        path: "memories_v2/rollout_summaries/same.md",
        text: "Updated copy",
        updated: Date.parse(latest),
      },
      {
        kind: "memory",
        source: "Codex",
        path: "memories/rollout_summaries/legacy.md",
        text: "Independent v1 note",
        updated: Date.parse(old),
      },
    ])
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
})
