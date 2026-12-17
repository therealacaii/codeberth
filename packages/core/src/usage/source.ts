export * as UsageSource from "./source.js"

import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Clock, Effect, Option, Schema, Stream } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { Credential } from "../credential.js"
import { UsageMeasure } from "./measure.js"
import type { UsageRegistry } from "./registry.js"
import { UsageTransport } from "./transport.js"

type Reading = UsageLimits.Measurement
type Failure = NonNullable<Reading["error"]>
type Entry = UsageRegistry.Entry
export type Metric = Omit<Reading, "observedAt" | "successfulAt" | "freshUntil" | "source" | "scope"> & {
  scope?: Reading["scope"]
  reportedAt?: number
}

/** Endpoints and authorization are defined by built-in adapters, never by a model name or an API request. */
export interface Adapter {
  readonly provider: string
  /** Reports renewable windows for this route, not a balance, estimate or user-supplied metric. */
  readonly recovery?: boolean
  readonly integration?: string
  readonly packages: readonly string[]
  readonly bases: readonly string[]
  /** Shared environment keys need a successful inference request on this exact regional path before polling. */
  readonly envPath?: "/chat/completions" | "/messages"
  readonly auth: "key" | readonly string[]
  readonly meter?: Metric["meter"]
  readonly accepts?: (route: UsageRegistry.Route) => boolean
  readonly empty?: (body: unknown) => boolean
  readonly restricted?: boolean
  readonly plan?: string
  readonly endpoint: `https://${string}` | `http://${string}`
  readonly legacy?: { endpoint: `https://${string}`; empty: (body: unknown) => boolean }
  readonly custom?: { id: string; name: string }
  /** Bodyless read operations that require POST, such as NanoGPT's balance lookup. */
  readonly method?: "POST"
  readonly headers?: (token: string, entry: Entry) => Record<string, string>
  readonly query?: (now: number) => Record<string, string>
  readonly decode: (
    body: unknown,
    now: number,
    connection: UsageLimits.Connection,
    account?: string,
  ) => readonly Metric[]
}

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))
// Adapters produce in-memory values, where optional fields can still be undefined.
const metric = Schema.decodeUnknownOption(Schema.toType(UsageMeasure.Input))

export function settingsKey(route: UsageRegistry.Route, custom: boolean) {
  const settings = (route.model ?? route.provider)?.settings
  const pkg = route.model?.package ?? route.provider?.package
  if (
    custom &&
    settings?.authToken !== undefined &&
    (pkg === "@opencode/ai/providers/anthropic-compatible" || pkg === "@opencode/ai/providers/anthropic")
  )
    return settings.apiKey === undefined ? settings.authToken : undefined
  return settings?.apiKey
}

/** A gateway may impersonate a vendor's wire format. It must not inherit that vendor's account endpoint. */
export function accepts(source: Adapter, route: UsageRegistry.Route) {
  const provider = route.provider
  if (!provider || provider.id !== source.provider || route.integrationID !== (source.integration ?? source.provider))
    return false
  if (!source.packages.includes(provider.package)) return false
  if (source.accepts && !source.accepts(route)) return false
  for (const layer of [provider, route.model]) {
    if (!layer) continue
    const settings = layer.settings
    if (settings?.endpoint !== undefined || settings?.gatewayApiKey !== undefined) return false
    const base = settings?.baseURL
    if (base !== undefined && (typeof base !== "string" || !source.bases.includes(base.replace(/\/+$/, ""))))
      return false
    if (Object.keys(layer.headers ?? {}).some((key) => /authorization|api[-_]?key|token|cookie/i.test(key)))
      return false
  }
  const credential = route.credential
  if (source.auth !== "key") return credential?.type === "oauth" && source.auth.includes(credential.methodID)
  return credential ? credential.type === "key" : typeof settingsKey(route, !!source.custom) === "string"
}

export function read(
  http: HttpClient.HttpClient,
  entry: Entry,
  source: Adapter,
  timeoutMs = 10_000,
  current = () => true,
): Effect.Effect<Reading[]> {
  if (!accepts(source, entry.route)) return Effect.succeed([])
  const scope = { type: "connection", id: entry.connection.id } as const
  const failed = (error: Failure, retryAt?: number) =>
    Clock.currentTimeMillis.pipe(
      Effect.map((observedAt): Reading[] => [
        {
          source: source.custom ? "custom" : "official",
          custom: source.custom ? { name: source.custom.name } : undefined,
          resource: "access",
          meter: source.meter,
          plan: source.plan,
          unit: "status",
          scope,
          window: { type: "unknown" },
          state: error === "auth" || error === "permission" ? "denied" : "unavailable",
          observedAt,
          freshUntil: retryAt ?? observedAt + 60_000,
          error,
          retryAt,
        },
      ]),
    )

  function legacy() {
    if (!source.legacy || !current() || new URL(source.legacy.endpoint).origin !== new URL(source.endpoint).origin)
      return failed("unavailable")
    return read(http, entry, { ...source, endpoint: source.legacy.endpoint, legacy: undefined }, timeoutMs)
  }

  return Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis
    const auth = entry.route.credential
    if (entry.connection.needsAuth || (auth?.type === "oauth" && Credential.expiring(auth, now, 0)))
      return yield* failed("auth")
    const token =
      auth?.type === "oauth" ? auth.access : auth?.type === "key" ? auth.key : settingsKey(entry.route, !!source.custom)
    if (typeof token !== "string" || !token) return yield* failed("auth")
    const request = HttpClientRequest.make(source.method ?? "GET")(source.endpoint, {
      headers: source.headers?.(token, entry) ?? { authorization: `Bearer ${token}` },
      urlParams: source.query?.(now),
    })
    const response = yield* HttpClient.withScope(http)
      .execute(request)
      .pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual", credentials: "omit" }))
    if (response.status < 200 || response.status >= 300) {
      const retry = UsageTransport.retryAt(response.headers, yield* Clock.currentTimeMillis)
      if (source.legacy && response.status === 404 && retry === undefined) return yield* legacy()
      return yield* failed(
        source.restricted && response.status === 401
          ? "permission"
          : (UsageTransport.failure(response.status) ?? "unavailable"),
        retry,
      )
    }
    // Bound the decoded body too: Content-Length may be missing or describe compressed bytes.
    const maximum = source.custom ? 256 * 1024 : 1024 * 1024
    let bytes = 0
    const text = yield* response.stream.pipe(
      Stream.takeUntil((chunk) => (bytes += chunk.byteLength) > maximum),
      Stream.decodeText(),
      Stream.mkString,
    )
    if (bytes > maximum) return yield* failed("invalid")
    const json = decode(text)
    if (Option.isNone(json)) return yield* failed("invalid")
    if (source.legacy?.empty(json.value)) {
      const retry = UsageTransport.retryAt(response.headers, yield* Clock.currentTimeMillis)
      return yield* retry === undefined ? legacy() : failed("unavailable", retry)
    }
    if (source.empty?.(json.value)) return []
    const at = yield* Clock.currentTimeMillis
    const account = auth?.metadata?.accountID
    const readings = source
      .decode(json.value, at, entry.connection, typeof account === "string" ? account : undefined)
      .map(
        ({ reportedAt, ...value }): Reading => ({
          ...value,
          scope: value.scope ?? scope,
          source: source.custom ? "custom" : "official",
          custom: value.custom ?? (source.custom ? { name: source.custom.name } : undefined),
          observedAt: reportedAt ?? at,
          successfulAt: value.state === "denied" || value.state === "unavailable" ? undefined : at,
          freshUntil: Math.min(
            at + 300_000,
            value.refill?.at ?? Infinity,
            value.resetsAt ?? Infinity,
            value.window.type === "fixed" ? value.window.end : Infinity,
          ),
        }),
      )
      .flatMap((value) => Option.toArray(metric(value)))
    return readings.length ? readings : yield* failed("invalid")
  }).pipe(
    Effect.scoped,
    Effect.timeoutOrElse({ duration: timeoutMs, orElse: () => failed("timeout") }),
    Effect.catch(() => failed("offline")),
    Effect.catchDefect(() => failed("invalid")),
  )
}
