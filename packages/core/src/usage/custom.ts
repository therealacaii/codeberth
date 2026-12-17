export * as CustomUsage from "./custom.js"

import { createHmac } from "node:crypto"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { Context, Effect, Layer, Option, Schema } from "effect"
import { Global } from "@opencode/util/global"
import { makeGlobalNode } from "@opencode/util/effect/app-node"
import { parse, type ParseError } from "jsonc-parser"
import type { UsageRegistry } from "./registry.js"
import { UsageSource } from "./source.js"
import { OpenRouterUsage } from "./openrouter.js"
import { CustomMapping } from "./custom-mapping.js"
import type { UsageHistory } from "./history.js"
import type { UsageLimits } from "@opencode/schema/usage-limits"

const common = {
  id: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/)),
  providerId: Schema.String.check(Schema.isPattern(/^[a-z0-9][a-z0-9._-]*$/)),
  label: Schema.NonEmptyString.check(Schema.isMaxLength(80)),
  modelIds: Schema.optional(Schema.NonEmptyArray(Schema.NonEmptyString).check(Schema.isMaxLength(500))),
}

export class Settings extends Context.Service<
  Settings,
  {
    current: () => ReturnType<typeof definitions>
    reload: Effect.Effect<void>
  }
>()("@opencode/CustomUsage.Settings") {}

export const settings = makeGlobalNode({
  service: Settings,
  deps: [Global.node],
  layer: Layer.effect(
    Settings,
    Effect.gen(function* () {
      const global = yield* Global.Service
      let rows = yield* load(global.config)
      return Settings.of({
        current: () => rows,
        reload: load(global.config).pipe(
          Effect.map((next) => {
            rows = next
          }),
        ),
      })
    }),
  ),
})
const positive = Schema.Int.check(Schema.isGreaterThan(0))
const local = Schema.Struct({
  ...common,
  mode: Schema.Literal("local-estimate"),
  windows: Schema.Array(
    Schema.Struct({
      id: common.id,
      label: Schema.optional(common.label),
      type: Schema.Literals(["utc-day", "rolling"]),
      durationMinutes: Schema.optional(positive.check(Schema.isLessThanOrEqualTo(366 * 1440))),
      requestLimit: positive.check(Schema.isLessThanOrEqualTo(1_000_000_000)),
      usdBudget: Schema.optional(Schema.Finite.check(Schema.isGreaterThan(0))),
    }),
  ).check(Schema.isMinLength(1), Schema.isMaxLength(16)),
  pricingModelMap: Schema.optional(Schema.Record(Schema.String, Schema.NonEmptyString)),
})
const remote = Schema.Struct({
  ...common,
  mode: Schema.Literal("remote-api"),
  url: Schema.NonEmptyString,
  format: Schema.Literals(["quota-v1", "accounting-v1", "openrouter-key-v1", "json-v1"]),
  adapter: Schema.optional(CustomMapping.Adapter),
  apiKeyEnv: Schema.optional(Schema.String.check(Schema.isPattern(/^[A-Z_][A-Z0-9_]*$/))),
})
const definition = Schema.Union([remote, local])
const decode = Schema.decodeUnknownOption(definition)
const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const text = (value: unknown, max = 160) =>
  typeof value === "string" && value.trim() && [...value].length <= max && !/[\p{Cc}\p{Bidi_Control}]/u.test(value)
    ? value.trim()
    : undefined

export function definitions(input: string) {
  const errors: ParseError[] = []
  const config: unknown = parse(input, errors, { allowTrailingComma: true })
  if (errors.length || !object(config) || !Array.isArray(config.quotaProviders)) return []
  return validate(config.quotaProviders)
}

export function validate(input: readonly unknown[]) {
  const rows = input.flatMap((row) => Option.toArray(decode(row, { onExcessProperty: "error" })))
  return rows.filter(
    (row) =>
      text(row.label, 80) &&
      (row.mode === "local-estimate"
        ? row.windows.every(
            (w) => (!w.label || text(w.label, 80)) && (w.type === "rolling") === (w.durationMinutes !== undefined),
          ) && new Set(row.windows.map((w) => w.id)).size === row.windows.length
        : (row.format === "json-v1") === !!row.adapter) &&
      !rows.some(
        (other) =>
          other !== row &&
          (row.id === other.id ||
            (row.providerId === other.providerId &&
              (!row.modelIds || !other.modelIds || row.modelIds.some((id) => other.modelIds?.includes(id))))),
      ),
  )
}

// Only the global file may authorize destinations. Never expand project variables here.
export function load(directory: string) {
  return Effect.tryPromise(() => readFile(path.join(directory, "usage.jsonc"), "utf8")).pipe(
    Effect.map(definitions),
    Effect.orElseSucceed(() => []),
    Effect.catchDefect(() => Effect.succeed([])),
  )
}

export function adapters(
  rows: readonly (typeof definition.Type)[],
  entry: UsageRegistry.Entry,
  scope: string,
  env: NodeJS.ProcessEnv = process.env,
) {
  const route = entry.route
  const provider = route.provider
  if (!provider || (route.credential && route.credential.type !== "key")) return []
  const base = (route.model ?? provider).settings?.baseURL
  const key = route.credential?.key ?? UsageSource.settingsKey(route, true)
  if (typeof base !== "string" || !URL.canParse(base) || typeof key !== "string" || !key) return []
  return rows.flatMap<UsageSource.Adapter>((row) => {
    if (
      row.mode !== "remote-api" ||
      row.providerId !== provider.id ||
      !URL.canParse(row.url) ||
      /[?#\\\s]/.test(row.url)
    )
      return []
    // Project settings may change the API origin. A saved key is bound to the
    // global provider identity; a settings key needs an explicit global binding.
    if (!row.apiKeyEnv && (!route.credential || route.integrationID !== String(provider.id))) return []
    if (
      row.modelIds &&
      entry.connection.modelIDs &&
      !entry.connection.modelIDs.some((id) => row.modelIds?.includes(id))
    )
      return []
    const url = new URL(row.url)
    if (url.username || url.password || !row.url.startsWith(`${url.protocol}//`)) return []
    if (
      url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
      return []
    // Cross-origin access requires an explicit global environment binding to this exact key.
    if (row.apiKeyEnv ? env[row.apiKeyEnv] !== key : new URL(base).origin !== url.origin) return []
    const id = createHmac("sha256", scope)
      .update(JSON.stringify([row, key]))
      .digest("hex")
    return [
      {
        provider: provider.id,
        integration: route.integrationID,
        packages: [provider.package],
        bases: [base.replace(/\/$/, "")],
        endpoint: url.href as `https://${string}` | `http://${string}`,
        auth: "key",
        custom: { id, name: row.label },
        decode(body, now, connection) {
          if (row.format === "openrouter-key-v1") return OpenRouterUsage.key.decode(body, now, connection)
          if (row.adapter) return CustomMapping.read(row.adapter, body, row.label, key)
          if (!object(body) || body.version !== "quota-v1" || !Array.isArray(body.entries) || body.entries.length > 100)
            return []
          const result: UsageSource.Metric[] = []
          for (const item of body.entries) {
            if (
              !object(item) ||
              !text(item.name, 80) ||
              typeof item.resultType !== "string" ||
              !["quota", "rate_limit", "usage", "spend", "budget", "balance", "status"].includes(item.resultType)
            )
              continue
            const name = text([row.label, item.name, text(item.label, 80)].filter(Boolean).join(" · "))
            if (!name || name.includes(key)) continue
            const resource =
              item.resultType === "budget" || item.resultType === "balance" || item.resultType === "spend"
                ? item.resultType
                : "quota"
            const reset = item.resetTimeIso
            const resetsAt = CustomMapping.iso(reset)
            const reportedAt = CustomMapping.iso(item.observedAtIso)
            if (
              (reset !== undefined && resetsAt === undefined) ||
              (item.observedAtIso !== undefined && reportedAt === undefined)
            )
              continue
            const common = { resource, state: "known", window: { type: "unknown" }, resetsAt, reportedAt } as const
            if (
              item.kind === "percent" &&
              ["quota", "rate_limit", "budget"].includes(item.resultType) &&
              typeof item.percentRemaining === "number" &&
              item.percentRemaining >= 0 &&
              item.percentRemaining <= 100
            ) {
              result.push({ ...common, custom: { name }, unit: "percent", remaining: item.percentRemaining })
            }
            const display = text(item.value)
            if (item.kind === "value" && display && !display.includes(key))
              result.push({ ...common, custom: { name, display }, unit: "status" })
          }
          return result
        },
      },
    ]
  })
}

export const estimates = Effect.fn(function* (
  rows: readonly (typeof definition.Type)[],
  entry: UsageRegistry.Entry,
  now: number,
  history: UsageHistory.Service["Service"],
) {
  const result: UsageLimits.Measurement[] = []
  const connection = entry.connection
  for (const row of rows) {
    if (row.mode !== "local-estimate" || row.providerId !== connection.providerID) continue
    if (row.modelIds && connection.modelIDs && !connection.modelIDs.some((id) => row.modelIds?.includes(id))) continue
    for (const w of row.windows) {
      const duration = (w.durationMinutes ?? 1440) * 60000
      const rolling = w.type === "rolling"
      const start = rolling ? now - duration + 1 : Math.floor(now / duration) * duration
      const end = start + duration
      const totals = yield* history.totals(start, now + 1, connection.id, row.modelIds)
      const name = `${row.label} · ${w.label ?? w.id}`
      const base = {
        source: "estimate",
        scope: { type: "connection", id: connection.id },
        custom: { name },
        observedAt: now,
        successfulAt: now,
        window: rolling ? { type: "rolling" as const, durationMs: duration } : { type: "fixed" as const, start, end },
        freshUntil: rolling ? (totals?.first ?? now) + duration : end,
        resetsAt: rolling ? undefined : end,
      } as const
      const used = totals?.attempts ?? 0
      result.push({
        ...base,
        resource: "requests",
        unit: "requests",
        state: "known",
        limit: w.requestLimit,
        used,
        remaining: Math.max(0, w.requestLimit - used),
      })
      if (w.usdBudget !== undefined) {
        const usd = totals?.unpriced ? undefined : (totals?.usd ?? 0)
        result.push({
          ...base,
          resource: "budget",
          unit: "currency",
          currency: "USD",
          state: usd === undefined ? "unknown" : "known",
          limit: w.usdBudget,
          used: usd,
          remaining: usd === undefined ? undefined : w.usdBudget - usd,
        })
      }
    }
  }
  return result
})
