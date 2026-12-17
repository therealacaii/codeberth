import { describe, expect, test } from "bun:test"
import { OpenCode, type SessionMessageInfo } from "../src/promise"
import { lastAssistantWithUsage, reloadUsage, usageSnapshot, watchUsage, usageIndicator } from "../src/solid/usage"
import { createData } from "../src/solid/data"
import { createRoot } from "solid-js"

const assistant = (id: string, input: number): SessionMessageInfo => ({
  id,
  type: "assistant",
  agent: "build",
  model: { id: "model", providerID: "provider" },
  content: [],
  tokens: { input, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
  time: { created: 0 },
})

describe("lastAssistantWithUsage", () => {
  test("tracks usage across undo and redo boundaries", () => {
    const messages = [assistant("msg_z", 10), assistant("msg_a", 30)]

    expect(lastAssistantWithUsage(messages)?.tokens.input).toBe(30)
    expect(lastAssistantWithUsage(messages, "msg_a")?.tokens.input).toBe(10)
    expect(lastAssistantWithUsage(messages, "msg_missing")).toBeUndefined()
    expect(lastAssistantWithUsage(messages)?.tokens.input).toBe(30)
  })

  test("resets usage at completed compaction until the next assistant reports it", () => {
    const compaction: SessionMessageInfo = {
      id: "msg_compaction",
      type: "compaction",
      status: "completed",
      reason: "manual",
      summary: "Current state",
      time: { created: 0 },
    }

    const messages = [assistant("msg_before", 30), compaction]

    expect(lastAssistantWithUsage(messages)).toBeUndefined()

    messages.push(assistant("msg_after", 5))
    expect(lastAssistantWithUsage(messages)?.tokens.input).toBe(5)
  })
})

const location = { directory: "/project" }
const snapshot = (name: string) => ({
  location,
  data: {
    observedAt: 100,
    pools: [],
    activity: [
      {
        connection: { id: "shared-id", name, method: "key", active: true, needsAuth: false, integrationID: "test" },
        requests: [],
        measurements: [],
      },
    ],
  },
})

test("the official weekly percentage survives disagreement, but expired and conflicting fallback values do not", async () => {
  const value = snapshot("OpenAI")
  const quota = {
    resource: "quota",
    scope: { type: "connection", id: "shared-id" },
    window: { type: "period", durationMs: 604800000 },
    source: "official",
    slot: "primary",
    state: "known",
    unit: "percent",
    remaining: 30,
    observedAt: 100,
    conflict: true,
  }
  for (const [change, expected] of [
    [{}, 30],
    [{ remaining: 0 }, 0],
    [{ state: "stale" }, undefined],
    [{ source: "header" }, undefined],
    [{ source: "sdk", conflict: false }, 30],
  ] as const) {
    const activity = [{ ...value.data.activity[0], measurements: [{ ...quota, ...change }] }]
    const client = OpenCode.make({
      baseUrl: "https://local.invalid",
      fetch: async () => Response.json({ location, data: { ...value.data, activity } }),
    })
    const data = await usageSnapshot(client, location, new AbortController().signal)
    if (!data) throw new Error("Missing quota snapshot")
    expect(usageIndicator(data, data.activity[0]).quota?.remaining).toBe(expected)
  }
})

test("a late response from a previous server generation cannot replace the selected server's data", async () => {
  const pending = Promise.withResolvers<Response>()
  const local = OpenCode.make({ baseUrl: "http://local.invalid", fetch: () => pending.promise })
  const remote = OpenCode.make({
    baseUrl: "https://remote.invalid",
    fetch: async (input, init) => {
      const request = new Request(input, init)
      expect(new URL(request.url).origin).toBe("https://remote.invalid")
      expect(request.headers.has("authorization")).toBe(false)
      return Response.json(snapshot("remote"))
    },
  })
  const previous = new AbortController()
  const old = usageSnapshot(local, location, previous.signal)
  previous.abort()
  const next = await usageSnapshot(remote, location, new AbortController().signal)
  pending.resolve(Response.json(snapshot("local")))
  await expect(old).rejects.toThrow()
  expect(next?.activity[0].connection.name).toBe("remote")
})

test("refresh carries only the chosen connection and location and accepts a missing endpoint", async () => {
  const connectionID = "a".repeat(64)
  const requests: Request[] = []
  const client = OpenCode.make({
    baseUrl: "https://server.invalid",
    fetch: async (input, init) => {
      requests.push(new Request(input, init))
      return new Response(null, { status: 404 })
    },
  })
  const signal = new AbortController().signal
  expect(await usageSnapshot(client, location, signal, { manual: true, connectionID })).toBeNull()
  expect(requests).toHaveLength(1)
  const url = new URL(requests[0].url)
  expect(url.pathname).toBe("/api/experimental/usage/refresh")
  expect(url.searchParams.get("location[directory]")).toBe(location.directory)
  expect(requests[0].method).toBe("POST")
  expect(await requests[0].json()).toEqual({ manual: true, connectionID })
})

test("HTML from a proxy is a read error unless the server returned 404", async () => {
  const read = (status: number) =>
    usageSnapshot(
      OpenCode.make({
        baseUrl: "https://server.invalid",
        fetch: async () => new Response("<html/>", { status, headers: { "content-type": "text/html" } }),
      }),
      location,
      new AbortController().signal,
    )
  expect(await read(404)).toBeNull()
  await expect(read(200)).rejects.toMatchObject({ reason: "UnsupportedContentType" })
})

test("explicit workspaces cannot fall back to local; old, partial and misplaced replies stop after one read", async () => {
  const signal = new AbortController().signal
  for (const response of [
    new Response(null, { status: 404 }),
    Response.json({ location, data: { observedAt: 1, activity: [{}] } }),
    Response.json({ ...snapshot("foreign"), location: { directory: "/other" } }),
    Response.json({ ...snapshot("foreign"), location: { ...location, workspaceID: "other" } }),
    Response.json({ location, data: null }),
  ]) {
    let calls = 0
    const client = OpenCode.make({
      baseUrl: "http://local.invalid",
      fetch: async () => {
        calls++
        return response
      },
    })
    expect(await usageSnapshot(client, { ...location, workspaceID: "wrk_another" }, signal)).toBeNull()
    expect(calls).toBe(0)
    expect(await usageSnapshot(client, location, signal)).toBeNull()
    expect(calls).toBe(1)
  }
})

test("a burst during a snapshot queues one shared read and disposal cancels pending work", async () => {
  const first = Promise.withResolvers<Response>()
  const started = Promise.withResolvers<void>()
  const final = Promise.withResolvers<void>()
  const disposed = Promise.withResolvers<void>()
  const names: string[] = []
  let calls = 0
  const client = OpenCode.make({
    baseUrl: "https://second.invalid",
    fetch: async (input, init) => {
      calls++
      if (calls === 1) {
        started.resolve()
        return first.promise
      }
      if (calls === 2) return Response.json(snapshot("current"))
      const request = new Request(input, init)
      final.resolve()
      return new Promise<Response>((resolve) => {
        request.signal.addEventListener("abort", () => {
          disposed.resolve()
          resolve(Response.json(snapshot("late")))
        })
      })
    },
  })
  const root = createRoot((dispose) => ({
    dispose,
    data: createData({
      api: () => client,
      directory: location.directory,
      event: { on: () => () => {}, listen: () => () => {} },
    }),
  }))
  const ready = Promise.withResolvers<void>()
  const stop = watchUsage(root.data, client, location, (value) => {
    if (value?.activity[0].connection.name === "current") ready.resolve()
  })
  const other = watchUsage(root.data, client, location, (value) => names.push(value?.activity[0].connection.name ?? ""))
  try {
    await started.promise
    for (let i = 0; i < 40; i++) reloadUsage(root.data, client, location)
    first.resolve(Response.json(snapshot("old")))
    await Promise.race([ready.promise, final.promise])
    expect(calls).toBe(2)
    expect(names).toEqual(["current"])
    stop()
    reloadUsage(root.data, client, location)
    await final.promise
    reloadUsage(root.data, client, location)
    other()
    await disposed.promise
    reloadUsage(root.data, client, location)
    expect(calls).toBe(3)
    expect(names).toEqual(["current"])
  } finally {
    stop()
    other()
    root.dispose()
  }
})

test("overlapping clients sharing a directory and Data never reuse one another's feed", async () => {
  const pending = Promise.withResolvers<Response>()
  const first = OpenCode.make({ baseUrl: "https://first.invalid", fetch: () => pending.promise })
  let calls = 0
  const second = OpenCode.make({
    baseUrl: "https://second.invalid",
    fetch: async () => {
      calls++
      const value = snapshot("second")
      return Response.json({
        ...value,
        data: {
          ...value.data,
          pools: [
            {
              id: "pool",
              connections: ["shared-id"],
              measurements: ["Opus", "Sonnet"].map((family, index) => ({
                resource: "quota",
                scope: { type: "group", id: "group", family },
                source: "official",
                window: { type: "unknown" },
                state: "known",
                unit: "percent",
                remaining: index ? 70 : 0,
                observedAt: 100,
              })),
            },
          ],
        },
      })
    },
  })
  const root = createRoot((dispose) => ({
    dispose,
    data: createData({
      api: () => second,
      directory: location.directory,
      event: { on: () => () => {}, listen: () => () => {} },
    }),
  }))
  const previous = Promise.withResolvers<string | undefined>()
  const next = Promise.withResolvers<number | undefined>()
  const names: string[] = []
  const old = watchUsage(root.data, first, location, (value) => previous.resolve(value?.activity[0].connection.name))
  const stop = watchUsage(root.data, second, location, (value) =>
    next.resolve((value && usageIndicator(value, value.activity[0], "claude-sonnet-4").quota?.remaining) || undefined),
  )
  const other = watchUsage(root.data, second, location, (value) => names.push(value?.activity[0].connection.name ?? ""))
  try {
    pending.resolve(Response.json(snapshot("first")))
    expect(await previous.promise).toBe("first")
    expect(await next.promise).toBe(70)
    expect(names).toEqual(["second"])
    expect(calls).toBe(1)
  } finally {
    old()
    stop()
    other()
    root.dispose()
  }
})
