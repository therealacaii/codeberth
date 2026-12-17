import { expect, test } from "bun:test"
import { GlmUsage } from "@opencode/core/usage/glm"
import { UsageRemote } from "@opencode/core/usage/remote"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { apiEntry, usageApi } from "./fixture/usage-api"
import { it } from "./lib/effect"

const regions = [
  ["zai", "https://api.z.ai"],
  ["zhipuai", "https://open.bigmodel.cn"],
] as const
const weekly = { type: "TOKENS_LIMIT", unit: 6, percentage: 25 }
const payload = (...limits: unknown[]) => ({ success: true, code: 200, data: { targetType: "PERSONAL", limits } })
const login = Effect.fn(function* (name: string, host: string, key: string, plan = true) {
  const entry = yield* apiEntry(plan ? `${name}-coding-plan` : name, key, `${host}/api/${plan ? "coding/" : ""}paas/v4`)
  const identify = yield* UsageRegistry.Identity
  const route = {
    ...entry.route,
    provider: { ...entry.route.provider!, package: `@opencode/ai/providers/${plan ? "zai-coding-plan" : "zai"}/chat` },
  }
  return { route, connection: { ...entry.connection, ...identify(route) } }
})

const rolling = { type: "CREDIT_LIMIT", unit: 3, usage: 1000, currentValue: 999, percentage: 100 }

for (const [name, host] of regions) {
  it.effect(`${name} binds Team quotas to the exact organization and project`, () => {
    const calls: string[] = []
    const replies = [
      Response.json({
        success: true,
        code: 200,
        data: {
          level: "pro",
          limits: [
            { type: "CREDIT_LIMIT", unit: 3, number: 5, percentage: 17, nextResetTime: 1796362675196 },
            { type: "CREDIT_LIMIT", unit: 6, number: 1, percentage: 24, nextResetTime: 1796439568983 },
          ],
        },
      }),
      Response.json(payload(weekly)),
      new Response(null, { status: 403 }),
    ]
    return Effect.gen(function* () {
      yield* TestClock.setTime(1796360000000)
      const remote = yield* UsageRemote.Service
      const identify = yield* UsageRegistry.Identity
      const entry = yield* login(name, host, "demo")
      const team = (project: string, org = "org-private") => {
        const route = {
          ...entry.route,
          provider: { ...entry.route.provider, headers: { "Bigmodel-Organization": org, "bigmodel-project": project } },
        }
        return { route, connection: { ...entry.connection, ...identify(route) } }
      }
      const first = team("proj_private")
      const others = [entry, team("proj_other"), team("proj_private", "org-other")]
      expect(new Set([first, ...others].map((item) => item.connection.id)).size).toBe(4)
      expect(yield* remote.refresh([team("invalid"), team("proj_private", "")], true)).toBe(false)
      yield* remote.refresh([first], false)
      expect((yield* remote.cached(others)).size).toBe(0)
      const read = remote.cached([first]).pipe(Effect.map((cache) => cache.get(first.connection.id)!))
      expect(yield* read).toMatchObject([
        { scope: { type: "workspace" }, remaining: 83, resetsAt: 1796362675196 },
        { remaining: 76, resetsAt: 1796439568983 },
      ])
      expect(JSON.stringify(yield* read)).not.toContain("private")
      expect(yield* remote.refresh([first], false)).toBe(false)
      for (const error of ["invalid", "permission"] as const) {
        yield* remote.refresh([first], true)
        expect((yield* read)[0].error).toBe(error)
      }
      expect(calls).toEqual(Array(3).fill(`${host}/api/monitor/usage/quota/limit?type=2`))
    }).pipe(
      Effect.provide(
        usageApi((url, auth, headers) => {
          calls.push(url)
          expect(auth).toBe(name === "zai" ? "Bearer demo" : "demo")
          expect(headers["bigmodel-organization"]).toBe("org-private")
          expect(headers["bigmodel-project"]).toBe("proj_private")
          return replies.shift()!
        }),
      ),
    )
  })
  it.effect(`${name} retains last good GLM readings on denial and respects retry deadlines`, () => {
    const replies = [
      Response.json(payload(weekly)),
      new Response(null, { status: 401 }),
      Response.json({ success: false, code: 200 }),
      new Response(null, { status: 429, headers: { "retry-after": "8" } }),
      Response.json(payload(rolling)),
    ]
    return Effect.gen(function* () {
      const remote = yield* UsageRemote.Service
      const entry = yield* login(name, host, "demo")
      const refresh = remote.refresh([entry], true)
      const read = remote.cached([entry]).pipe(Effect.map((cache) => cache.get(entry.connection.id)!))
      yield* refresh
      for (const error of ["auth", "invalid", "limited"]) {
        yield* refresh
        expect(yield* read).toMatchObject([{ error }, { state: "stale", remaining: 75 }])
      }
      expect(yield* refresh).toBe(false)
      yield* TestClock.adjust(8000)
      yield* refresh
      expect(yield* read).toMatchObject([{ remaining: 1, state: "known" }])
    }).pipe(Effect.provide(usageApi(() => replies.shift()!)))
  })
}

test("GLM credits override rounded percentages while legacy tokens stay percentages", () => {
  expect(GlmUsage.decode(payload({ ...rolling, number: 2 }))).toEqual([])
  for (const nextResetTime of [1796362675, 1796462675196, null]) {
    expect(GlmUsage.decode(payload({ ...rolling, nextResetTime }), 1796360000000)[0].resetsAt).toBeUndefined()
  }
  expect(GlmUsage.decode(payload(rolling, weekly))).toMatchObject([
    { window: { type: "rolling", durationMs: 18000000 }, unit: "credits", remaining: 1, blocked: false },
    { window: { type: "period", durationMs: 604800000 }, unit: "percent", remaining: 75 },
  ])
  expect(GlmUsage.decode(payload({ ...rolling, currentValue: 1000 }, weekly, weekly))).toMatchObject([
    { remaining: 0, blocked: true },
  ])
  const partial = GlmUsage.decode(
    payload({ ...weekly, percentage: 101 }, { ...rolling, usage: undefined, percentage: 0 }),
  )
  expect(partial).toMatchObject([{ remaining: 100, unit: "percent" }])
  expect(partial[0].resetsAt).toBeUndefined()
  expect(GlmUsage.decode({ ...payload(rolling), success: false })).toEqual([])
  expect(GlmUsage.decode({ ...payload(rolling), data: { targetType: "TEAM", limits: [rolling] } })).toEqual([])
})

it.effect("GLM isolates rotated keys even when the same secret is configured in both regions", () => {
  const layer = usageApi((url, auth) =>
    Response.json(
      payload({
        ...weekly,
        percentage: (url.startsWith("https://api.z.ai/") ? 10 : 20) + (auth.endsWith("new") ? 1 : 0),
      }),
    ),
  )
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    const entries: UsageRegistry.Entry[] = []
    for (const [name, host] of regions) {
      entries.push(yield* login(name, host, "old"), yield* login(name, host, "new"))
      const other = regions.find((r) => r[1] !== host)!
      expect(yield* remote.refresh([yield* login(name, other[1], "old")], true)).toBe(false)
    }
    yield* remote.refresh(entries, false)
    const cache = yield* remote.cached(entries)
    expect(entries.map((entry) => cache.get(entry.connection.id)?.[0].remaining)).toEqual([90, 89, 80, 79])
    expect(yield* remote.refresh(entries, false)).toBe(false)
  }).pipe(Effect.provide(layer))
})

it.effect("GLM reads only personal plan limits on the selected regional host", () => {
  const calls: string[][] = []
  const layer = usageApi((url, auth) => {
    calls.push([url, auth])
    return Response.json(payload(weekly))
  })
  return Effect.gen(function* () {
    const remote = yield* UsageRemote.Service
    for (const [name, host] of regions) {
      const target = yield* login(name, host, name)
      const env: UsageRegistry.Entry = {
        connection: { ...target.connection, method: "env" },
        route: { ...target.route, connection: { type: "env", name: "ZHIPU_API_KEY" } },
      }
      expect(
        yield* remote.refresh(
          [env, yield* login(name, host, "standard", false), yield* login(name, "https://proxy.invalid", "proxy")],
          true,
        ),
      ).toBe(false)
      const identify = yield* UsageRegistry.Identity
      const regional = { ...env, connection: { ...env.connection, ...identify(env.route) } }
      remote.prepareRegion(env.route, `${host}/api/coding/paas/v4/chat/completions`, {
        authorization: `Bearer ${name}`,
      })?.()
      expect(yield* remote.refresh([regional], true)).toBe(true)
      expect(calls.pop()?.[0]).toBe(`${host}/api/monitor/usage/quota/limit`)
      yield* remote.refresh([target], false)
      expect((yield* remote.cached([target])).get(target.connection.id)).toMatchObject([{ remaining: 75 }])
    }
    expect(calls).toEqual([
      ["https://api.z.ai/api/monitor/usage/quota/limit", "Bearer zai"],
      ["https://open.bigmodel.cn/api/monitor/usage/quota/limit", "zhipuai"],
    ])
  }).pipe(Effect.provide(layer))
})
