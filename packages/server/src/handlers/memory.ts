import { PersonalMemory } from "@opencode/core/personal-memory"
import { Project } from "@opencode/core/project"
import { ConflictError, InvalidRequestError, ServiceUnavailableError } from "@opencode/protocol/errors"
import { Global } from "@opencode/util/global"
import { Effect } from "effect"

export const makeMemory = Effect.gen(function* () {
  const global = yield* Global.Service
  const available = yield* PersonalMemory.available
  const projects = yield* Project.Service
  const unavailable = () => new ServiceUnavailableError({ service: "memory", message: "Personal memory unavailable" })
  const enabled = Effect.fnUntraced(function* () {
    if (!available) return yield* unavailable()
  })
  const get = () =>
    enabled().pipe(
      Effect.andThen(PersonalMemory.load()),
      Effect.provideService(Global.Service, global),
      Effect.mapError(unavailable),
    )
  return {
    available,
    get,
    save: Effect.fnUntraced(function* (input: Parameters<typeof PersonalMemory.save>[0]) {
      yield* enabled()
      const entries = input.entries.map((entry) => ({ ...entry, text: entry.text.trim() }))
      const known = new Set((yield* projects.list({ archived: true })).map((project) => project.id))
      if (
        new Set(entries.map((entry) => entry.id)).size !== entries.length ||
        entries.some((entry) => !entry.text || (entry.projectID !== null && !known.has(entry.projectID)))
      )
        return yield* new InvalidRequestError({ message: "Invalid memory entries" })
      const result = yield* PersonalMemory.save({ ...input, entries }).pipe(
        Effect.provideService(Global.Service, global),
        Effect.mapError(unavailable),
      )
      if (!result) return yield* new ConflictError({ message: "Personal memory changed" })
      return result
    }),
    preview: (projectID?: Project.ID) =>
      get().pipe(Effect.map((snapshot) => PersonalMemory.select(snapshot, projectID))),
  }
})
