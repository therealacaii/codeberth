import { Location } from "@opencode/schema/location"
import { UsageLimits } from "@opencode/schema/usage-limits"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"
import { ServiceUnavailableError } from "../errors.js"
import { LocationQuery, locationQueryOpenApi } from "./location.js"

export const UsageGroup = HttpApiGroup.make("server.usage")
  .add(
    HttpApiEndpoint.post("usage.migration", "/api/experimental/usage/migration", {
      query: LocationQuery,
      payload: Schema.Struct({ revision: Schema.optionalKey(Schema.NonEmptyString) }),
      success: Location.response(UsageLimits.Migration),
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.usage.migration",
          summary: "Preview or apply quota settings from a previous installation",
          description:
            "Omit revision for a preview. Confirm with its revision to apply once to this location and merge global sources. Experimental: may change without compatibility guarantees.",
        }),
      ),
    HttpApiEndpoint.post("usage.recovery", "/api/experimental/usage/recovery", {
      query: LocationQuery,
      payload: Schema.Struct({ change: UsageLimits.RecoveryInput }),
      success: Location.response(Schema.Boolean),
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.usage.recovery",
          summary: "Change quota recovery settings or cancel a pending continuation",
          description:
            "Apply the setting to this location. Cancelling requires the current session and wait identifiers. Experimental: may change without compatibility guarantees.",
        }),
      ),
    HttpApiEndpoint.post("usage.privacy", "/api/experimental/usage/privacy", {
      query: LocationQuery,
      payload: Schema.Struct({ change: UsageLimits.PrivacyInput }),
      success: Location.response(Schema.NullOr(UsageLimits.Privacy)),
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.usage.privacy",
          summary: "Change usage data settings for this location",
          description:
            "Update one setting or confirm erasure of usage history and cached readings. Session records and active budget totals are preserved. Experimental: may change without compatibility guarantees.",
        }),
      ),
    HttpApiEndpoint.post("usage.budget", "/api/experimental/usage/budget", {
      query: LocationQuery,
      payload: UsageLimits.BudgetInput,
      success: Location.response(Schema.Boolean),
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.usage.budget",
          summary: "Set or remove a local spending limit",
          description:
            "Use provider-reported USD charges in UTC calendar periods. Only explicit hard limits stop requests. Experimental: may change without compatibility guarantees.",
        }),
      ),
    HttpApiEndpoint.post("usage.price", "/api/experimental/usage/price", {
      query: LocationQuery,
      payload: Schema.Struct({ price: UsageLimits.PriceInput }),
      success: Location.response(Schema.NullOr(UsageLimits.PriceSetting)),
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.usage.price",
          summary: "Read or change the model price for local estimates",
          description:
            "Prices are USD per million tokens. Pass null to restore the catalog. Only future requests in this location use the change. Experimental: may change without compatibility guarantees.",
        }),
      ),
    HttpApiEndpoint.post("usage.route", "/api/experimental/usage/route", {
      query: LocationQuery,
      payload: Schema.Struct({ route: UsageLimits.RouteInput }),
      success: Location.response(Schema.NullOr(UsageLimits.RoutePlan)),
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.usage.route",
          summary: "Review or change the allowed connections for a chat model",
          description:
            "Preview routing without advancing the group. Experimental: may change without compatibility guarantees.",
        }),
      ),
    HttpApiEndpoint.get("usage.snapshot", "/api/experimental/usage/snapshot", {
      query: LocationQuery,
      success: Location.response(Schema.NullOr(UsageLimits.Snapshot)),
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.usage.snapshot",
          summary: "List connections and recent request times",
          description:
            "Read local attempts in the last 60 seconds, or null when disabled. Experimental: may change without compatibility guarantees.",
        }),
      ),
    HttpApiEndpoint.post("usage.analysis", "/api/experimental/usage/analysis", {
      query: LocationQuery,
      payload: UsageLimits.AnalysisQuery,
      success: Location.response(Schema.NullOr(UsageLimits.Analysis)),
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.usage.analysis",
          summary: "Aggregate usage in a location",
          description:
            "Group local usage by dimension or half-open time intervals in epoch milliseconds. Experimental: may change without compatibility guarantees.",
        }),
      ),
    HttpApiEndpoint.post("usage.refresh", "/api/experimental/usage/refresh", {
      query: LocationQuery,
      payload: UsageLimits.Refresh,
      success: Location.response(Schema.NullOr(UsageLimits.Snapshot)),
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.usage.refresh",
          summary: "Refresh quota readings",
          description:
            "Check one connection or all supported connections without calling a model. Manual checks respect Retry-After. Experimental: may change without compatibility guarantees.",
        }),
      ),
    HttpApiEndpoint.post("usage.manualLimit", "/api/experimental/usage/manualLimit", {
      query: LocationQuery,
      payload: UsageLimits.ManualLimit,
      success: Location.response(Schema.Boolean),
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.usage.manualLimit",
          summary: "Set a connection’s manual request or token limit",
          description:
            "Set kind and limit, or rpm alone. Pass null to clear that limit. Minutes roll, calendar days, Monday weeks and months reset at midnight UTC. Limits are advisory. Experimental: may change without compatibility guarantees.",
        }),
      ),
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
            "Read subscription measurements from Usage, or null when unavailable. Experimental: may change without compatibility guarantees.",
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
