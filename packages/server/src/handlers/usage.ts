import { Quota } from "@opencode/core/quota"
import { UsageLimits } from "@opencode/core/usage-limits"
import { ServiceUnavailableError } from "@opencode/protocol/errors"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { Api } from "../api"
import { response } from "../location"

export const UsageHandler = HttpApiBuilder.group(Api, "server.usage", (handlers) =>
  Effect.gen(function* () {
    return handlers
      .handle("usage.glmInventory", ({ payload }) =>
        Effect.gen(function* () {
          const quota = yield* Quota.Service
          return yield* response(quota.glmInventory(payload))
        }),
      )
      .handle("usage.strategies", ({ payload }) =>
        Effect.gen(function* () {
          const quota = yield* Quota.Service
          return yield* response(quota.strategies(payload))
        }),
      )
      .handle("usage.reset", ({ payload }) =>
        Effect.gen(function* () {
          const quota = yield* Quota.Service
          return yield* response(quota.reset(payload))
        }),
      )
      .handle("usage.subscriptions", () =>
        Effect.gen(function* () {
          const quota = yield* Quota.Service
          return yield* response(quota.snapshot())
        }),
      )
      .handle(
        "usage.limits",
        Effect.fn("server.usage.limits")(function* () {
          const limits = yield* UsageLimits.Service
          return yield* response(
            limits.get().pipe(
              Effect.map((info) => info ?? null),
              Effect.mapError((error) => new ServiceUnavailableError({ message: error.message, service: "opencode" })),
            ),
          )
        }),
      )
  }),
)
