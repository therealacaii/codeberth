export * as SessionError from "./session-error.js"

import { Schema } from "effect"
import { NonNegativeInt, optional } from "./schema.js"

export interface Error extends Schema.Schema.Type<typeof Error> {}
export const Error = Schema.Struct({
  type: Schema.String,
  message: Schema.String,
  status: Schema.Int.check(Schema.isBetween({ minimum: 100, maximum: 599 })).pipe(optional),
  response: Schema.Struct({ body: Schema.String }).pipe(optional),
  /** How long the provider asked to wait before trying again, counted from when the failure was recorded. */
  retryAfterMs: NonNegativeInt.pipe(optional),
}).annotate({ identifier: "Session.StructuredError" })

export function canResumeAfterFailure(error: Error | undefined) {
  if (!error) return true
  if (error.status === 402 || error.status === 429) return false
  if (error.type === "usage.budget" || error.type === "provider.quota" || error.type.endsWith("-limit")) return false

  // Some OpenAI-compatible endpoints return a generic 403 with the quota code only in the body.
  const limited = /\b(?:insufficient_quota|quota[_ -](?:exceeded|exhausted)|(?:usage|rate|spending|credit)[_ -]limit|insufficient[_ -](?:credits|balance)|HTTP (?:402|429))\b/i

  return !limited.test(error.message) && !limited.test(error.response?.body ?? "")
}
