import { expect, test } from "bun:test"
import { AIError, TransportError } from "@opencode/ai/effect"
import { Model } from "@opencode/schema/model"
import { UsageTransport } from "@opencode/core/usage/transport"
import { ClaudeUsage } from "@opencode/core/usage/claude"
import { UsageMeasure } from "@opencode/core/usage/measure"
import { Schema } from "effect"

const now = Date.UTC(2026, 8, 1)
const target = { id: "route", modelID: Model.ID.make("demo") }

test("Chutes daily quota is neither a balance nor an exact request count", () => {
  const headers = {
    "x-chutes-quota-total": "100",
    "x-chutes-quota-used": "92",
    "x-chutes-quota-remaining": "7",
    "x-chutes-rl-user": "inf",
  }
  const vendor = UsageTransport.vendor("chutes", "https://llm.chutes.ai/v1/chat/completions")
  const [row] = UsageTransport.response(target, 200, headers, now, vendor)
  expect(row).toMatchObject({
    unit: "credits",
    limit: 100,
    used: 92,
    remaining: 7,
    roundedRemaining: true,
    window: { type: "period", durationMs: 86400000 },
  })
  expect(row.resetsAt).toBeUndefined()
  expect(row.blocked).toBeUndefined()
  expect(UsageTransport.response(target, 200, headers, now)).toEqual([])
  expect(UsageTransport.response(target, 200, { "x-chutes-quota-remaining": "0" }, now, vendor)).toMatchObject([
    { remaining: 0, state: "known" },
  ])
})

test("Cloudflare REST keeps disjoint policies separate and never labels proxy units", () => {
  const url = "https://api.cloudflare.com/client/v4/accounts/demo/ai/run/text"
  const policy = { "ratelimit-policy": '"private-burst";q=100;w=60' }
  const status = { ratelimit: '"private-default";r=0;t=30' }
  for (const integration of ["cloudflare-workers-ai", "cloudflare-ai-gateway"]) {
    const read = (headers: Record<string, string>, address = url) =>
      UsageTransport.response(target, 200, headers, now, UsageTransport.vendor(integration, address))
    const rows = read({ ...policy, ...status })
    expect(rows).toEqual([...read(policy), ...read(status)])
    expect(rows).toMatchObject([
      { limit: 100, window: { durationMs: 60000 } },
      { remaining: 0, resetsAt: now + 30000, window: { type: "unknown" } },
    ])
    expect(rows[1].limit).toBeUndefined()
    expect(rows[0].remaining).toBeUndefined()
    expect(JSON.stringify(rows)).not.toContain("private-")
    expect(read({ ...policy, ...status }, url.replace("api.cloudflare.com", "gateway.invalid"))).toEqual([])
    expect(read({ ratelimit: '"unknown";r=-3;t=40' })).toEqual([])
  }
})

test("Azure deployment uses minute windows only on the OpenAI resource", () => {
  const headers = { "retry-after-ms": "1250", "x-ratelimit-remaining-tokens": "0", "x-ratelimit-reset-tokens": "30s" }
  const read = (host: string) =>
    UsageTransport.response(
      target,
      429,
      headers,
      now,
      UsageTransport.vendor("azure", `https://${host}/openai/deployments/demo/chat/completions?api-version=2024-10-21`),
    )
  const [issue, row] = read("demo.openai.azure.com")
  expect(issue.retryAt).toBe(now + 1250)
  expect(row).toMatchObject({ remaining: 0, resetsAt: now + 30000, window: { type: "period", durationMs: 60000 } })
  expect(row.limit).toBeUndefined()
  expect(read("demo.openai.azure.com.proxy.invalid")[1].window.type).toBe("unknown")
  expect(read("demo.services.ai.azure.com")[1].window.type).toBe("unknown")
})

test("Fireworks US keeps partial ceilings separate from retry and ignores a gateway", () => {
  const headers = {
    "x-ratelimit-limit-tokens-prompt": "unknown",
    "x-ratelimit-limit-tokens-generated": "0",
    "x-ratelimit-limit-tokens-uncached-prompt": "500",
    "retry-after": "5",
  }
  const read = (host: string) =>
    UsageTransport.response(
      target,
      429,
      headers,
      now,
      UsageTransport.vendor("fireworks-ai", `https://${host}/inference/v1/chat/completions`),
    )
  expect(read("us.api.fireworks.ai")).toMatchObject([
    { error: "limited", retryAt: now + 5000 },
    { resource: "input", meter: "uncachedInput", limit: 500 },
    { resource: "output", limit: 0 },
  ])
  expect(read("api.fireworks.ai.proxy.invalid")).toHaveLength(1)
})

test("Mistral zero RPM is a known ceiling, not a balance or a reset", () => {
  const headers = { "x-ratelimit-limit-req-minute": "0", "retry-after": "9" }
  const vendor = UsageTransport.vendor("mistral", "https://api.mistral.ai/v1/chat/completions")
  const [issue, row] = UsageTransport.response(target, 429, headers, now, vendor)
  expect(issue.retryAt).toBe(now + 9000)
  expect(row).toMatchObject({ resource: "requests", limit: 0, state: "known", window: { durationMs: 60000 } })
  expect(row.remaining).toBeUndefined()
  expect(row.resetsAt).toBeUndefined()
  expect(
    UsageTransport.response(target, 200, headers, now, UsageTransport.vendor("mistral", "https://proxy.invalid/v1/")),
  ).toEqual([])
})

test("Groq distinguishes daily requests from minute tokens only on its own inference route", () => {
  const url = "https://api.groq.com/openai/v1/chat/completions"
  const headers = {
    "x-ratelimit-remaining-requests": "0",
    "x-ratelimit-reset-requests": "2m59.56s",
    "retry-after": "3",
  }
  const read = (id: string, address: string) =>
    UsageTransport.response(target, 429, headers, now, UsageTransport.vendor(id, address))
  const [failure, quota] = read("groq", url)
  expect(failure.retryAt).toBe(now + 3000)
  expect(quota).toMatchObject({
    remaining: 0,
    window: { type: "period", durationMs: 86400000 },
    resetsAt: now + 179560,
  })
  expect(quota.limit).toBeUndefined()
  expect(read("groq", url.replace("groq.com", "groq.com.example.org"))[1].window.type).toBe("unknown")
  expect(read("custom", url)[1].window.type).toBe("unknown")
})

test("Anthropic errors do not infer a retry from the time of full replenishment", () => {
  const headers = {
    "anthropic-ratelimit-input-tokens-limit": "1800",
    "anthropic-ratelimit-input-tokens-remaining": "2000",
    "anthropic-ratelimit-input-tokens-reset": "2026-09-01T00:00:10Z",
  }
  for (const [status, error] of [
    [401, "auth"],
    [403, "permission"],
    [429, "limited"],
    [529, "overloaded"],
  ] as const) {
    const rows = UsageTransport.response(target, status, headers, now)
    expect(rows).toMatchObject([
      { error, retryAt: undefined },
      { limit: 1800, roundedRemaining: true, remaining: 2000, resetsAt: now + 10000 },
    ])
    expect(rows[1].used).toBeUndefined()
    expect(UsageMeasure.reconcile(rows, now + 10000)[1].state).toBe("stale")
  }
  const busy = UsageTransport.response(target, 529, { ...headers, "retry-after": "3" }, now)
  expect(busy[0].retryAt).toBe(now + 3000)
  const updated = UsageTransport.response(
    target,
    200,
    { ...headers, "anthropic-ratelimit-input-tokens-remaining": "1000" },
    now + 11000,
  )
  expect(UsageMeasure.reconcile([busy[1], ...updated], now + 11000)[0].state).toBe("stale")
  const fresh = UsageTransport.response(
    target,
    200,
    { "anthropic-ratelimit-input-tokens-remaining": "1000" },
    now + 12000,
  )
  expect(UsageMeasure.reconcile([busy[1], ...updated, ...fresh], now + 12000)).toMatchObject([
    { state: "known", remaining: 1000, limit: undefined, resetsAt: undefined },
  ])
})

test("Anthropic Priority Tier and standard token buckets refill independently", () => {
  const rows = UsageTransport.response(
    target,
    200,
    {
      "anthropic-ratelimit-requests-remaining": "3",
      "anthropic-ratelimit-tokens-limit": "20000",
      "anthropic-ratelimit-input-tokens-remaining": "9000",
      "anthropic-ratelimit-output-tokens-remaining": "2000",
      "anthropic-priority-input-tokens-remaining": "0",
      "anthropic-priority-input-tokens-reset": "2026-09-01T01:00:08+01:00",
      "anthropic-priority-output-tokens-limit": "4000",
      "anthropic-priority-output-tokens-reset": "unknown",
    },
    now,
  )
  expect(UsageMeasure.reconcile(rows, now + 8000)).toMatchObject([
    { resource: "requests", remaining: 3 },
    { resource: "tokens", limit: 20000, remaining: undefined },
    { resource: "input", remaining: 9000, roundedRemaining: true, state: "known" },
    { resource: "output", remaining: 2000, roundedRemaining: true },
    { resource: "input", tier: "Priority Tier", remaining: 0, resetsAt: now + 8000, state: "stale" },
    { resource: "output", tier: "Priority Tier", limit: 4000, resetsAt: undefined, remaining: undefined },
  ])
  expect(rows[0].roundedRemaining).toBeUndefined()
  expect(rows.every(Schema.is(UsageMeasure.Input))).toBe(true)
})

test("OpenAI project token resets do not expire the other limit or imply a period", () => {
  const rows = UsageTransport.response(
    target,
    200,
    {
      "x-ratelimit-remaining-tokens": "149984",
      "x-ratelimit-reset-tokens": "6m0s",
      "x-ratelimit-limit-project-tokens": "60000",
      "x-ratelimit-remaining-project-tokens": "57000",
      "x-ratelimit-reset-project-tokens": "3s",
    },
    now,
  )
  expect(UsageMeasure.reconcile(rows, now + 3000)).toMatchObject([
    { state: "known", remaining: 149984, resetsAt: now + 360000 },
    {
      state: "stale",
      scope: { type: "project", ...target },
      resource: "tokens",
      window: { type: "unknown" },
      limit: 60000,
      remaining: 57000,
      resetsAt: now + 3000,
    },
  ])
  const partial = UsageTransport.response(
    target,
    200,
    { "x-ratelimit-remaining-project-tokens": "0", "x-ratelimit-limit-project-tokens": "invalid" },
    now + 1,
  )
  const merged = UsageMeasure.reconcile([...partial, ...rows], now + 2)
  expect(merged).toHaveLength(2)
  expect(merged[0]).toMatchObject({ remaining: 0, scope: { type: "project" } })
  expect(merged[0].limit).toBeUndefined()
  expect(merged[0].resetsAt).toBeUndefined()
})

test.each([401, 403, 429, 503])("OpenAI status %i does not extend the project token reset", (status) => {
  const rows = UsageTransport.response(
    target,
    status,
    {
      "retry-after": "5",
      "x-ratelimit-remaining-project-tokens": "0",
      "x-ratelimit-reset-project-tokens": "300ms",
      "x-ratelimit-remaining-tokens": "unknown",
    },
    now,
  )
  const temporary = status === 429 || status === 503
  expect(rows).toHaveLength(2)
  expect(rows[0].retryAt).toBe(temporary ? now + 5000 : undefined)
  expect(UsageMeasure.reconcile(rows, now + 300)).toMatchObject([
    { resource: "access", state: temporary ? "unavailable" : "denied" },
    { resource: "tokens", state: "stale", remaining: 0 },
  ])
})

test("keeps explicitly named quota units and never assumes that an unspecified limit counts requests", () => {
  const rows = UsageTransport.response(
    target,
    200,
    {
      "x-ratelimit-limit": "500",
      "x-ratelimit-limit-requests": "junk",
      "x-ratelimit-remaining-requests": "0",
      "x-ratelimit-reset-requests": "1m2.5s",
      "x-ratelimit-limit-tokens": "5000",
      "x-ratelimit-remaining-tokens": "-1",
      "x-ratelimit-reset-tokens": "225ms",
      "anthropic-ratelimit-input-tokens-remaining": "50",
      "anthropic-ratelimit-input-tokens-reset": "2026-09-01T00:01:00Z",
      "ratelimit-policy": '"daily";q=128;w=86400;qu="requests", "units";q=20',
      ratelimit: '"units";r=2;t=1, "daily";r=7;t=15',
      "x-new-header": "ignore",
    },
    now,
  )
  expect(rows).toMatchObject([
    { resource: "requests", remaining: 0, resetsAt: now + 62500 },
    { resource: "tokens", limit: 5000, resetsAt: now + 225 },
    { resource: "input", unit: "tokens", remaining: 50, resetsAt: now + 60000 },
    {
      resource: "requests",
      limit: 128,
      remaining: 7,
      resetsAt: now + 15000,
      window: { type: "period", durationMs: 86400000 },
    },
  ])
  expect(rows[0].limit).toBeUndefined()
  expect(rows[1].remaining).toBeUndefined()
  expect(rows.every(Schema.is(UsageMeasure.Input))).toBe(true)
  expect(UsageTransport.response(target, 200, { "x-ratelimit-limit": "10" }, now)).toEqual([])
})

test.each([
  [{ "retry-after-ms": "15", "retry-after": "120" }, 15],
  [{ "retry-after": "0" }, 0],
  [{ "retry-after": "1.25" }, 1250],
  [{ "retry-after": new Date(now + 42000).toUTCString() }, 42000],
  [{ "retry-after": new Date(now - 1000).toUTCString() }, 0],
  [{ "retry-after": "-5" }, undefined],
  [{ "retry-after-ms": "1e10" }, undefined],
  [{ "retry-after": "not-a-date" }, undefined],
  [{}, undefined],
] as const)("429 distinguishes a retry hint from a quota reset: %j", (headers, delay) => {
  const [reading] = UsageTransport.response(target, 429, headers, now)
  expect(reading.scope).toEqual({ type: "model", ...target })
  expect(reading.retryAt).toBe(delay === undefined ? undefined : now + delay)
  expect(reading.resetsAt).toBeUndefined()
  expect(reading.error).toBe("limited")
})

test.each([
  [401, "auth"],
  [402, "payment"],
  [403, "permission"],
  [408, "timeout"],
  [500, "unavailable"],
  [503, "overloaded"],
  [504, "timeout"],
  [529, "overloaded"],
] as const)("distinguishes transport status %i", (status, error) => {
  const [row] = UsageTransport.response(target, status, {}, now)
  expect(row.error).toBe(error)
  expect(UsageMeasure.reconcile([row], now + 60_000)[0].state).toBe("stale")
})

test.each([
  ["Timeout", "timeout"],
  ["ECONNRESET", "offline"],
])("classifies %s without a fake response", (code, expected) => {
  const error = new AIError({
    reason: new TransportError({ transport: "http", operation: "request", message: "fixture", code }),
  })
  expect(UsageTransport.failed(target, error, now, false)).toMatchObject([{ source: "local", error: expected }])
})

test("Claude control percentages and stream fractions agree for one window without exposing account details", () => {
  const end = now + 60_000
  const rows = ClaudeUsage.control(
    "one",
    {
      rate_limits_available: true,
      behaviors: { private: "private-behaviors" },
      rate_limits: {
        seven_day: { utilization: 68, resets_at: new Date(end).toISOString() },
        seven_day_opus: { utilization: 100, resets_at: null },
        seven_day_sonnet: { utilization: null, resets_at: null },
        model_scoped: [
          { display_name: "Opus", utilization: 100 },
          { display_name: "private-label", utilization: 0 },
        ],
        extra_usage: { is_enabled: true, utilization: 12.5, used_credits: 938, currency: "USD" },
      },
    },
    now,
  )
  const event = ClaudeUsage.event(
    "one",
    {
      status: "allowed_warning",
      rateLimitType: "seven_day",
      utilization: 0.68,
      resetsAt: end / 1000,
    },
    now,
  )
  expect(event[0]).toMatchObject({ used: 68, remaining: 32, resetsAt: end })
  expect(UsageMeasure.reconcile([...event, ...rows], now)).toMatchObject([
    { source: "official", remaining: 32, resetsAt: end },
    { scope: { type: "group" }, remaining: 0 },
    { scope: { type: "group" }, remaining: 100 },
    { resource: "budget", unit: "percent", remaining: 87.5 },
  ])
  expect(JSON.stringify(rows)).not.toContain("private")
  expect(
    ClaudeUsage.event("one", { status: "rejected", errorCode: "credits_required", resetsAt: end / 1000 }, now),
  ).toMatchObject([{ error: "payment", retryAt: undefined }])
})

test("Claude team overage has a separate reset and cannot identify a shared pool", () => {
  const info = {
    status: "rejected",
    rateLimitType: "overage",
    utilization: 1,
    overageStatus: "rejected",
    limitScope: "group_pool",
    resetsAt: 1900000000,
    overageResetsAt: 1900000400,
    unifiedWindows: { seven_day_sonnet: { utilization: 0.4 } },
  }
  const rows = ClaudeUsage.event("a", info, now)
  expect(rows).toMatchObject([
    { scope: { type: "group", family: "Sonnet" }, remaining: 60 },
    { resource: "budget", window: { type: "unknown" }, remaining: 0, blocked: true },
    { resource: "access", scope: { type: "group" }, retryAt: 1900000400000 },
  ])
  expect(rows[1].scope.id).not.toBe(ClaudeUsage.event("b", info, now)[1].scope.id)
})

test("a new SDK window or a malformed sibling does not erase the known window", () => {
  const rows = UsageTransport.claude(
    "demo",
    {
      status: "rejected",
      resetsAt: 1792833000,
      unifiedWindows: {
        seven_day: { utilization: 0, resetsAt: 1792833000 },
        five_hour: { utilization: 1.5, resetsAt: 1792833000 },
        extra: "new format",
      },
    },
    now,
  )
  expect(rows).toMatchObject([
    { source: "sdk", used: 0, unit: "percent", resetsAt: 1792833000000 },
    { source: "sdk", error: "limited", retryAt: 1792833000000 },
  ])
  expect(UsageTransport.claude("demo", {}, now)).toEqual([])
})
