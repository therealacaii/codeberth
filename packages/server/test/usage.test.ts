import fs from "node:fs/promises"
import path from "node:path"
import { expect } from "bun:test"
import { UsageLimits } from "@opencode/core/usage-limits"
import { Credential } from "@opencode/schema/credential"
import { Money } from "@opencode/schema/money"
import { contractVersion, Snapshot } from "@opencode/schema/usage-limits"
import { makeLocationNode } from "@opencode/util/effect/app-node"
import { Effect, Layer, Schema } from "effect"
import { tmpdir } from "../../core/test/fixture/tmpdir"
import { withEnv } from "../../core/test/fixture/env"
import { it } from "../../core/test/lib/effect"
import { eventually } from "../../core/test/lib/eventually"
import { ServerFetch } from "../src/fetch"

it.live("independent services serialize quota imports and resume after the file was already written", () =>
  Effect.gen(function* () {
    const root = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("usage-services-")))
    const directory = path.join(root.path, "settings")
    const target = path.join(directory, "usage.jsonc")
    const provider = {
      id: "atlas",
      mode: "local-estimate",
      windows: [{ id: "day", type: "utc-day", requestLimit: 42 }],
    }
    yield* Effect.promise(() =>
      Bun.write(
        path.join(directory, "opencode-quota-gui/config.jsonc"),
        JSON.stringify({ quotaProviders: [provider], waitForQuotaReset: false }),
      ),
    )
    const service = Effect.gen(function* () {
      const handler = yield* ServerFetch.make({
        app: { channel: "dev" },
        database: { path: ":memory:" },
        config: { directory },
        fs: { filewatcher: false },
        models: { fetch: false },
      })
      const url = new URL("/api/experimental/usage/migration", "http://opencode.local")
      url.searchParams.set("location[directory]", root.path)
      return (revision?: string) =>
        Effect.promise(async () => {
          const response = await handler(
            new Request(url, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ revision }),
            }),
          )
          expect(response.status).toBe(200)
          return (await response.json()).data
        })
    })
    const first = yield* service
    const second = yield* service
    const a = yield* first()
    const b = yield* second()
    expect(a.local).toBe(1)
    expect(b.local).toBe(1)
    const results = yield* Effect.all([first(a.revision), second(b.revision)], { concurrency: 2 })
    expect(results.map((result) => result.status).sort()).toEqual(["applied", "changed"])
    // The other database has no receipt, just like a restart between rename and KV commit.
    const retry = results[0].status === "changed" ? first : second
    const before = yield* Effect.promise(() => Bun.file(target).text())
    const preview = yield* retry()
    expect(preview).toMatchObject({ status: "preview", local: 0, wait: false })
    expect(yield* retry(preview.revision)).toMatchObject({ status: "applied" })
    expect(yield* Effect.promise(() => Bun.file(target).text())).toBe(before)
    expect(yield* retry()).toMatchObject({ status: "done" })
  }),
)

it.live("quota migration is confirmed once, rejects stale revisions and ignores project declarations", () =>
  Effect.gen(function* () {
    const tmp = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("usage-import-")))
    const global = path.join(tmp.path, "settings")
    const project = path.join(tmp.path, "Atlas")
    const file = path.join(global, "opencode-quota-gui/config.jsonc")
    const target = path.join(global, "usage.jsonc")
    const config = {
      percentDisplayMode: "used",
      autoResumeOnQuotaRecovery: true,
      waitForQuotaReset: false,
      requestTimeoutMs: 13500,
      quotaProviders: [
        { id: "atlas", mode: "local-estimate", windows: [{ id: "day", type: "utc-day", requestLimit: 42 }] },
        {
          id: "remote",
          mode: "remote-api",
          format: "quota-v1",
          url: "https://private.example.test/usage",
          apiKeyEnv: "PRIVATE_ENV",
        },
      ],
    }
    yield* Effect.promise(async () => {
      await Bun.write(path.join(project, ".opencode/opencode-quota-gui/config.jsonc"), JSON.stringify(config))
      await Bun.write(
        path.join(global, "opencode.json"),
        JSON.stringify({
          providers: {
            atlas: {
              package: "@opencode/ai/providers/openai-compatible",
              settings: { apiKey: "fixture-atlas" },
              models: { demo: {} },
            },
          },
        }),
      )
    })
    const handler = yield* ServerFetch.make({
      app: { channel: "dev" },
      database: { path: ":memory:" },
      config: { directory: global },
      fs: { filewatcher: false },
      models: { fetch: false },
    })
    const send = (method: string, body?: object) =>
      Effect.promise(async () => {
        const url = new URL("/api/experimental/usage/" + method, "http://opencode.local")
        url.searchParams.set("location[directory]", project)
        const response = await handler(
          new Request(
            url,
            body && {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(body),
            },
          ),
        )
        expect(response.status).toBe(200)
        const text = await response.text()
        expect(text).not.toMatch(/PRIVATE_ENV|private\.example|fixture-atlas/)
        return text
      })
    const migrate = (revision?: string) =>
      send("migration", { revision }).pipe(Effect.map((text) => JSON.parse(text).data))
    expect(yield* migrate()).toEqual({ status: "missing" })
    const inline = path.join(global, "opencode.jsonc")
    const legacy = path.join(global, "opencode-quota/quota-toast.jsonc")
    yield* Effect.promise(() => Bun.write(inline, '{"experimental":{"quotaToast":{"waitForQuotaReset":false}}}'))
    expect(yield* migrate()).toMatchObject({ status: "preview", source: "inline", wait: false })
    yield* Effect.promise(() => Bun.write(legacy, '{"waitForQuotaReset":true,}'))
    expect(yield* migrate()).toMatchObject({ status: "preview", source: "legacy", wait: true })
    const linked = path.dirname(file)
    yield* Effect.promise(() => fs.symlink(path.join(project, ".opencode/opencode-quota-gui"), linked, "dir"))
    expect(yield* migrate()).toEqual({ status: "unavailable" })
    yield* Effect.promise(() => fs.rename(linked, linked + "-ignored"))
    yield* Effect.promise(() => Bun.write(file, "{bad"))
    expect(yield* migrate()).toEqual({ status: "invalid" })
    const original = "// demo\n" + JSON.stringify(config)
    yield* Effect.promise(() => Bun.write(file, original))
    yield* eventually(send("snapshot"), (text) => text.includes('"atlas"'))
    const first = yield* migrate()
    expect(first).toMatchObject({ status: "preview", source: "gui", local: 1, remote: 1, preferences: { used: true } })
    expect(yield* Effect.promise(() => Bun.file(target).exists())).toBe(false)
    expect(JSON.parse(yield* send("snapshot")).data.recovery.resume).toBe(false)
    yield* Effect.promise(() => Bun.write(file, original + "\n"))
    expect(yield* migrate(first.revision)).toEqual({ status: "changed" })
    const second = yield* migrate()
    yield* Effect.promise(() => Bun.write(target, "{ // preserve\n}"))
    expect(yield* migrate(second.revision)).toEqual({ status: "changed" })
    const third = yield* migrate()
    yield* send("privacy", { change: { polling: { intervalMs: 60000 } } })
    expect(yield* migrate(third.revision)).toEqual({ status: "changed" })
    const preview = yield* migrate()
    const results = yield* Effect.all([migrate(preview.revision), migrate(preview.revision)], { concurrency: 2 })
    expect(results.map((item) => item.status).sort()).toEqual(["applied", "done"])
    const after = JSON.parse(yield* send("snapshot")).data
    expect(after.recovery).toMatchObject({ wait: false, resume: true })
    expect(after.privacy.polling).toEqual({ intervalMs: 60000, timeoutMs: 13500 })
    expect(JSON.stringify(after.activity)).toContain('"remaining":42')
    expect(yield* Effect.promise(() => Bun.file(file).text())).toBe(original + "\n")
    expect(yield* Effect.promise(() => Bun.file(target).text())).toContain("// preserve")
    yield* send("recovery", { change: { resume: false } })
    expect(yield* migrate(preview.revision)).toEqual({ status: "done" })
    const receipt = yield* migrate()
    expect(receipt).toMatchObject({ status: "done", revision: preview.revision, preferences: { used: true } })
    expect(receipt).not.toHaveProperty("resume")
    expect(receipt).not.toHaveProperty("remote")
    expect(JSON.parse(yield* send("snapshot")).data.recovery.resume).toBe(false)
  }),
)

it.live("the usage snapshot discovers configured routes without making an inference or exposing settings", () =>
  Effect.gen(function* () {
    const tmp = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("usage-connections-")))
    const providers = Object.fromEntries(
      ["nvidia", "new-api"].map((id) => [
        id,
        { package: "@opencode/ai/providers/openai-compatible", settings: { apiKey: "fixture-private" } },
      ]),
    )
    yield* Effect.promise(() => Bun.write(path.join(tmp.path, "opencode.json"), JSON.stringify({ providers })))
    const serve = ServerFetch.make({
      app: { channel: "dev", version: "2.5.0-codeberth.23" },
      database: { path: ":memory:" },
      config: { directory: tmp.path },
      fs: { filewatcher: false },
      models: { fetch: false },
    })
    const first = yield* serve
    const second = yield* serve
    const other = path.join(tmp.path, "other")
    yield* Effect.promise(() => fs.mkdir(other))
    const decode = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Struct({ data: Snapshot })))
    const read = (handler: typeof first, directory: string) =>
      Effect.promise(async () => {
        const url = new URL("/api/experimental/usage/snapshot", "http://opencode.local")
        url.searchParams.set("location[directory]", directory)
        const response = await handler(new Request(url))
        expect(response.status).toBe(200)
        const text = await response.text()
        expect(text).not.toContain("fixture-private")
        return text
      })
    const ids = (handler: typeof first, directory: string) =>
      eventually(read(handler, directory), (text) => text.includes('"new-api"') && text.includes('"nvidia"')).pipe(
        Effect.map((result) => {
          const rows = decode(result).data.activity
          expect(rows.every((row) => row.requests.length === 0)).toBe(true)
          return rows.map((row) => row.connection.id).sort()
        }),
      )
    const shared = yield* withEnv({ OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector.test" }, () => ids(first, tmp.path))
    const refresh = (connectionID?: string) =>
      Effect.promise(async () => {
        const url = new URL("/api/experimental/usage/refresh", "http://opencode.local")
        url.searchParams.set("location[directory]", tmp.path)
        const response = await first(
          new Request(url, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ connectionID, manual: true }),
          }),
        )
        const text = await response.text()
        expect(text).not.toContain("fixture-private")
        return { status: response.status, text }
      })
    for (const id of [shared[0], undefined]) {
      const result = yield* refresh(id)
      expect(result.status).toBe(200)
      const rows = decode(result.text).data.activity
      expect(rows.map((row) => row.connection.id).sort()).toEqual(shared)
      expect(rows.every((row) => row.requests.length === 0)).toBe(true)
    }
    expect((yield* refresh("https://example.invalid")).status).toBe(400)
    const analysis = (boundaries: number[]) =>
      Effect.promise(async () => {
        const url = new URL("/api/experimental/usage/analysis", "http://opencode.local")
        url.searchParams.set("location[directory]", tmp.path)
        const response = await first(
          new Request(url, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ group: "time", boundaries }),
          }),
        )
        return { status: response.status, body: await response.json() }
      })
    expect(yield* analysis([0, 86400000])).toMatchObject({
      status: 200,
      body: { data: { rows: [{ attempts: 0, reported: null, cacheShare: null }], more: false } },
    })
    expect((yield* analysis([1])).status).toBe(400)
    expect((yield* analysis([10, 1])).body).toMatchObject({ data: null })
    const limit = (directory: string, rpm: number | null) =>
      Effect.promise(async () => {
        const url = new URL("/api/experimental/usage/manualLimit", "http://opencode.local")
        url.searchParams.set("location[directory]", directory)
        const response = await first(
          new Request(url, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ connectionID: shared[0], rpm }),
          }),
        )
        return { status: response.status, body: await response.json() }
      })
    const manual = read(first, tmp.path).pipe(
      Effect.map((text) =>
        decode(text).data.activity.flatMap((row) => row.measurements.filter((item) => item.source === "manual")),
      ),
    )
    expect((yield* limit(tmp.path, 0)).status).toBe(400)
    expect(yield* limit(tmp.path, 17)).toMatchObject({ status: 200, body: { data: true } })
    expect(yield* limit(other, 25)).toMatchObject({ status: 200, body: { data: false } })
    expect(yield* manual).toMatchObject([
      { scope: { id: shared[0] }, limit: 17, used: 0, remaining: 17, window: { type: "rolling", durationMs: 60000 } },
    ])
    expect(yield* limit(tmp.path, null)).toMatchObject({ status: 200, body: { data: true } })
    expect(yield* manual).toEqual([])
    const budget = (limit: number, connectionID = shared[0]) =>
      Effect.promise(async () => {
        const url = new URL("/api/experimental/usage/budget", "http://opencode.local")
        url.searchParams.set("location[directory]", tmp.path)
        const res = await first(
          new Request(url, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ scope: "account", connectionID, period: "month", change: { limit, hard: false } }),
          }),
        )
        return { status: res.status, body: await res.json() }
      })
    expect((yield* budget(-1)).status).toBe(400)
    expect((yield* budget(10, "1".repeat(64))).body).toMatchObject({ data: false })
    expect((yield* budget(10)).body).toMatchObject({ data: true })
    expect(decode(yield* read(first, tmp.path)).data.budgets).toMatchObject([
      { scope: "account", connectionID: shared[0], period: "month", limit: 10, hard: false, used: 0 },
    ])
    expect(decode(yield* read(second, tmp.path)).data.budgets).toBeUndefined()
    const privacy = (change: object, section = "privacy") =>
      Effect.promise(async () => {
        const url = new URL(`/api/experimental/usage/${section}`, "http://opencode.local")
        url.searchParams.set("location[directory]", tmp.path)
        const res = await first(
          new Request(url, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ change }),
          }),
        )
        return { status: res.status, body: await res.json() }
      })
    expect(decode(yield* read(first, tmp.path)).data.recovery).toEqual({ wait: true, resume: false, pending: [] })
    expect((yield* privacy({ resume: "yes" }, "recovery")).status).toBe(400)
    expect((yield* privacy({ cancel: "old" }, "recovery")).status).toBe(400)
    expect((yield* privacy({ resume: true }, "recovery")).body).toMatchObject({ data: true })
    expect((yield* privacy({ wait: false }, "recovery")).body).toMatchObject({ data: true })
    expect(decode(yield* read(first, tmp.path)).data.recovery).toEqual({ wait: false, resume: true, pending: [] })
    expect(decode(yield* read(first, other)).data.recovery?.resume).toBe(false)
    expect(decode(yield* read(second, tmp.path)).data.recovery?.resume).toBe(false)
    expect((yield* privacy({ days: -1 })).status).toBe(400)
    expect((yield* privacy({ metrics: "yes" })).status).toBe(400)
    expect((yield* privacy({ clear: false })).status).toBe(400)
    expect((yield* privacy({ polling: { timeoutMs: 0 } })).status).toBe(400)
    expect((yield* privacy({ polling: { claudeIntervalMs: 59999 } })).status).toBe(400)
    expect((yield* privacy({ polling: { intervalMs: -1 } })).status).toBe(400)
    expect(yield* privacy({ remote: false })).toMatchObject({
      status: 200,
      body: { data: { analytics: true, remote: false, days: 90 } },
    })
    expect((yield* privacy({ analytics: false })).status).toBe(200)
    expect((yield* privacy({ clear: true })).status).toBe(200)
    const result = decode(yield* read(first, tmp.path)).data
    expect(result.privacy).toEqual({ analytics: false, remote: false, days: 90 })
    const polling = { providers: [], intervalMs: 12345, claudeIntervalMs: 60_000, timeoutMs: 900 }
    expect((yield* privacy({ polling })).status).toBe(200)
    expect(decode(yield* read(first, tmp.path)).data.privacy?.polling).toEqual(polling)
    expect(decode(yield* read(second, tmp.path)).data.privacy?.polling).toBeUndefined()
    expect(result.metricsAvailable).toBe(true)
    expect(result).toMatchObject({ contractVersion, serverVersion: "2.5.0-codeberth.23" })
    expect((yield* privacy({ metrics: true })).body).toMatchObject({ data: { metrics: true } })
    expect(decode(yield* read(first, tmp.path)).data.privacy?.metrics).toBe(true)
    expect(decode(yield* read(first, other)).data.privacy?.metrics).toBeUndefined()
    expect((yield* privacy({ metrics: false })).body).toMatchObject({ data: { metrics: false } })
    expect(result.budgets?.[0].limit).toBe(10)
    expect(decode(yield* read(first, other)).data.privacy?.remote).toBe(true)
    expect(decode(yield* read(second, tmp.path)).data.privacy?.analytics).toBe(true)
    expect(yield* ids(first, tmp.path)).toEqual(shared)
    expect((yield* ids(first, other)).some((id) => shared.includes(id))).toBe(false)
    expect((yield* ids(second, tmp.path)).some((id) => shared.includes(id))).toBe(false)
  }),
)

/** Requests a location's usage limits from a server whose UsageLimits answers with `get`. */
const request = (
  get: UsageLimits.Interface["get"],
  endpoint: "limits" | "subscriptions" | "reset" = "limits",
  disable?: { remote: false } | { polling: { providers: string[] } },
) =>
  Effect.gen(function* () {
    const tmp = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("opencode-usage-endpoint-")))
    const global = path.join(tmp.path, "global")
    yield* Effect.promise(() => fs.mkdir(global))
    const handler = yield* ServerFetch.make(
      {
        app: { channel: "dev" },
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
    if (disable) {
      const settings = new URL(url)
      settings.pathname = "/api/experimental/usage/privacy"
      const response = yield* Effect.promise(() =>
        handler(
          new Request(settings, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ change: disable }),
          }),
        ),
      )
      expect(response.status).toBe(200)
    }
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

it.live("turning off remote reads also guards Console access by older clients", () =>
  Effect.gen(function* () {
    for (const change of [{ remote: false as const }, { polling: { providers: ["another"] } }]) {
      const result = yield* request(() => Effect.die("unexpected Console request"), "limits", change)
      expect(result).toMatchObject({ status: 200, body: { data: null } })
    }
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
