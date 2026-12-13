import fs from "node:fs/promises"
import path from "node:path"
import { expect } from "bun:test"
import { UsageLimits } from "@opencode/core/usage-limits"
import { Credential } from "@opencode/schema/credential"
import { Money } from "@opencode/schema/money"
import { makeLocationNode } from "@opencode/util/effect/app-node"
import { Effect, Layer } from "effect"
import { tmpdir } from "../../core/test/fixture/tmpdir"
import { it } from "../../core/test/lib/effect"
import { ServerFetch } from "../src/fetch"

/** Requests a location's usage limits from a server whose UsageLimits answers with `get`. */
const request = (get: UsageLimits.Interface["get"], endpoint: "limits" | "subscriptions" | "reset" = "limits") =>
  Effect.gen(function* () {
    const tmp = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("opencode-usage-endpoint-")))
    const global = path.join(tmp.path, "global")
    yield* Effect.promise(() => fs.mkdir(global))
    const handler = yield* ServerFetch.make(
      {
        database: { path: ":memory:" },
        config: { directory: global },
        fs: { filewatcher: false },
        models: { fetch: false },
      },
      {
        overrides: [
          UsageLimits.node.replace(
            makeLocationNode({
              service: UsageLimits.Service,
              layer: Layer.succeed(UsageLimits.Service, UsageLimits.Service.of({ get })),
              deps: [],
            }),
          ),
        ],
      },
    )
    const url = new URL(`/api/experimental/usage/${endpoint}`, "http://opencode.local")
    url.searchParams.set("location[directory]", tmp.path)
    const init =
      endpoint === "reset"
        ? {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ credentialID: Credential.ID.create(), action: "confirm", confirmation: "invalid" }),
          }
        : undefined
    const response = yield* Effect.promise(() => handler(new Request(url, init)))
    return { status: response.status, body: yield* Effect.promise(() => response.json()) }
  })

it.live("a project inherits the server wait limit independently of its wait switch", () =>
  Effect.gen(function* () {
    const tmp = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("opencode-strategies-")))
    const handler = yield* ServerFetch.make({
      database: { path: ":memory:" },
      config: { directory: tmp.path },
      fs: { filewatcher: false },
      models: { fetch: false },
    })
    const url = new URL("/api/experimental/usage/strategies", "http://opencode.local")
    url.searchParams.set("location[directory]", tmp.path)
    const send = (scope: string, change: object) =>
      Effect.promise(() =>
        handler(
          new Request(url, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ scope, change }),
          }),
        ),
      )
    expect((yield* send("global", { minutes: 0 })).status).toBe(400)
    expect((yield* send("global", { minutes: 30 })).status).toBe(200)
    const project = yield* send("project", { strategy: "wait", enabled: true })
    expect(yield* Effect.promise(() => project.json())).toMatchObject({
      data: expect.arrayContaining([
        { strategy: "wait", enabled: true, inherited: false, wait: { minutes: 30, inherited: true } },
      ]),
    })
  }),
)

it.live("a manual reset cannot select an unrelated credential through HTTP", () =>
  Effect.gen(function* () {
    const result = yield* request(() => Effect.die("unexpected Console request"), "reset")
    expect(result.status).toBe(200)
    expect(result.body).toMatchObject({ data: { status: "unavailable", history: [] } })
  }),
)

it.live("a cold location without the dashboard returns unknown subscriptions independently of Console", () =>
  Effect.gen(function* () {
    const result = yield* request(() => Effect.die("unexpected Console request"), "subscriptions")
    expect(result.status).toBe(200)
    expect(result.body).toMatchObject({ data: null })
  }),
)

it.live("returns the usage limits of the OpenCode Console workspace a location is signed in to", () =>
  Effect.gen(function* () {
    const limits: UsageLimits.Info = {
      workspace: { id: "wrk_anomaly", usageURL: "https://opencode.ai/console/wrk_anomaly/activity/overview" },
      budgets: [
        {
          id: "rule_monthly",
          limit: Money.USD.make(50),
          spent: Money.USD.make(12.5),
          scope: "each",
          per: "set",
          coverage: "all",
          models: [],
          vendors: [],
          picked: false,
          shared: false,
          resetsAt: 1793491200000,
        },
      ],
    }
    const result = yield* request(() => Effect.succeed(limits))

    expect(result.status).toBe(200)
    expect(result.body).toMatchObject({ data: limits })
  }),
)

it.live("returns null for a location that isn't signed in to OpenCode Console", () =>
  Effect.gen(function* () {
    const result = yield* request(() => Effect.succeed(undefined))

    expect(result.status).toBe(200)
    expect(result.body).toMatchObject({ data: null })
  }),
)

it.live("reports usage limits Console can't provide as unavailable", () =>
  Effect.gen(function* () {
    const result = yield* request(() =>
      Effect.fail(new UsageLimits.UnavailableError({ message: "OpenCode Console budgets are unavailable" })),
    )

    expect(result.status).toBe(503)
    expect(result.body).toMatchObject({ message: "OpenCode Console budgets are unavailable", service: "opencode" })
  }),
)
