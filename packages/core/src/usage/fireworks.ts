export * as FireworksUsage from "./fireworks.js"

import { Option, Schema } from "effect"
import type { UsageSource } from "./source.js"

// https://docs.fireworks.ai/api-reference/list-accounts
const accounts = Schema.decodeUnknownOption(
  Schema.Struct({
    accounts: Schema.Array(
      Schema.Struct({ name: Schema.NonEmptyString, suspendState: Schema.optional(Schema.String) }),
    ),
    totalSize: Schema.optional(Schema.Int),
    nextPageToken: Schema.optional(Schema.String),
  }),
)

export const source: UsageSource.Adapter = {
  provider: "fireworks-ai",
  packages: ["@opencode/ai/providers/fireworks"],
  bases: ["https://api.fireworks.ai/inference/v1"],
  auth: "key",
  endpoint: "https://api.fireworks.ai/v1/accounts",
  query: () => ({ pageSize: "2" }),
  restricted: true,
  empty(body) {
    // Drop any previous account status when the list can no longer identify one payer.
    const data = Option.getOrUndefined(accounts(body))
    return !!data && (!!data.nextPageToken || data.accounts.length !== 1 || (data.totalSize ?? 1) !== 1)
  },
  decode(body, _, connection) {
    const data = Option.getOrUndefined(accounts(body))
    if (!data) return []
    // The model's accounts/... prefix identifies its publisher, not the paying account.
    const account = data.accounts[0]
    if (
      data.nextPageToken ||
      data.accounts.length !== 1 ||
      (data.totalSize !== undefined && data.totalSize !== 1) ||
      !/^accounts\/[^/]+$/.test(account.name)
    )
      return []
    const state = account.suspendState
    // The tier and notification thresholds are neither a quota nor a remaining amount.
    if (state !== "UNSUSPENDED" && state !== "CREDIT_DEPLETED" && state !== "MONTHLY_SPEND_LIMIT_EXCEEDED") return []
    return [
      {
        scope: { type: "account", id: connection.id },
        resource: "access",
        unit: "status",
        meter: state === "MONTHLY_SPEND_LIMIT_EXCEEDED" ? "monthly" : undefined,
        state: "known",
        blocked: state !== "UNSUSPENDED",
        window: { type: "instant" },
      },
    ]
  },
}
