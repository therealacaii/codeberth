export * as VercelUsage from "./vercel.js"

import { createHmac } from "node:crypto"
import { Option, Schema } from "effect"
import type { UsageRegistry } from "./registry.js"
import { Model } from "@opencode/schema/model"
import type { UsageSource } from "./source.js"

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))

const claims = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      iss: Schema.String,
      owner: Schema.String.check(Schema.isPattern(/^[a-z0-9-]+$/)),
      owner_id: Schema.String.check(Schema.isPattern(/^team_[a-zA-Z0-9]+$/)),
    }),
  ),
)

// https://vercel.com/docs/oidc/reference — only use the token accepted by /credits.
export function credits(route: UsageRegistry.Route, _version: string, scope: string): UsageSource.Adapter {
  if (
    route.connection?.type !== "env" ||
    route.connection.name !== "VERCEL_OIDC_TOKEN" ||
    route.credential?.type !== "key"
  )
    return source
  const key = route.credential.key
  return {
    ...source,
    decode(...args) {
      const rows = source.decode(...args)
      const payload = /^[\w-]+\.([\w-]+)\.[\w-]+$/.exec(key)?.[1]
      if (!payload || !rows.length) return rows
      const team = Option.getOrUndefined(claims(Buffer.from(payload, "base64url").toString("utf8")))
      if (!team || (team.iss !== "https://oidc.vercel.com" && team.iss !== `https://oidc.vercel.com/${team.owner}`))
        return rows
      const id = createHmac("sha256", scope)
        .update(JSON.stringify(["vercel", team.owner_id]))
        .digest("hex")
      return rows.map((row) => ({ ...row, scope: { type: "pool" as const, id } }))
    },
  }
}

const decode = Schema.decodeUnknownOption(
  Schema.Struct({
    routing: Schema.Struct({
      modelAttempts: Schema.Array(
        Schema.Struct({
          success: Schema.Boolean,
          canonicalSlug: Model.ID.check(Schema.isPattern(/^[\w.-]+\/[\w.:+-]{1,140}$/)),
          providerAttempts: Schema.Array(
            Schema.Struct({
              success: Schema.Boolean,
              credentialType: Schema.String,
              provider: Schema.String.check(Schema.isPattern(/^[\w.-]{1,60}$/)),
            }),
          ),
        }),
      ),
    }),
  }),
)

// Neither marketCost nor gateway.cost is an all-in charge. Keep only the successful route.
export function resolved(metadata: unknown) {
  const attempts = Option.getOrUndefined(decode(metadata))?.routing.modelAttempts.filter((row) => row.success)
  if (attempts?.length !== 1) return
  const successful = attempts[0].providerAttempts.filter((row) => row.success)
  if (successful.length !== 1) return
  const provider = successful[0]
  return {
    routedModelID: attempts[0].canonicalSlug,
    upstream: provider.provider,
    byok: provider.credentialType === "byok" ? true : provider.credentialType === "system" ? false : undefined,
  }
}

function amount(value: unknown) {
  if (typeof value !== "string" || !/^-?\d+(?:\.\d+)?$/.test(value)) return
  const parsed = Number(value)
  if (Number.isFinite(parsed)) return parsed
}

export const source: UsageSource.Adapter = {
  provider: "vercel",
  packages: ["@opencode/ai/providers/vercel-ai-gateway"],
  bases: ["https://ai-gateway.vercel.sh/v1"],
  endpoint: "https://ai-gateway.vercel.sh/v1/credits",
  auth: "key",
  accepts: (route) =>
    route.connection?.type !== "env" || ["AI_GATEWAY_API_KEY", "VERCEL_OIDC_TOKEN"].includes(route.connection.name),
  decode(body) {
    if (!object(body) || body.error) return []
    const rows: UsageSource.Metric[] = []
    const money = { unit: "currency", currency: "USD", state: "known" } as const
    const balance = amount(body.balance)
    if (balance !== undefined)
      rows.push({ ...money, resource: "balance", meter: "account", remaining: balance, window: { type: "instant" } })
    const used = amount(body.total_used)
    if (used !== undefined && used >= 0)
      rows.push({ ...money, resource: "spend", meter: "account", used, window: { type: "lifetime" } })
    const pass = body.token_pass
    if (!object(pass)) return rows
    const remaining = amount(pass.remaining)
    if (pass.remaining !== null && (remaining === undefined || remaining < 0)) return rows
    const timestamp =
      typeof pass.resets_at === "string" && /(Z|[+-]\d\d:\d\d)$/.test(pass.resets_at) ? Date.parse(pass.resets_at) : NaN
    // A pass can be prorated. A zero balance does not say whether this key can fall back.
    rows.push({
      ...money,
      resource: "budget",
      plan: "Vercel Token Pass",
      meter: "monthly",
      state: remaining === undefined ? "unknown" : "known",
      remaining,
      window: { type: "unknown" },
      resetsAt: timestamp > 0 ? timestamp : undefined,
    })
    return rows
  },
}
