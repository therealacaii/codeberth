import { expect } from "bun:test"
import { PersonalMemory } from "@opencode/core/personal-memory"
import { Project } from "@opencode/schema/project"
import { Global } from "@opencode/util/global"
import { Effect } from "effect"
import { it } from "./lib/effect"
import { tmpdirScoped } from "./fixture/tmpdir"

it.live("saves notes with revision checks and retains them while memory is off", () =>
  Effect.gen(function* () {
    const directory = yield* tmpdirScoped("personal-memory-")
    const entry = { id: crypto.randomUUID(), projectID: null, text: "Use short progress updates." }

    yield* Effect.gen(function* () {
      const initial = yield* PersonalMemory.load()
      expect(initial).toEqual({ enabled: false, entries: [], revision: "" })
      const enabled = yield* PersonalMemory.save({ ...initial, enabled: true, entries: [entry] })
      if (!enabled) throw new Error("Initial save conflicted")
      expect(yield* PersonalMemory.save(initial)).toBeUndefined()

      yield* PersonalMemory.save({ ...enabled, enabled: false })
      const disabled = yield* PersonalMemory.load()
      expect(disabled.entries).toEqual([entry])
      expect(PersonalMemory.select(disabled)).toEqual({ selected: [], omitted: [], text: "" })
    }).pipe(Effect.provideService(Global.Service, Global.make({ data: directory.path })))
  }).pipe(Effect.scoped),
)

it.effect("includes whole scoped notes up to the shared prompt budget", () =>
  Effect.sync(() => {
    const projectID = Project.ID.make("project-one")
    const entries = [
      { id: "global", projectID: null, text: "global-note" },
      { id: "other", projectID: Project.ID.make("project-two"), text: "other-note" },
      ...Array.from({ length: 4 }, (_, index) => ({ id: String(index), projectID, text: String(index).repeat(1000) })),
    ]
    const preview = PersonalMemory.select({ enabled: true, entries }, projectID)
    expect(preview.selected).toEqual(["global", "0", "1", "2"])
    expect(preview.omitted).toEqual(["3"])
    expect(preview.text).toContain("2".repeat(1000))
    expect(preview.text).not.toContain("333")
    expect(preview.text).not.toContain("other-note")
  }),
)
