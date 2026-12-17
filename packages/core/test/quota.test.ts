import { UsageSubscriptions } from "@opencode/core/usage/subscriptions"
import { GlmQuota } from "@opencode/core/quota/glm"
import { UsageLimits } from "@opencode/schema/usage-limits"
import { expect, test } from "bun:test"
import { Schema } from "effect"

test("regional GLM inventory is read-only and never exports grant IDs or assumes a timezone", async () => {
  const now = Date.parse("2026-12-10T00:00:00Z")
  for (const [region, host] of [
    ["zai", "api.z.ai"],
    ["zhipu", "open.bigmodel.cn"],
  ] as const) {
    const cards = await GlmQuota.list(region, "fixture", now, async (url, init) => {
      expect(url.href).toBe(`https://${host}/api/biz/customer-package-reset/list?targetType=PERSONAL`)
      expect(init.method).toBe("GET")
      expect(init.redirect).toBe("error")
      expect(new Headers(init.headers).get("Authorization")).toBe(region === "zai" ? "Bearer fixture" : "fixture")
      const base = { available: true, grantType: "FREE", expireTime: "2026-12-11T00:00:00Z" }
      return Response.json({
        success: true,
        code: 200,
        data: {
          fiveHourResets: [
            { ...base, recordId: 1 },
            { ...base, recordId: 2, consumed: true },
            { recordId: 4, available: true },
          ],
          weekResets: [{ ...base, recordId: 3, expireTime: "2026-12-11 00:00:00" }],
        },
      })
    })
    expect(JSON.parse(JSON.stringify(cards))).toEqual([
      { window: "five_hour", expiresAt: now + 86400000 },
      { window: "five_hour" },
      { window: "week" },
    ])
    expect(await GlmQuota.list(region, "fixture", now, async () => new Response(null, { status: 401 }))).toBeNull()
  }
})

test("GLM distinguishes an empty personal inventory from errors in HTTP 200 responses", async () => {
  const data = { fiveHourResets: [], weekResets: [] }
  const read = (payload: unknown) => GlmQuota.list("zai", "fixture", 0, async () => Response.json(payload))
  expect(await read({ success: true, code: 0, data })).toEqual([])
  expect(await read({ success: false, code: 200, data })).toBeNull()
  expect(await read({ success: true, code: 401, data })).toBeNull()
  expect(await read({ success: true, code: 200, data: { ...data, targetType: "TEAM" } })).toBeNull()
  expect(await read({ success: true, code: 200, data: { ...data, weekResets: [{}] } })).toBeNull()
})

test("GLM grant labels do not establish price; only explicit instants establish expiry", () => {
  const expiresAt = Date.parse("2026-12-14T00:00:00Z")
  const payload = {
    success: true,
    code: 200,
    data: {
      fiveHourResets: [],
      weekResets: [
        { recordId: 1, available: true, grantType: "GLOBAL", expireTime: "2026-12-14T08:00:00+08:00" },
        { recordId: 2, available: true, grantType: "FREE", expireTime: "2026-12-13T19:00:00-05:00" },
        { recordId: 3, available: true, grantType: "GLOBAL", expireTime: "2026-12-14T08:00:00" },
        { recordId: 4, available: true, grantType: "FREE", expireTime: "2026-12-15Z" },
        { recordId: 5, available: true, expireTime: "2026-12-14T00:00:00Z" },
      ],
    },
  }
  expect(GlmQuota.candidates(payload, "WEEK", expiresAt - 1)).toMatchObject([
    { recordId: 1, expiresAt, free: null },
    { recordId: 2, expiresAt, free: null },
  ])
  expect(GlmQuota.candidates(payload, "WEEK", expiresAt)).toEqual([])
})

test("GLM weekly cards cover both windows; expired, ambiguous and unavailable cards are not candidates", () => {
  const now = Date.parse("2026-12-10T00:00:00Z")
  const base = { available: true, grantType: "GLOBAL", expireTime: "2026-12-14T00:00:00Z" }
  const payload = {
    success: true,
    code: 200,
    data: {
      fiveHourResets: [
        { ...base, recordId: 1 },
        { ...base, recordId: 2, expireTime: "2026-12-10T08:00:00+08:00" },
        { ...base, recordId: 3, expireTime: "2026-12-10 01:00:00" },
      ],
      weekResets: [
        { ...base, recordId: 4, available: false },
        { ...base, recordId: 5, expireTime: "2026-12-13T00:00:00Z" },
      ],
    },
  }
  expect(GlmQuota.candidates(payload, "FIVE_HOUR", now)?.map((item) => item.recordId)).toEqual([1, 5])
  expect(GlmQuota.candidates(payload, "WEEK", now)?.map((item) => item.recordId)).toEqual([5])
  expect(GlmQuota.candidates({}, "WEEK", now)).toBeUndefined()
})

const weekly: UsageLimits.Measurement = {
  resource: "quota",
  scope: { type: "connection", id: "private" },
  window: { type: "rolling", durationMs: 604800000 },
  unit: "percent",
  source: "official",
  state: "known",
  remaining: 0,
  observedAt: 1,
  resetsAt: 100,
}

test("absent inventory differs from zero and ordinary Claude windows remain available", () => {
  const items = [weekly, { ...weekly, resource: "resets", unit: "credits" } satisfies UsageLimits.Measurement]
  expect(UsageSubscriptions.card("openai", [weekly], false).banked).toBeUndefined()
  expect(UsageSubscriptions.card("openai", items, false).banked?.count).toBe(0)
  for (const id of ["anthropic", "claude-agent"]) {
    const card = UsageSubscriptions.card(id, items, false)
    expect(card.banked).toBeUndefined()
    expect(card.windows).toMatchObject([{ remainingPercent: 0, resetsAt: 100, window: "week" }])
  }
})

test("the wire separates cooldown, weekly recovery and partial credit expiry", () => {
  const card = UsageSubscriptions.card(
    "openai",
    [
      { ...weekly, retryAt: 42 },
      {
        ...weekly,
        resource: "resets",
        unit: "credits",
        remaining: 4,
        resetCredits: [{ expiresAt: null }, {}, { expiresAt: 120 }],
      },
    ],
    false,
  )
  const wire = Schema.encodeSync(UsageLimits.Subscription)(card)
  expect(wire).toMatchObject({
    stale: false,
    retryAt: 42,
    windows: [{ remainingPercent: 0, resetsAt: 100 }],
    banked: { count: 4, credits: [{ expiresAt: null }, {}, { expiresAt: 120 }] },
  })
  expect(JSON.stringify(wire)).not.toContain("private")
})
