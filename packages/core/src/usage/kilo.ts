export * as KiloUsage from "./kilo.js"

import { createHmac } from "node:crypto"
import { Schema } from "effect"
import type { UsageRegistry } from "./registry.js"
import type { UsageSource } from "./source.js"

const response = Schema.is(Schema.Struct({ balance: Schema.Finite, error: Schema.optional(Schema.Null) }))
const header = "x-kilocode-organizationid"

export function balance(route: UsageRegistry.Route, _version: string, scope: string): UsageSource.Adapter {
  const teams = Object.entries(route.model?.headers ?? route.provider?.headers ?? {}).filter(
    ([name]) => name.toLowerCase() === header,
  )
  const team = teams[0]?.[1]
  return {
    provider: "kilo",
    packages: ["@opencode/ai/providers/openai-compatible"],
    bases: ["https://api.kilo.ai/api/gateway"],
    endpoint: "https://api.kilo.ai/api/profile/balance",
    auth: "key",
    accepts: () =>
      typeof route.provider?.settings?.baseURL === "string" &&
      (route.connection?.type !== "env" || route.connection.name === "KILO_API_KEY") &&
      (!teams.length || (teams.length === 1 && /^[a-zA-Z0-9_-]+$/.test(team))),
    headers: (token) => ({ authorization: `Bearer ${token}`, ...(team ? { [header]: team } : {}) }),
    decode(body) {
      if (!response(body)) return []
      return [
        {
          resource: "balance",
          unit: "currency",
          currency: "USD",
          remaining: body.balance,
          state: "known",
          window: { type: "instant" },
          meter: team ? undefined : "account",
          scope: team
            ? {
                type: "pool",
                id: createHmac("sha256", scope)
                  .update(JSON.stringify(["kilo", team]))
                  .digest("hex"),
              }
            : undefined,
        },
      ]
    },
  }
}
