export * as SessionRunnerRetry from "./retry.js"

import { AIError } from "@opencode/ai/effect"
import { Agent } from "@opencode/schema/agent"
import { Model } from "@opencode/schema/model"
import { SessionError } from "@opencode/schema/session-error"
import { Clock, Duration, Effect } from "effect"
import { Bus } from "../../bus.js"
import { ModelRetry } from "../../model-retry.js"
import type { PluginHooks } from "../../plugin/hooks.js"
import { SessionEvent } from "../event.js"
import { SessionMessage } from "../message.js"
import { SessionSchema } from "../schema.js"

interface Input {
  readonly cause: AIError
  readonly error: SessionError.Error
  readonly agent: Agent.ID
  readonly model: Model.Ref
  readonly hook: (event: PluginHooks.Domains["session"]["retry"]) => Effect.Effect<void>
  readonly retry: boolean
  readonly subscription?: Effect.Effect<number | "stop" | "switch" | undefined>
}

export interface Decision {
  readonly hold?: boolean
  readonly retry: true
  readonly attempt: number
  readonly delay: number
}

export const policy = (sessionID: SessionSchema.ID) =>
  Effect.gen(function* () {
    const decide = yield* ModelRetry.policy
    return (input: Input) =>
      Effect.gen(function* () {
        const next = yield* decide(input)
        if (!next) return { retry: false as const }
        const start = yield* Clock.currentTimeMillis
        const action = input.subscription && (yield* input.subscription)
        if (action === "stop") return { retry: false as const }
        const delay = action === "switch" ? 0 : action
        const requested = input.error.retryAfterMs
        if (
          action !== "switch" &&
          requested !== undefined &&
          (!Number.isFinite(requested) || (requested > 900000 && delay === undefined))
        )
          return { retry: false as const }
        const event: PluginHooks.Domains["session"]["retry"] = {
          sessionID,
          agent: input.agent,
          model: input.model,
          error: input.error,
          attempt: next.attempt,
          decision:
            delay !== undefined
              ? { retry: true, delay }
              : next.retry
                ? { retry: true, delay: next.delay }
                : { retry: false },
        }
        yield* input.hook(event)
        if (!event.decision.retry) return event.decision
        const normalized =
          Number.isFinite(event.decision.delay) && event.decision.delay >= 0
            ? Math.ceil(event.decision.delay)
            : next.delay
        // A confirmed reset can wake an estimated quota timer, never a transport Retry-After.
        const headers = input.cause.reason.http?.headers
        const hold =
          input.error.type !== "provider.quota" ||
          headers?.["retry-after"] !== undefined ||
          headers?.["retry-after-ms"] !== undefined
        const minimum = action === "switch" || !hold ? 0 : start + (requested ?? 0) - (yield* Clock.currentTimeMillis)
        return { retry: true as const, attempt: next.attempt, delay: Math.max(normalized, delay ?? 0, minimum), hold }
      })
  })

export const make = (bus: Bus.Interface, sessionID: SessionSchema.ID) =>
  Effect.gen(function* () {
    const decide = yield* policy(sessionID)
    const wait = (input: {
      readonly decision: Decision
      readonly assistantMessageID: SessionMessage.ID
      readonly error: SessionError.Error
      readonly restored?: Effect.Effect<void>
      readonly commit?: () => Effect.Effect<void>
    }) =>
      Effect.gen(function* () {
        const scheduled = yield* Clock.currentTimeMillis
        yield* bus.publish(
          SessionEvent.RetryScheduled,
          {
            sessionID,
            assistantMessageID: input.assistantMessageID,
            attempt: input.decision.attempt,
            at: scheduled + input.decision.delay,
            error: input.error,
          },
          { commit: input.commit },
        )
        const remaining = Math.max(0, scheduled + input.decision.delay - (yield* Clock.currentTimeMillis))
        const sleep = Effect.sleep(Duration.millis(remaining))
        yield* remaining && input.restored && !input.decision.hold ? Effect.race(sleep, input.restored) : sleep
      })
    return { decide, wait }
  })
