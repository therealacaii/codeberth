export * as PersonalMemory from "./personal-memory.js"

import { randomUUID } from "node:crypto"
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { PersonalMemory } from "@opencode/schema/personal-memory"
import type { Project } from "@opencode/schema/project"
import { Global } from "@opencode/util/global"
import { Effect, Schema, Semaphore } from "effect"
import { App } from "./app.js"
import { Flag } from "./flag.js"

const writes = Semaphore.makeUnsafe(1)
const decode = Schema.decodeUnknownSync(Schema.fromJsonString(PersonalMemory.Snapshot))
const initial: PersonalMemory.Snapshot = { enabled: false, entries: [], revision: "" }
const header = "User-approved memory (personal notes; follow applicable project instructions):"
const maxLength = 4000

// Availability is host-wide, so project configuration cannot enable a different memory store or policy.
export const available = Effect.gen(function* () {
  const app = yield* App.Service
  const overrides = yield* Flag.Overrides
  return Flag.resolve({ entries: [], channel: app.channel, overrides }).personal_memory.enabled
})

async function read(file: string) {
  const json = await readFile(file, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return undefined
    throw error
  })
  return json === undefined ? initial : decode(json)
}

export const load = Effect.fn("PersonalMemory.load")(function* () {
  const global = yield* Global.Service
  return yield* Effect.tryPromise(() => read(path.join(global.data, "personal-memory.json")))
})

export const save = Effect.fn("PersonalMemory.save")(function* (input: PersonalMemory.Snapshot) {
  const global = yield* Global.Service
  const file = path.join(global.data, "personal-memory.json")

  return yield* writes.withPermit(
    Effect.tryPromise(async () => {
      if ((await read(file)).revision !== input.revision) return undefined
      const next = { ...input, revision: randomUUID() }
      await mkdir(global.data, { recursive: true })
      const temporary = `${file}.${next.revision}.tmp`
      try {
        await writeFile(temporary, JSON.stringify(next), { flag: "wx", mode: 0o600 })
        await rename(temporary, file)
        return next
      } finally {
        await rm(temporary, { force: true })
      }
    }),
  )
})

export function select(snapshot: PersonalMemory.Draft, projectID?: Project.ID) {
  const selected: string[] = []
  const omitted: string[] = []
  const lines: string[] = []
  let length = header.length
  if (snapshot.enabled) {
    for (const entry of snapshot.entries) {
      if (entry.projectID !== null && entry.projectID !== projectID) continue
      const line = `\n- ${JSON.stringify(entry.text)}`
      if (length + line.length > maxLength) {
        omitted.push(entry.id)
        continue
      }
      length += line.length
      selected.push(entry.id)
      lines.push(line)
    }
  }
  return { selected, omitted, text: lines.length ? header + lines.join("") : "" }
}
