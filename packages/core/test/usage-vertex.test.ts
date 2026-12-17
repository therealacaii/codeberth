import { expect } from "bun:test"
import { Integration } from "@opencode/core/integration"
import { Provider } from "@opencode/core/provider"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { UsageRemote } from "@opencode/core/usage/remote"
import { Effect } from "effect"
import { usageApi } from "./fixture/usage-api"
import { it } from "./lib/effect"

const providerID = Provider.ID.googleVertex
const integrationID = Integration.ID.make(providerID)
it.effect("Vertex scopes ADC, Express, explicit tokens and replacement credentials independently", () =>
  Effect.gen(function* () {
    const identify = yield* UsageRegistry.Identity
    const route = vertex("p", "us")
    const ids = ["first", "second"].flatMap((value) =>
      [{ apiKey: value }, { accessToken: value }].map(
        (auth) => identify({ ...route, model: { settings: { ...route.provider?.settings, ...auth } } }).id,
      ),
    )
    expect(new Set([identify(route).id, ...ids]).size).toBe(5)
    const bearer = (project: string, header = "x-goog-user-project") =>
      identify({
        ...route,
        model: { settings: { ...route.provider?.settings, accessToken: "first" }, headers: { [header]: project } },
      }).id
    expect(bearer("a")).toBe(bearer("a", "X-Goog-User-Project"))
    expect(bearer("a")).not.toBe(bearer("b"))
    expect(identify({ ...route, model: { settings: { project: "p", location: "eu" } } }).id).not.toBe(
      identify(route).id,
    )
  }).pipe(Effect.provide(usageApi(() => Response.json({})))),
)
function vertex(project: string, location: string): UsageRegistry.Route {
  return {
    integrationID,
    provider: {
      ...Provider.Info.empty(providerID),
      package: "@opencode/ai/providers/google-vertex/gemini",
      settings: { project, location },
    },
  }
}

it.effect("Vertex distinguishes ADC regions and projects without contacting the account", () => {
  const calls: string[] = []
  const layer = usageApi((url) => {
    calls.push(url)
    return Response.json({})
  })
  return Effect.gen(function* () {
    const identify = yield* UsageRegistry.Identity
    const remote = yield* UsageRemote.Service
    const route = vertex("private-a", "global")
    const credential = {
      type: "external" as const,
      methodID: Integration.MethodID.make("google-adc"),
      metadata: { project: "private-b", location: "us" },
    }
    const saved = identify({ ...route, credential })
    expect(identify({ ...vertex("private-b", "us"), credential })).toEqual(saved)
    const rows = [route, vertex("private-a", "us"), vertex("private-b", "global"), { ...route, credential }].map(
      (route) => ({
        route,
        connection: {
          ...identify(route),
          providerID,
          integrationID,
          name: "Vertex AI",
          method: "external" as const,
          active: true,
          needsAuth: false,
        },
      }),
    )
    expect(new Set(rows.map((row) => row.connection.id)).size).toBe(4)
    expect(JSON.stringify(rows.map((row) => row.connection))).not.toContain("private")
    expect(yield* remote.refresh(rows, true)).toBe(false)
    expect(calls).toEqual([])
  }).pipe(Effect.provide(layer))
})
