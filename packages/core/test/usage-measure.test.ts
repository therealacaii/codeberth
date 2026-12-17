import { expect, test } from "bun:test"
import { UsageMeasure } from "@opencode/core/usage/measure"
import { Integration } from "@opencode/schema/integration"
import { Provider } from "@opencode/schema/provider"
import { Schema } from "effect"

const decode = Schema.decodeUnknownSync(UsageMeasure.Input)
const local = UsageMeasure.minute("route", 0, 100)
const provider = decode({ ...local, source: "official", remaining: 0, limit: 10, used: 10, resetsAt: 300 })

test("Claude and Anthropic keep renewal times without exposing inventory in individual or shared readings", () => {
  const credit = decode({ ...provider, resource: "resets", unit: "credits" })
  const shared = decode({ ...credit, scope: { type: "pool", id: "shared" } })
  const result = UsageMeasure.snapshot(
    ["claude-agent", "anthropic", "openai", "zai-coding-plan"].map((id) => ({
      connection: {
        id,
        name: id,
        providerID: Provider.ID.make(id),
        integrationID: Integration.ID.make(id),
        active: true,
        method: "key",
        needsAuth: false,
      },
      requests: [],
      measurements: [provider, credit, shared],
    })),
    120,
  )
  expect(result.activity.map((row) => row.measurements.map((item) => item.resource))).toEqual([
    ["requests"],
    ["requests"],
    ["requests", "resets"],
    ["requests", "resets"],
  ])
  expect(result.activity.map((row) => row.measurements[0].resetsAt)).toEqual([300, 300, 300, 300])
  expect(result.pools[0].connections).toEqual(["openai", "zai-coding-plan"])
})

test("rejects malformed amounts and intervals without inventing a denominator", () => {
  expect(decode(local)).toEqual(local)
  expect(local.limit).toBeUndefined()
  for (const invalid of [
    { used: -1 },
    { remaining: Infinity },
    { unit: "currency" },
    { unit: "percent", used: 101 },
    { state: "unlimited", limit: 0 },
    { window: { type: "fixed", start: 5, end: 5 } },
  ])
    expect(() => decode({ ...local, ...invalid })).toThrow()
})

test("fresh official reading wins a conflict in the same scope, not across sources with different semantics", () => {
  const header = decode({ ...provider, source: "header", remaining: 3, observedAt: 130 })
  expect(
    UsageMeasure.reconcile(
      [
        header,
        provider,
        local,
        decode({ ...header, unit: "tokens" }),
        decode({ ...header, scope: { type: "pool", id: "shared" } }),
        decode({ ...header, window: { type: "rolling", durationMs: 3600000 } }),
        decode({ ...header, source: "manual" }),
      ],
      150,
    ),
  ).toMatchObject([
    { ...provider, conflict: true },
    local,
    { unit: "tokens" },
    { scope: { type: "pool" } },
    { window: { durationMs: 3600000 } },
    { source: "manual" },
  ])
})

test("expired and failed readings keep their last success including an exhausted zero", () => {
  expect(UsageMeasure.reconcile([provider], 300)[0]).toMatchObject({ remaining: 0, state: "stale" })
  const failed = decode({ ...local, source: "official", state: "denied", error: "auth", observedAt: 160 })
  expect(UsageMeasure.reconcile([provider, failed], 160)[0]).toMatchObject({
    remaining: 0,
    state: "stale",
    error: "auth",
    successfulAt: 100,
    observedAt: 160,
  })
  expect(UsageMeasure.reconcile([failed], 170)[0].state).toBe("denied")
})
