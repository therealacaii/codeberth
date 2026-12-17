export * as BedrockUsage from "./bedrock.js"

import { Schema } from "effect"
import type { UsageRegistry } from "./registry.js"

export const staticCredentials = Schema.is(
  Schema.Struct({
    accessKeyId: Schema.NonEmptyString,
    secretAccessKey: Schema.NonEmptyString,
    sessionToken: Schema.optional(Schema.String),
    region: Schema.optional(Schema.String),
  }),
)

// Mantle and Runtime allocate quotas independently, even for the same model.
export function endpoint(pkg?: string) {
  if (pkg?.startsWith("@opencode/ai/providers/amazon-bedrock/mantle")) return "mantle"
  if (pkg === "@opencode/ai/providers/amazon-bedrock") return "runtime"
}

// Only passed to the location HMAC. Never resolve a profile to inspect its credentials.
export function scope(route: UsageRegistry.Route) {
  const api = endpoint(route.model?.package ?? route.provider?.package)
  if (!api) return []
  const settings = route.model?.settings ?? route.provider?.settings
  const auth = route.credential
  if (auth?.type === "key" || (!auth && settings?.apiKey)) return [api, "bearer"]
  const keys = settings?.credentials
  if (staticCredentials(keys))
    return [api, "static", keys.region, keys.accessKeyId, keys.secretAccessKey, keys.sessionToken]
  const saved = auth?.type === "external" && auth.methodID === "aws-profile" ? auth.metadata?.profile : undefined
  const profile =
    settings?.profile === route.provider?.settings?.profile ? (saved ?? settings?.profile) : settings?.profile
  if (profile) return [api, "profile", profile]
  return [
    api,
    "ambient",
    process.env.AWS_PROFILE,
    process.env.AWS_ACCESS_KEY_ID,
    process.env.AWS_WEB_IDENTITY_TOKEN_FILE,
  ]
}
