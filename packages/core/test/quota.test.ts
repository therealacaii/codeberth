import { Quota } from "@opencode/core/quota"
import { GlmQuota } from "@opencode/core/quota/glm"
import { UsageLimits } from "@opencode/schema/usage-limits"
import { expect, test } from "bun:test"
import { Schema } from "effect"

const card = { providerId: "openai", cardId: "opaque", errors: [], rows: [] }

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

test("a missing plugin, an empty snapshot, omitted inventory and an explicit zero are different", () => {
  expect(Quota.subscriptions(undefined)).toBeNull()
  expect(Quota.subscriptions({ stale: false, providers: { cards: [] } })).toEqual([])
  const result = Quota.subscriptions({
    stale: true,
    providers: {
      cards: [
        { invalid: true },
        {
          ...card,
          rows: [
            {
              rowId: "credits",
              resultType: "balance",
              quantity: { decimal: "7", unit: { kind: "count", unit: "credit" } },
            },
          ],
        },
        {
          ...card,
          cardId: "second",
          rows: [{ rowId: "saved", resultType: "status", bankedResets: { availableCount: 0, credits: [] } }],
        },
      ],
    },
  })
  expect(result).toHaveLength(2)
  expect(result?.[0]?.banked).toBeUndefined()
  expect(result?.[0]?.windows[0]).toMatchObject({ kind: "balance", quantity: "7", unit: "credit" })
  expect(result?.[1]).toMatchObject({ stale: true, banked: { count: 0 }, windows: [] })
})

test("separates provider cooldown, scheduled recovery and partial banked expiry data on the wire", () => {
  const iso = "2026-12-15T00:00:00Z"
  const result = Quota.subscriptions({
    stale: false,
    providers: {
      cards: [
        {
          ...card,
          accountLabel: "private",
          errors: [{ retryAtMs: 42, message: "private" }],
          rows: [
            {
              rowId: "week",
              resultType: "rate_limit",
              metric: { kind: "window", window: "week" },
              percentUsed: 100,
              resetAtIso: iso,
            },
            {
              rowId: "saved",
              resultType: "status",
              bankedResets: { availableCount: 4, credits: [{ expiresAtIso: null }, {}, { expiresAtIso: iso }] },
            },
          ],
        },
      ],
    },
  })
  expect(Schema.encodeSync(Schema.Array(UsageLimits.Subscription))(result ?? [])).toEqual([
    {
      providerID: "openai",
      cardID: "opaque",
      stale: false,
      retryAt: 42,
      windows: [{ rowID: "week", kind: "rate_limit", window: "week", remainingPercent: 0, resetsAt: Date.parse(iso) }],
      banked: { count: 4, credits: [{ expiresAt: null }, {}, { expiresAt: Date.parse(iso) }] },
    },
  ])
})
