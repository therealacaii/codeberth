export * as UsageMetrics from "./metrics.js"

import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Otlp } from "@opencode/util/observability/otlp"
import { Clock, Effect, FiberHandle } from "effect"
import { FetchHttpClient, HttpClient } from "effect/http"
import { OtlpResource, OtlpSerialization } from "effect/observability"

// Only public, fixed provider names may become metric attributes. No connection or model identifiers.
const providers = new Set([
  "openai",
  "claude-agent",
  "anthropic",
  "github-copilot",
  "google-ai-plan",
  "opencode",
  "opencode-go",
  "zai-coding-plan",
  "zhipuai-coding-plan",
  "openrouter",
  "deepseek",
  "moonshotai",
  "minimax",
  "minimax-cn",
  "kilo",
  "nano-gpt",
  "mimo",
  "synthetic",
  "chutes",
  "vercel",
  "nvidia",
  "google",
  "google-vertex",
])

function period(item: UsageLimits.Measurement) {
  if (item.meter === "weekly" || item.meter === "monthly") return item.meter
  const window = item.window
  const hours =
    ("durationMs" in window ? window.durationMs : window.type === "fixed" ? window.end - window.start : 0) / 3_600_000
  if (hours === 1) return "hourly"
  if (hours === 5) return "fiveHour"
  if (hours === 24) return "daily"
  if (hours === 168) return "weekly"
  if (hours >= 28 * 24 && hours <= 31 * 24) return "monthly"
  if (hours === 365 * 24 || hours === 366 * 24) return "yearly"
  return "unknown"
}

function gauges(snapshot: UsageLimits.Snapshot, now: number) {
  const timeUnixNano = `${now}000000`
  const point = (asDouble: number, labels: Record<string, string>) => ({
    asDouble,
    timeUnixNano,
    attributes: OtlpResource.entriesToAttributes(Object.entries(labels)),
  })
  const consumed = new Map<string, ReturnType<typeof point>>()
  const age = new Map<string, ReturnType<typeof point>>()

  for (const row of snapshot.activity) {
    const id = row.connection.providerID ?? row.connection.integrationID
    const shared = snapshot.pools.filter((pool) => pool.connections.includes(row.connection.id))
    for (const item of [...row.measurements, ...shared.flatMap((pool) => pool.measurements)]) {
      if (item.source !== "official" && item.source !== "sdk" && item.source !== "custom" && item.source !== "header")
        continue
      if (item.state !== "known" && item.state !== "stale") continue
      if (item.conflict || item.resource === "access" || item.meter === "modelShare") continue
      const provider = item.source === "custom" ? "custom" : providers.has(id) ? id : "other"
      const seconds = Math.max(0, now - (item.successfulAt ?? item.observedAt)) / 1000
      if (seconds > (age.get(provider)?.asDouble ?? -1))
        age.set(provider, point(seconds, { "quota.provider": provider }))
      if (item.unit !== "percent" || item.remaining === undefined) continue
      if (item.state === "stale" || item.error || (item.freshUntil !== undefined && item.freshUntil <= now)) continue
      const window = period(item)
      const kind = item.resource === "tokens" || item.resource === "requests" ? "rate_limit" : item.resource
      const key = `${provider}:${window}:${kind}`
      const ratio = Math.min(1, Math.max(0, (100 - item.remaining) / 100))
      if (ratio > (consumed.get(key)?.asDouble ?? -1))
        consumed.set(
          key,
          point(ratio, {
            "quota.provider": provider,
            "quota.window": window,
            "quota.result_type": kind,
          }),
        )
    }
  }
  return [
    { name: "opencode.quota.consumed", unit: "1", gauge: { dataPoints: [...consumed.values()] } },
    { name: "opencode.quota.cache.age", unit: "s", gauge: { dataPoints: [...age.values()] } },
  ].filter((metric) => metric.gauge.dataPoints.length)
}

/** Rebuild just the two permitted gauges at collection time. Never flush the process metric registry. */
export const make = Effect.fn("UsageMetrics.make")(function* (
  http: HttpClient.HttpClient,
  read: Effect.Effect<UsageLimits.Snapshot>,
  options: Otlp.Options = {
    endpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
    headers: process.env.OTEL_EXPORTER_OTLP_HEADERS,
  },
) {
  const handle = yield* FiberHandle.make<void, never>()
  const endpoint = options.endpoint?.replace(/\/+$/, "")
  const available = !!endpoint && /^https?:\/\//i.test(endpoint) && URL.canParse(endpoint)
  const send = Effect.gen(function* () {
    const data = yield* read
    const metrics = gauges(data, yield* Clock.currentTimeMillis)
    if (!metrics.length) return
    const serializer = yield* OtlpSerialization.OtlpSerialization
    const body = serializer.metrics({
      resourceMetrics: [
        {
          resource: OtlpResource.make({ serviceName: "opencode" }),
          scopeMetrics: [{ scope: { name: "opencode.quota" }, metrics }],
        },
      ],
    })
    yield* HttpClient.withScope(http).post(`${endpoint}/v1/metrics`, {
      headers: Otlp.parseHeaders(options.headers),
      body,
    })
  }).pipe(
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual", credentials: "omit" }),
    Effect.scoped,
    Effect.timeout("5 seconds"),
    Effect.ignore({ log: false }),
    Effect.catchDefect(() => Effect.void),
  )
  const loop = Effect.sleep("1 minute").pipe(
    Effect.andThen(send),
    Effect.forever,
    Effect.provide(OtlpSerialization.layerJson),
  )
  return {
    available,
    enable: (enabled: boolean) =>
      enabled && available
        ? FiberHandle.run(handle, loop, { onlyIfMissing: true }).pipe(Effect.asVoid)
        : FiberHandle.clear(handle),
  }
})
