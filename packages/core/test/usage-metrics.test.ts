import { expect } from "bun:test"
import { UsageMetrics } from "@opencode/core/usage/metrics"
import { UsageLimits } from "@opencode/schema/usage-limits"
import { Effect, Schema } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { it } from "./lib/effect"

const row = (id: string, remaining: number, source = "official", state = "known") => ({
  connection: {
    id: `private-${id}`,
    name: "private-name",
    integrationID: id,
    method: "key",
    active: true,
    needsAuth: false,
  },
  requests: [],
  measurements: [
    {
      source,
      state,
      resource: "quota",
      unit: "percent",
      remaining,
      observedAt: 0,
      scope: { type: "connection", id: "private-id", modelID: "private-model" },
      window: { type: "period", durationMs: 18000000 },
      plan: "private-plan",
    },
  ],
})

const sample = Schema.decodeUnknownSync(UsageLimits.Snapshot)({
  observedAt: 0,
  pools: [],
  activity: [
    row("openai", 80),
    row("openai", 40),
    row("private-provider", 30),
    row("private-api", 0, "custom"),
    row("github-copilot", 0, "official", "stale"),
    row("openai", 0, "manual"),
    {
      ...row("deepseek", 0),
      measurements: [{ ...row("deepseek", 0).measurements[0], unit: "currency", resource: "balance", currency: "USD" }],
    },
  ],
})

it.effect("OTLP only exports opted-in quota gauges with bounded labels, until consent or scope ends", () =>
  Effect.gen(function* () {
    const sent: string[] = []
    const http = HttpClient.make((request) =>
      Effect.sync(() => {
        expect(request.url).toBe("http://collector.test/v1/metrics")
        expect(request.headers["x-collector"]).toBe("test")
        sent.push(request.body._tag === "Uint8Array" ? new TextDecoder().decode(request.body.body) : "")
        return HttpClientResponse.fromWeb(request, new Response(null, { status: 200 }))
      }),
    )
    const options = { endpoint: "http://collector.test/", headers: "x-collector=test" }
    yield* Effect.gen(function* () {
      const a = yield* UsageMetrics.make(http, Effect.succeed(sample), options)
      const b = yield* UsageMetrics.make(http, Effect.succeed(sample), options)
      const disabled = yield* UsageMetrics.make(http, Effect.succeed(sample), {})
      expect(disabled.available).toBe(false)
      yield* disabled.enable(true)
      yield* TestClock.adjust("1 minute")
      expect(sent).toHaveLength(0)
      yield* a.enable(true)
      yield* b.enable(true)
      yield* TestClock.adjust("1 minute")
      expect(sent).toHaveLength(2)
      expect(sent[0]).not.toMatch(/private|instance|collector|session/)
      const data = JSON.parse(sent[0]).resourceMetrics[0].scopeMetrics[0].metrics
      expect(data).toMatchObject([
        {
          name: "opencode.quota.consumed",
          gauge: { dataPoints: [{ asDouble: 0.6 }, { asDouble: 0.7 }, { asDouble: 1 }] },
        },
        { name: "opencode.quota.cache.age", gauge: { dataPoints: Array(5).fill({ asDouble: 120 }) } },
      ])
      expect(data[0].gauge.dataPoints[0].attributes).toEqual([
        { key: "quota.provider", value: { stringValue: "openai" } },
        { key: "quota.window", value: { stringValue: "fiveHour" } },
        { key: "quota.result_type", value: { stringValue: "quota" } },
      ])
      expect(sent[0]).toContain('"other"')
      expect(sent[0]).toContain('"custom"')
      yield* a.enable(false)
      yield* TestClock.adjust("1 minute")
      expect(sent).toHaveLength(3)
      expect(sent[2]).toContain('"asDouble":180')
    }).pipe(Effect.scoped)
    yield* TestClock.adjust("2 minutes")
    expect(sent).toHaveLength(3)
  }),
)

it.effect("revoking consent interrupts an active export and does not flush a final sample", () =>
  Effect.gen(function* () {
    let active = 0
    const http = HttpClient.make(() =>
      Effect.sync(() => active++).pipe(
        Effect.andThen(Effect.never),
        Effect.onInterrupt(() =>
          Effect.sync(() => {
            active--
          }),
        ),
      ),
    )
    const metrics = yield* UsageMetrics.make(http, Effect.succeed(sample), { endpoint: "https://collector.test" })
    yield* metrics.enable(true)
    yield* TestClock.adjust("1 minute")
    expect(active).toBe(1)
    yield* metrics.enable(false)
    expect(active).toBe(0)
    yield* TestClock.adjust("1 minute")
    expect(active).toBe(0)
  }),
)
