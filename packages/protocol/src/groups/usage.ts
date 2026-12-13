import { Location } from "@opencode/schema/location"
import { UsageLimits } from "@opencode/schema/usage-limits"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"
import { ServiceUnavailableError } from "../errors.js"
import { LocationQuery, locationQueryOpenApi } from "./location.js"

export const UsageGroup = HttpApiGroup.make("server.usage")
  .add(
    HttpApiEndpoint.post("usage.glmInventory", "/api/experimental/usage/glmInventory", {
      query: LocationQuery,
      payload: UsageLimits.GlmInventory,
      success: Location.response(Schema.NullOr(Schema.Array(UsageLimits.GlmCard))),
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.usage.glmInventory",
          summary: "Read GLM Coding Plan reset cards",
          description:
            "Read the active regional account's cards without redeeming them. Experimental: may change without compatibility guarantees.",
        }),
      ),
    HttpApiEndpoint.post("usage.strategies", "/api/experimental/usage/strategies", {
      query: LocationQuery,
      payload: UsageLimits.StrategyInput,
      success: Location.response(Schema.NullOr(Schema.Array(UsageLimits.StrategySetting))),
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.usage.strategies",
          summary: "Read or change subscription strategies",
          description:
            "Change one switch or pass null to inherit. Experimental: may change without compatibility guarantees.",
        }),
      ),
    HttpApiEndpoint.post("usage.reset", "/api/experimental/usage/reset", {
      query: LocationQuery,
      payload: UsageLimits.ResetAction,
      success: Location.response(UsageLimits.ResetStatus),
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.usage.reset",
          summary: "Review, confirm or reconcile a saved Codex or GLM reset",
          description:
            "Only confirm can consume a saved reset. Experimental: may change without compatibility guarantees.",
        }),
      ),
    HttpApiEndpoint.get("usage.subscriptions", "/api/experimental/usage/subscriptions", {
      query: LocationQuery,
      success: Location.response(Schema.NullOr(Schema.Array(UsageLimits.Subscription))),
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.usage.subscriptions",
          summary: "Read subscription windows and saved resets",
          description:
            "Read Quota GUI measurements, or null when unavailable. Experimental: may change without compatibility guarantees.",
        }),
      ),
    HttpApiEndpoint.get("usage.limits", "/api/experimental/usage/limits", {
      query: LocationQuery,
      success: Location.response(Schema.NullOr(UsageLimits.Info)),
      error: ServiceUnavailableError,
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.usage.limits",
          summary: "Get usage limits",
          description:
            "Return the OpenCode Go allowance and Console budgets of the OpenCode Console workspace the location is signed in to, or null when it isn't signed in.",
        }),
      ),
  )
  .annotateMerge(
    OpenApi.annotations({
      title: "usage",
      description: "Experimental usage limit routes.",
    }),
  )
