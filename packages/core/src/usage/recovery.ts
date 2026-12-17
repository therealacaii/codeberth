export * as UsageRecovery from "./recovery.js"

import { isDeepStrictEqual } from "node:util"
import type { Model } from "@opencode/schema/model"
import type { SessionError } from "@opencode/schema/session-error"
import { UsageLimits } from "@opencode/schema/usage-limits"
import { makeLocationNode } from "@opencode/util/effect/app-node"
import { Clock, Context, Deferred, Effect, FiberMap, Layer, Semaphore, Stream } from "effect"
import { Bus } from "../bus.js"
import { CodeModeAgents } from "../codemode/agents.js"
import { Credential } from "../credential.js"
import { Database } from "../database/database.js"
import { Flag } from "../flag.js"
import { KV } from "../kv.js"
import { Location } from "../location.js"
import { LocationLifecycle } from "../location-lifecycle.js"
import { Quota } from "../quota.js"
import { Strategies } from "../quota/strategies.js"
import { SessionEvent } from "../session/event.js"
import type { SessionExecution } from "../session/execution.js"
import { SessionInbox } from "../session/inbox.js"
import type { SessionSchema } from "../session/schema.js"
import { SessionStore } from "../session/store.js"
import { UsageBudget } from "./budget.js"
import type { UsageLedger } from "./ledger.js"
import { UsagePrivacy } from "./privacy.js"
import { RecoveryWindows } from "./recovery-windows.js"
import { UsageRegistry } from "./registry.js"
import { UsageMonitor } from "./service.js"

type Pending = UsageLimits.Recovery["pending"][number]
type Candidate = {
  execution: Pick<SessionExecution.Interface, "awaitIdle" | "isActive" | "resume">
  step: number
  attempt: UsageLedger.Attempt
  session: SessionSchema.Info
  model: Model.Ref
  error: SessionError.Error
  initial: UsageMonitor.Probe
}

export function limited(error: SessionError.Error) {
  return [
    "provider.quota",
    "provider.go-limit",
    "provider.rate-limit",
    "provider.chatgpt-limit",
    "provider.chatgpt-workspace-limit",
  ].includes(error.type)
}

export class Service extends Context.Service<
  Service,
  {
    state: () => UsageLimits.Recovery
    change: (input: UsageLimits.RecoveryInput) => Effect.Effect<boolean>
    observe: (attempt: UsageLedger.Attempt) => Effect.Effect<UsageMonitor.Probe | undefined>
    arm: (candidate: Candidate) => Effect.Effect<void>
  }
>()("@opencode/UsageRecovery") {}

export const node = makeLocationNode({
  service: Service,
  deps: [
    Bus.node,
    Database.node,
    Flag.node,
    KV.node,
    Location.node,
    LocationLifecycle.node,
    Quota.node,
    SessionInbox.node,
    SessionStore.node,
    UsageBudget.node,
    UsagePrivacy.node,
    UsageRegistry.scopeKey,
    UsageMonitor.node,
  ],
  layer: Layer.effect(
    Service,
    Effect.gen(function* () {
      const bus = yield* Bus.Service
      const database = yield* Database.Service
      const flags = yield* Flag.Service
      const kv = yield* KV.Service
      const location = yield* Location.Service
      const lifecycle = yield* LocationLifecycle.Service
      const quota = yield* Quota.Service
      const inbox = yield* SessionInbox.Service
      const store = yield* SessionStore.Service
      const budgets = yield* UsageBudget.Service
      const privacy = yield* UsagePrivacy.Service
      const scope = yield* UsageRegistry.ScopeKey
      const monitor = yield* UsageMonitor.Service
      const lock = yield* Semaphore.make(1)
      const key = `usage:recovery:${scope}:`
      const enabled = () => flags.current().native_usage.enabled && !lifecycle.isClosed()
      let wait = enabled() && (yield* kv.get(key + "wait")) !== false
      let resume = enabled() && (yield* kv.get(key + "resume")) === true
      let revision = 0
      const pending = new Map<SessionSchema.ID, Pending>()
      const consumed = new Map<SessionSchema.ID, UsageLedger.Expected["userMessageID"]>()
      const watchers = yield* FiberMap.make<SessionSchema.ID, void, never>()
      const notify = bus.publish(
        UsageLimits.Event.Updated,
        {},
        {
          location: { directory: location.directory, workspaceID: location.workspaceID },
        },
      )

      const watch = Effect.fn("UsageRecovery.watch")(function* (input: Candidate) {
        const execution = input.execution
        const sessionID = input.session.id
        const attempt = input.attempt
        const userMessageID = attempt.userMessageID
        const agent = attempt.agent
        const budgetOwner = attempt.budgetOwner
        if (!userMessageID || !agent || !budgetOwner || consumed.get(sessionID) === userMessageID) return
        const generation = input.initial.generation
        const consent = revision
        const allowed = () => enabled() && resume && consent === revision && generation === privacy.remote()
        const valid = Effect.gen(function* () {
          if (!allowed()) return false
          const session = yield* store.get(sessionID)
          if (
            !session ||
            session.parentID ||
            session.time.archived ||
            session.revert ||
            CodeModeAgents.isClosedWorker(sessionID, session.metadata) ||
            CodeModeAgents.isStopping(sessionID) ||
            !isDeepStrictEqual(session.location, input.session.location) ||
            !isDeepStrictEqual(session.model, input.session.model) ||
            session.agent !== input.session.agent ||
            !isDeepStrictEqual(session.permissions, input.session.permissions)
          )
            return false
          if (yield* SessionInbox.has(database.db, sessionID, "input")) return false
          const settings = yield* quota.strategies({ scope: "session", sessionID })
          const policy = Strategies.policy(settings)
          if (!policy || policy.profile === "manual") return false
          return !(yield* budgets.blocked(yield* Clock.currentTimeMillis, {
            budgetOwner,
            providerID: attempt.providerID,
          }))
        })
        const failure = Effect.gen(function* () {
          if (!(yield* valid) || (yield* execution.isActive(sessionID))) return
          const [idle, assistant] = yield* store.messagesWithRefs({ sessionID, limit: 2 })
          if (
            idle?.type !== "idle" ||
            idle.outcome !== "failed" ||
            idle.error?.type !== input.error.type ||
            assistant?.type !== "assistant" ||
            assistant.id !== attempt.assistantMessageID ||
            assistant.error?.type !== input.error.type ||
            assistant.content.length ||
            assistant.experimental?.quotaPrimary ||
            !isDeepStrictEqual(assistant.model, input.model)
          )
            return
          const [user] = yield* store.messagesWithRefs({ sessionID, type: "user", limit: 1 })
          if (user?.id === userMessageID) return idle.id
        })

        yield* lifecycle.retain
        yield* execution.awaitIdle(sessionID)
        const failureID = yield* failure
        if (!failureID) return
        const baseline = new Map(input.initial.empty)
        const earliest = attempt.ended + (input.error.retryAfterMs ?? 0)
        if (!Number.isSafeInteger(Math.ceil(earliest))) return
        const update = (resumeAt?: number) => {
          if (pending.has(sessionID) && pending.get(sessionID)?.resumeAt === resumeAt) return Effect.void
          pending.set(sessionID, { sessionID, id: attempt.id, resumeAt })
          return notify
        }
        let deadline: number | undefined
        while (allowed()) {
          const start = yield* Clock.currentTimeMillis
          const current = yield* monitor.probe(attempt, deadline ? "confirm" : "due")
          if (!current?.confirmable || !allowed()) return
          const now = yield* Clock.currentTimeMillis
          const ready = RecoveryWindows.recovered(baseline, current, now)
          if (
            ready &&
            deadline &&
            now >= deadline &&
            [...baseline.keys()].every((id) => (current.available.get(id)?.successfulAt ?? -1) >= start)
          ) {
            // A prompt admitted during the final probe must win, including a queued prompt.
            yield* inbox.serialized(
              sessionID,
              database.db
                .transaction(
                  () =>
                    Effect.gen(function* () {
                      if ((yield* failure) !== failureID || !allowed() || pending.get(sessionID)?.id !== attempt.id)
                        return
                      // From this point cancellation belongs to the running session, not the timer.
                      pending.delete(sessionID)
                      consumed.set(sessionID, userMessageID)
                      yield* execution
                        .resume(sessionID, {
                          startIfIdle: true,
                          continued: true,
                          expected: {
                            step: input.step,
                            model: input.model,
                            agent,
                            userMessageID,
                            connectionID: attempt.connectionID,
                            group: attempt.reason ? attempt.connectionID : undefined,
                            valid: valid.pipe(
                              Effect.flatMap((ok) =>
                                ok ? monitor.probe(attempt, "cached") : Effect.succeed(undefined),
                              ),
                              Effect.flatMap((view) =>
                                Clock.currentTimeMillis.pipe(
                                  Effect.map(
                                    (at) => !!view && allowed() && RecoveryWindows.recovered(baseline, view, at),
                                  ),
                                ),
                              ),
                            ),
                          },
                        })
                        .pipe(Effect.orDie)
                    }),
                  { behavior: "immediate" },
                )
                .pipe(Effect.orDie),
            )
            return
          }
          // A lost window or failed final confirmation ends the watch. Never invent
          // a polling interval when the provider no longer supplies a boundary.
          if (deadline || (!ready && !current.reset)) return
          deadline = ready ? Math.max(now + 120_000, earliest) : undefined
          yield* update(deadline)
          const next = deadline ?? Math.max(current.reset ?? 0, current.retryAt, now + 1)
          yield* Effect.sleep(Math.min(next - now, 2_147_483_647))
          if ((yield* failure) !== failureID) return
        }
      })

      if (enabled())
        yield* bus
          .subscribe([
            SessionEvent.Execution.Started,
            SessionEvent.InboxEnqueued,
            SessionEvent.Archived,
            SessionEvent.Deleted,
            SessionEvent.Moved,
            SessionEvent.AgentSelected,
            SessionEvent.ModelSelected,
            SessionEvent.Permissions,
            SessionEvent.RevertEvent.Staged,
            SessionEvent.MessageContentUpdated,
          ])
          .pipe(
            Stream.runForEach((event) => {
              const id = event.data.sessionID
              // An enqueued item can be cancelled or synthetic. Only a different delivered user ID
              // can supersede an earlier continuation, checked when arming the next watcher.
              if (event.type === SessionEvent.Deleted.type) consumed.delete(id)
              return FiberMap.remove(watchers, id)
            }),
            Effect.forkScoped({ startImmediately: true }),
          )
      return Service.of({
        state: () => ({ wait, resume, pending: [...pending.values()] }),
        change: (input) =>
          lock.withPermit(
            Effect.gen(function* () {
              if (!enabled()) return false
              if ("cancel" in input) {
                if (pending.get(input.sessionID)?.id !== input.cancel) return false
                pending.delete(input.sessionID)
                yield* FiberMap.remove(watchers, input.sessionID)
                return true
              }
              if ("wait" in input) {
                yield* kv.set(key + "wait", input.wait)
                wait = input.wait
              }
              if ("resume" in input) {
                yield* kv.set(key + "resume", input.resume)
                resume = input.resume
                if (!resume) {
                  revision++
                  yield* FiberMap.clear(watchers)
                }
              }
              yield* notify
              return true
            }).pipe(Effect.uninterruptible),
          ),
        observe: (attempt) =>
          (wait || resume) && enabled() ? monitor.probe(attempt, "due") : Effect.succeed(undefined),
        arm(input) {
          const id = input.session.id
          if (
            !enabled() ||
            !resume ||
            !input.initial.confirmable ||
            !input.initial.empty.size ||
            input.session.parentID ||
            input.attempt.firstToken !== undefined ||
            input.attempt.sessionID !== id ||
            !limited(input.error)
          )
            return Effect.void
          return FiberMap.run(
            watchers,
            id,
            watch(input).pipe(
              Effect.scoped,
              Effect.raceFirst(lifecycle.awaitShutdown),
              Effect.raceFirst(Deferred.await(input.initial.generation)),
              Effect.raceFirst(
                bus.subscribe(Credential.Event.Switched).pipe(
                  Stream.filter((event) => event.data.integrationID === input.initial.integrationID),
                  Stream.runHead,
                  Effect.asVoid,
                ),
              ),
              Effect.ensuring(
                Effect.suspend(() => {
                  if (pending.get(id)?.id === input.attempt.id) pending.delete(id)
                  return Effect.asVoid(notify)
                }),
              ),
              Effect.ignoreCause({ log: "Warn", message: "Quota recovery stopped" }),
            ),
            { onlyIfMissing: true },
          ).pipe(Effect.asVoid)
        },
      })
    }),
  ),
})
