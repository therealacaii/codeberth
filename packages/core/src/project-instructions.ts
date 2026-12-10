export * as ProjectInstructions from "./project-instructions.js"

import { createHash, randomUUID } from "node:crypto"
import { and, eq, isNull } from "drizzle-orm"
import { constants } from "node:fs"
import { chmod, lstat, open, realpath, rename, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { Context, Effect, Option, Semaphore } from "effect"
import { containsDirectory } from "@opencode/util/path"
import { Database } from "./database/database.js"
import { SessionTable } from "./session/sql.js"
import { WorktreeTable } from "./worktree/sql.js"
import { Environment } from "./environment/index.js"
import { InstructionDiscovery } from "./instruction-discovery.js"
import { Location } from "./location.js"
import { LocationServiceMap } from "./location-service-map.js"
import { Project } from "./project.js"

const writes = Semaphore.makeUnsafe(1)
const maxBytes = 262144

async function read(root: string, names: readonly string[]) {
  for (const name of names) {
    const file = path.join(root, name)
    const stat = await lstat(file).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return undefined
      throw error
    })
    if (!stat) continue
    if (!stat.isFile() || stat.size > maxBytes) throw new Error("Unsupported instruction file")
    const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    const text = await handle
      .readFile()
      .then((bytes) => {
        if (bytes.length > maxBytes) throw new Error("Instruction file too large")
        return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes)
      })
      .finally(() => handle.close())
    return {
      mode: stat.mode & 0o777,
      path: file,
      text,
      exists: true,
      revision: createHash("sha256").update(file).update("\0").update(text).digest("hex"),
    }
  }
  return { mode: 0o644, path: path.join(root, "AGENTS.md"), text: "", exists: false, revision: `missing:${root}` }
}

export const edit = Effect.fn("ProjectInstructions.edit")(function* (
  projectID: Project.ID,
  change?: { text: string; revision: string },
) {
  const projects = yield* Project.Service
  const project = (yield* projects.list()).find((item) => item.id === projectID)
  if (!project || project.id === "global") return yield* Effect.fail("unavailable" as const)
  // Project rows include remote workspace paths. Only a locally registered checkout or a
  // local session in this directory establishes that this project was placed on this host.
  const database = yield* Database.Service
  const checkout = yield* database.db.select({ id: WorktreeTable.project_id }).from(WorktreeTable)
    .where(and(eq(WorktreeTable.project_id, projectID), eq(WorktreeTable.directory, project.canonical)))
    .get().pipe(Effect.orDie)
  if (!checkout) {
    const session = yield* database.db.select({ id: SessionTable.id }).from(SessionTable)
      .where(and(eq(SessionTable.project_id, projectID), eq(SessionTable.directory, project.canonical), isNull(SessionTable.workspace_id)))
      .get().pipe(Effect.orDie)
    if (!session) return yield* Effect.fail("unavailable" as const)
  }
  const owner = yield* projects.resolve(project.canonical, { persist: false })
  if (owner.id !== projectID || owner.canonical !== project.canonical) return yield* Effect.fail("unavailable" as const)
  const locations = yield* LocationServiceMap.Service
  const policy = yield* Effect.gen(function* () {
    const environment = yield* Environment.Service
    if (!environment.local) return yield* Effect.fail("unavailable" as const)
    const discovery = yield* InstructionDiscovery.Service
    return { applies: discovery.project, names: InstructionDiscovery.filenames(discovery) }
  }).pipe(
    Effect.provide(locations.get(Location.Ref.make({ directory: project.canonical }))),
    Effect.mapError(() => "unavailable" as const),
  )
  const operation = Effect.tryPromise({
    try: async () => {
      const root = await realpath(project.canonical)
      const current = await read(root, policy.names)
      if (!change) return { type: "document" as const, document: { ...current, applies: policy.applies } }
      if (Buffer.byteLength(change.text) > maxBytes) throw new Error("Instruction file too large")
      if (change.revision !== current.revision) return { type: "conflict" as const }
      const temporary = path.join(root, `.opencode-instructions-${randomUUID()}.tmp`)
      try {
        await writeFile(temporary, change.text, { flag: "wx", mode: current.mode })
        if (current.exists) await chmod(temporary, current.mode)
        if ((await read(root, policy.names)).revision !== current.revision) return { type: "conflict" as const }
        await rename(temporary, current.path)
        return { type: "document" as const, document: { ...(await read(root, policy.names)), applies: policy.applies } }
      } finally {
        await rm(temporary, { force: true })
      }
    },
    catch: () => "unavailable" as const,
  })
  if (!change) return yield* operation
  return yield* writes.withPermit(
    Effect.gen(function* () {
      const result = yield* operation
      if (result.type !== "document") return result
      const file = result.document.path
      const root = path.dirname(file)

      // Open chats can share this file from nested Locations, including their private instances.
      // Refresh only the cached instances; a cold one reads the saved file when it boots.
      const refs = (yield* locations.keys).filter((ref) => !ref.workspaceID && containsDirectory(root, ref.directory))
      yield* Effect.forEach(
        refs,
        (ref) => locations.cachedContexts(ref).pipe(
          Effect.flatMap((contexts) => Effect.forEach(contexts, (context) => {
            const discovery = Context.getOption(context, InstructionDiscovery.Service)
            return Option.isSome(discovery) ? discovery.value.refreshFile(file) : Effect.void
          }, { discard: true })),
          Effect.scoped,
        ),
        { discard: true, concurrency: "unbounded" },
      )
      return result
    }),
  )
})
