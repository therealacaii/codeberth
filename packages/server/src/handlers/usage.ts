import { Quota } from "@opencode/core/quota"
import { UsageLimits } from "@opencode/core/usage-limits"
import { UsageMonitor } from "@opencode/core/usage/service"
import { UsageRecovery } from "@opencode/core/usage/recovery"
import { UsageImport } from "@opencode/core/usage/import"
import { ServiceUnavailableError } from "@opencode/protocol/errors"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { Api } from "../api"
import { response } from "../location"

export const UsageHandler = HttpApiBuilder.group(Api, "server.usage", (handlers) =>
  Effect.gen(function* () {
    const snapshot = Effect.gen(function* () {
      const usage = yield* UsageMonitor.Service
      const recovery = yield* UsageRecovery.Service
      const value = yield* usage.snapshot()
      return value && { ...value, recovery: recovery.state() }
    })
    return handlers
      .handle("usage.migration", ({ payload }) =>
        Effect.gen(function* () {
          const migration = yield* UsageImport.Service
          return yield* response(migration.run(payload.revision))
        }),
      )
      .handle("usage.recovery", ({ payload }) =>
        Effect.gen(function* () {
          const recovery = yield* UsageRecovery.Service
          return yield* response(recovery.change(payload.change))
        }),
      )
      .handle("usage.privacy", ({ payload }) =>
        Effect.gen(function* () {
          const usage = yield* UsageMonitor.Service
          return yield* response(usage.privacy(payload.change))
        }),
      )
      .handle("usage.budget", ({ payload }) =>
        Effect.gen(function* () {
          const usage = yield* UsageMonitor.Service
          return yield* response(usage.budget(payload))
        }),
      )
      .handle("usage.price", ({ payload }) =>
        Effect.gen(function* () {
          const usage = yield* UsageMonitor.Service
          return yield* response(usage.price(payload.price))
        }),
      )
      .handle("usage.route", ({ payload }) =>
        Effect.gen(function* () {
          const usage = yield* UsageMonitor.Service
          return yield* response(usage.route(payload.route))
        }),
      )
      .handle("usage.snapshot", () => response(snapshot))
      .handle("usage.analysis", ({ payload }) =>
        Effect.gen(function* () {
          const usage = yield* UsageMonitor.Service
          return yield* response(usage.analysis(payload))
        }),
      )
      .handle("usage.refresh", ({ payload }) =>
        Effect.gen(function* () {
          const usage = yield* UsageMonitor.Service
          yield* usage.refresh(payload.connectionID, payload.manual)
          return yield* response(snapshot)
        }),
      )
      .handle("usage.manualLimit", ({ payload }) =>
        Effect.gen(function* () {
          const usage = yield* UsageMonitor.Service
          return yield* response(usage.manualLimit(payload))
        }),
      )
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
          const usage = yield* UsageMonitor.Service
          if (!usage.remoteEnabled("opencode")) return yield* response(Effect.succeed(null))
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
