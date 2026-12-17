export * as GlmUsage from "./glm.js"

import { Option, Schema } from "effect"
import type { UsageSource } from "./source.js"
import type { UsageRegistry } from "./registry.js"

export function failure(route: UsageRegistry.Route, code?: string) {
  const provider = route.provider
  if (!provider || provider.id !== String(route.integrationID)) return
  const match = /^(zai|zhipuai)(-coding-plan)?$/.exec(provider.id)
  if (!match) return
  const host = match[1] === "zai" ? "https://api.z.ai" : "https://open.bigmodel.cn"
  const base = route.model?.settings?.baseURL ?? provider.settings?.baseURL
  if (typeof base !== "string" || base.replace(/\/+$/, "") !== `${host}/api/${match[2] ? "coding/" : ""}paas/v4`) return
  if (code === "1113") return "payment"
  if (code === "1305") return "overloaded"
  if (code === "1311" || code === "1309" || code === "1314") return "permission"
}

export const Limit = Schema.Struct({
  type: Schema.String,
  unit: Schema.Int,
  number: Schema.optional(Schema.Int),
  nextResetTime: Schema.optional(Schema.Unknown),
  percentage: Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100 })),
  usage: Schema.optional(Schema.Finite),
  currentValue: Schema.optional(Schema.Finite),
})

const envelope = Schema.decodeUnknownOption(
  Schema.Struct({
    success: Schema.Literal(true),
    code: Schema.Literals([0, 200]),
    data: Schema.Struct({
      targetType: Schema.optional(Schema.Literals(["PERSONAL", "TEAM"])),
      limits: Schema.Array(Schema.Unknown),
    }),
  }),
)
const limit = Schema.decodeUnknownOption(Limit)

export function decode(body: unknown, now = Date.now(), team = false): UsageSource.Metric[] {
  const data = Option.getOrUndefined(envelope(body))?.data
  if (!data || (data.targetType && data.targetType !== (team ? "TEAM" : "PERSONAL"))) return []
  const rows = data.limits
    .flatMap((item) => Option.toArray(limit(item)))
    .filter((row) => row.type === "CREDIT_LIMIT" || row.type === "TOKENS_LIMIT")
  const result: UsageSource.Metric[] = []
  for (const unit of [3, 6]) {
    const matches = rows.filter((row) => row.unit === unit)
    if (matches.length !== 1) continue
    const row = matches[0]
    if (row.number !== undefined && row.number !== (unit === 3 ? 5 : 1)) continue
    const durationMs = unit === 3 ? 18_000_000 : 604_800_000
    const reset = row.nextResetTime
    const credits =
      row.type === "CREDIT_LIMIT" &&
      row.usage !== undefined &&
      row.usage > 0 &&
      row.currentValue !== undefined &&
      row.currentValue >= 0
    const used = credits ? row.currentValue! : row.percentage
    const maximum = credits ? row.usage! : 100
    result.push({
      resource: "quota",
      unit: credits ? "credits" : "percent",
      state: "known",
      window: { type: unit === 3 ? "rolling" : "period", durationMs },
      resetsAt:
        typeof reset === "number" && Number.isSafeInteger(reset) && reset > now && reset <= now + durationMs + 60_000
          ? reset
          : undefined,
      limit: maximum,
      used,
      remaining: Math.max(0, maximum - used),
      blocked: used >= maximum,
    })
  }
  return result
}

function workspace(route: UsageRegistry.Route) {
  const headers = Object.entries(route.model?.headers ?? route.provider?.headers ?? {})
  const org = headers.filter(([name]) => name.toLowerCase() === "bigmodel-organization")
  const project = headers.filter(([name]) => name.toLowerCase() === "bigmodel-project")
  if (!org.length && !project.length) return
  // An incomplete team configuration must never silently select personal usage.
  if (
    org.length !== 1 ||
    project.length !== 1 ||
    !/^org-[\w-]+$/.test(org[0][1]) ||
    !/^proj_[\w-]+$/.test(project[0][1])
  )
    return null
  return { "Bigmodel-Organization": org[0][1], "Bigmodel-Project": project[0][1] }
}

export function source(region: "zai" | "zhipu", team = false): UsageSource.Adapter {
  const host = region === "zai" ? "https://api.z.ai" : "https://open.bigmodel.cn"
  return {
    provider: region === "zai" ? "zai-coding-plan" : "zhipuai-coding-plan",
    packages: ["@opencode/ai/providers/zai-coding-plan/chat"],
    bases: [`${host}/api/coding/paas/v4`],
    auth: "key",
    envPath: "/chat/completions",
    accepts: (route) => (team ? !!workspace(route) : workspace(route) === undefined),
    endpoint: `${host}/api/monitor/usage/quota/limit${team ? "?type=2" : ""}`,
    headers: (key, entry) => ({
      authorization: region === "zai" ? `Bearer ${key}` : key,
      accept: "application/json",
      ...(team ? workspace(entry.route) : undefined),
    }),
    decode: (body, now, connection) =>
      decode(body, now, team).map((row) => (team ? { ...row, scope: { type: "workspace", id: connection.id } } : row)),
  }
}
