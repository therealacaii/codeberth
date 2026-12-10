import { expect } from "bun:test"
import { Context, Effect } from "effect"
import { Project } from "@opencode/core/project"
import { AbsolutePath } from "@opencode/core/schema"
import { tmpdirScoped } from "../../core/test/fixture/tmpdir"
import { it } from "../../core/test/lib/effect"
import { ServerFetch } from "../src/fetch"

it.live("a workspace-only project cannot open the host instruction editor", () =>
  Effect.gen(function* () {
    const directory = yield* tmpdirScoped()
    const server = yield* ServerFetch.makeWithContext({
      database: { path: ":memory:" },
      fs: { filewatcher: false },
      models: { fetch: false },
    })
    const projects = Context.get(server.context, Project.Service)
    const project = yield* projects.resolve(AbsolutePath.make(directory.path), { local: false })
    const url = `http://opencode.local/api/experimental/projectInstructions/${project.id}`
    const response = yield* Effect.promise(() => server.handler(new Request(url)))

    expect(response.status).toBe(503)
    expect(yield* Effect.promise(() => response.json())).toMatchObject({ service: "projectInstructions" })
  }).pipe(Effect.scoped),
)
