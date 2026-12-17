export * as SessionRunnerLLM from "./llm.js"

import { PersonalMemory } from "../../personal-memory.js"
import { Token } from "../../util/token.js"
import { lazy } from "../../util/lazy.js"
import { folderTokens } from "@opencode/util/folder-context"
import { Message, SystemPart } from "@opencode/ai/effect"
import { and, desc, eq, inArray, sql } from "drizzle-orm"
import { Cause, Clock, Effect, Exit, FiberMap, Layer } from "effect"
import { Global } from "@opencode/util/global"
import { App } from "../../app.js"
import { Database } from "../../database/database.js"
import { Bus } from "../../bus.js"
import { CodeModeAgents } from "../../codemode/agents.js"
import { ServerHandoff } from "../../codemode/handoff-signal.js"
import { Environment } from "../../environment/index.js"
import { Flag } from "../../flag.js"
import { Quota } from "../../quota.js"
import { Model } from "../../model.js"
import { Form } from "../../form.js"
import { Strategies } from "../../quota/strategies.js"
import { LocationLifecycle } from "../../location-lifecycle.js"
import { Environments } from "../../environments.js"
import { SessionCwd } from "../cwd.js"
import { InstructionState } from "../instruction-state.js"
import { SessionCompaction } from "../compaction.js"
import { CodeModeRepl } from "../../codemode/repl.js"
import { SessionContext } from "../context.js"
import { SessionEvent } from "../event.js"
import { SessionInbox } from "../inbox.js"
import { SessionBackground } from "../background.js"
import { Job } from "../../job.js"
import { SessionHistory } from "../history.js"
import { SessionFolder } from "../folder.js"
import { SessionModelRequest } from "../model-request.js"
import { SessionModelTransport } from "../model-transport.js"
import { SessionMessage } from "../message.js"
import { UsageLedger } from "../../usage/ledger.js"
import { UsageRecovery } from "../../usage/recovery.js"
import { RecoveryWindows } from "../../usage/recovery-windows.js"
import { UsageRouting } from "../../usage/routing.js"
import { SessionSchema } from "../schema.js"
import { SessionStore } from "../store.js"
import { SessionMessageTable } from "../sql.js"
import { SessionTitle } from "../title.js"
import { MediaLimit } from "../media-limit.js"
import { ThinkingSignature } from "../thinking-signature.js"
import { toSessionError } from "../to-session-error.js"
import { DrainResult, reach, Service, type Interface, type Position } from "./index.js"
import { Snapshot } from "../../snapshot.js"
import { makeLocationNode } from "@opencode/util/effect/app-node"
import { aiClient } from "../../effect/app-node-platform.js"
import { StepFailedError } from "../error.js"
import { SessionRunnerRetry } from "./retry.js"
import { SessionStep } from "./step.js"
import { PersistentPty } from "../../persistent-pty/index.js"
import { ToolOutput } from "../../tool-output.js"
import { Plugin } from "../../plugin.js"
import { PluginHooks } from "../../plugin/hooks.js"
import { MAX_STEPS_PROMPT } from "./max-steps.js"

const MAX_MEDIA_RECOVERIES = 4

const CONTINUE_AFTER_OUTPUT_LIMIT =
  "Your last response hit the output token limit (stop reason: length). Do not apologize, recap, or repeat yourself. Break the remaining work into smaller pieces."

type DrainInput = Parameters<Interface["drain"]>[0]

const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const bus = yield* Bus.Service
    const flags = yield* Flag.Service
    const quota = yield* Quota.Service
    const recovery = yield* UsageRecovery.Service
    const catalog = yield* Model.Service
    const forms = yield* Form.Service
    const environment = yield* Environment.Service
    const memoryAvailable = environment.local && (yield* PersonalMemory.available)
    const global = yield* Global.Service
    const lifecycle = yield* LocationLifecycle.Service
    const store = yield* SessionStore.Service
    const context = yield* SessionContext.Service
    const modelTransport = yield* SessionModelTransport.Service
    const db = (yield* Database.Service).db
    const inbox = yield* SessionInbox.Service
    const compaction = yield* SessionCompaction.Service
    const plugins = yield* Plugin.Service
    const hooks = yield* PluginHooks.Service
    const jobs = yield* Job.Service
    const title = yield* SessionTitle.Service
    const steps = yield* SessionStep.make
    const cwd = yield* SessionCwd.make
    const pty = yield* PersistentPty.Service
    const handoff = yield* ServerHandoff.Service
    const repl = yield* CodeModeRepl.Service
    const mediaLimits = yield* MediaLimit.Service
    const signatures = yield* ThinkingSignature.Service
    // Title generation starts once input is visible and must not delay model execution.
    const titles = yield* FiberMap.make<SessionSchema.ID, void, never>()

    // Completes an assistant whose step never published a terminal, so its row cannot stay open.
    const interrupted = { type: "aborted", message: "Step interrupted" } as const
    const settleAssistant = (sessionID: SessionSchema.ID, assistantMessageID: SessionMessage.ID) =>
      bus.publish(SessionEvent.Step.Failed, {
        sessionID,
        assistantMessageID,
        error: interrupted,
      })

    // Each drain is one turn and starts its own trace, whatever fiber woke it.
    const drain = Effect.fn("SessionRunner.drain", { root: true })(function* (input: DrainInput) {
      const sessionID = input.sessionID
      const promotable = input.promotable ?? "input"
      let at: Position = input.at ?? { _tag: "Fresh", forced: false }
      // The step allowance. `at` carries it for a handoff: a mid-turn reset to step 1 always runs
      // that step, which records the next position, before the next handoff can happen.
      let step = at._tag === "Continue" ? at.step : 1
      let entering = true
      let expected = input.expected
      if (at._tag === "Fresh" && !at.forced) {
        const pending = yield* SessionInbox.boundary(db, sessionID, reach(at, entering, promotable))
        if (pending._tag === "Empty" || pending._tag === "Parked") return DrainResult.Complete()
      }
      yield* plugins.awaitActivation
      yield* settleStaleCompactions(sessionID)
      yield* settleStaleToolCalls(sessionID)

      const advanceToStep = Effect.fn("SessionRunner.advanceToStep")(() =>
        Effect.uninterruptibleMask((restore) =>
          Effect.gen(function* () {
            while (true) {
              if (lifecycle.isClosed()) {
                yield* restore(modelTransport.close(sessionID))
                return DrainResult.Reloaded({ at })
              }
              // Location entry and idle boundaries allow queued controls, not necessarily queued prompts.
              const pending = yield* inbox.serialized(
                sessionID,
                Effect.gen(function* () {
                  const next = yield* SessionInbox.boundary(db, sessionID, reach(at, entering, promotable))
                  if (next._tag !== "Control") return next
                  const item = next.item
                  if (item.type === "compaction")
                    yield* bus.publishAll([
                      [SessionEvent.InboxDelivered, { sessionID, inboxID: item.id }],
                      [SessionEvent.Compaction.Started, { sessionID, reason: "manual", inputID: item.id }],
                    ])
                  if (item.type === "move")
                    yield* restore(
                      Effect.gen(function* () {
                        yield* modelTransport.close(sessionID)
                        yield* bus.publishAll([
                          [SessionEvent.InboxDelivered, { sessionID, inboxID: item.id }],
                          [SessionEvent.Moved, { sessionID, ...item.payload }],
                        ])
                      }),
                    )
                  return next
                }),
              )
              // Anything but a steer outside a turn starts a fresh one, with a fresh step allowance.
              const steered =
                pending._tag === "Control"
                  ? pending.item.delivery === "steer"
                  : pending._tag === "Promote" && pending.items[0].delivery === "steer"
              if (at._tag !== "Continue" && !steered) {
                entering = true
                step = 1
              }
              // The destination drain picks up unforced: the move itself was this boundary's work.
              if (pending._tag === "Control" && pending.item.type === "move")
                return DrainResult.Moved({ at: at._tag === "Fresh" ? { _tag: "Fresh", forced: false } : at })
              if (pending._tag === "Control") {
                const inputID = pending.item.id
                const compacted = yield* restore(
                  Effect.gen(function* () {
                    yield* plugins.awaitActivation
                    const selected = yield* context.select(sessionID)
                    const model = yield* context.resolveModel(selected.session, {
                      kind: "compaction",
                      agent: selected.agent.id,
                    })
                    // Preview updates without admitting them after the already-delivered compaction marker.
                    const history = yield* SessionHistory.preview(db, sessionID, selected.instructions, model.ref)
                    const result = yield* compaction.compact({
                      reason: "manual",
                      inputID,
                      context: {
                        session: selected.session,
                        agent: selected.agent,
                        tools: selected.tools,
                        model,
                        initial: history.initial,
                        messages: history.messages,
                      },
                    })
                    if (result.status === "completed") mediaLimits.clearSession(sessionID)
                    return result
                  }).pipe(
                    Effect.catch((error) =>
                      bus.publish(SessionEvent.Compaction.Failed, {
                        sessionID,
                        reason: "manual",
                        inputID,
                        error: toSessionError(error),
                      }),
                    ),
                  ),
                ).pipe(Effect.exit)
                if (Exit.isFailure(compacted)) {
                  yield* bus.publish(SessionEvent.Compaction.Failed, {
                    sessionID,
                    reason: "manual",
                    error: Cause.hasInterruptsOnly(compacted.cause)
                      ? { type: "aborted", message: "Compaction cancelled" }
                      : { type: "compaction.failed", message: Cause.pretty(compacted.cause) },
                    inputID,
                  })
                  return yield* Effect.failCause(compacted.cause)
                }
                if (at._tag === "Fresh") at = { _tag: "Fresh", forced: false }
                continue
              }
              if ((at._tag === "BetweenTurns" || (at._tag === "Fresh" && !at.forced)) && pending._tag !== "Promote") {
                // Control-only drains such as a manual compaction never ran the model, so they skip the hook.
                if (pending._tag === "Parked" || at._tag !== "BetweenTurns") return DrainResult.Complete()
                // The Session would go idle; a plugin may admit input to keep this execution working.
                yield* restore(
                  SessionBackground.outstanding(jobs, store, sessionID).pipe(
                    Effect.flatMap((background) =>
                      hooks.trigger("session", "experimental.idle", { sessionID, background }),
                    ),
                  ),
                )
                if (!(yield* SessionInbox.has(db, sessionID, "input"))) return DrainResult.Complete()
                continue
              }
              const ready = yield* restore(
                Effect.gen(function* () {
                  const prepared = yield* prepareContext(sessionID)
                  // Delivery re-plans after preparation; only a fresh turn's entry may take a queued prompt.
                  const promoted = yield* inbox.promote(
                    sessionID,
                    entering && at._tag !== "Continue" ? promotable : "steer",
                  )
                  // A control admitted during context preparation owns this boundary.
                  if (promoted === undefined) return undefined
                  // Promotion can change the tool set. Read the actual delivered preferences, including joined steers.
                  const work = promoted ? (yield* SessionFolder.read(db, sessionID))?.work : prepared.work
                  const selected =
                    work?.plan !== prepared.work?.plan ||
                    work?.tasks !== prepared.work?.tasks ||
                    work?.artifacts !== prepared.work?.artifacts ||
                    !!work?.approved !== !!prepared.work?.approved
                      ? yield* context.select(sessionID)
                      : prepared
                  if (promoted > 0 && !selected.session.parentID && SessionTitle.isUntitled(selected.session))
                    yield* FiberMap.run(titles, sessionID, title.generate(sessionID), {
                      onlyIfMissing: true,
                    })
                  if (promoted > 0) {
                    expected = undefined
                    step = 1
                  }
                  const loaded = expected
                    ? yield* loadContext(selected).pipe(Effect.provideService(UsageRouting.RetryRoute, expected.group))
                    : yield* loadContext(selected)
                  return { _tag: "Ready" as const, context: loaded }
                }),
              )
              if (ready) return ready
            }
          }),
        ),
      )

      while (true) {
        const next = yield* advanceToStep()
        if (next._tag !== "Ready") return next
        const continuing = yield* runStep(next.context, step, input, expected)
        expected = undefined
        step++
        at = continuing ? { _tag: "Continue", step } : { _tag: "BetweenTurns" }
        entering = false
      }
    })

    const prepareContext = Effect.fn("SessionRunner.prepareContext")(function* (sessionID: SessionSchema.ID) {
      // Plugins can reload mid-turn; each step and retry must read the settled agents, models and skills.
      yield* plugins.awaitActivation
      const selected = yield* context.select(sessionID)
      // A blocked initial instruction baseline must leave admitted input pending.
      yield* InstructionState.prepare(db, bus, selected.instructions, sessionID)
      return selected
    })

    const loadContext = Effect.fn("SessionRunner.loadContext")(function* (selected: SessionContext.Selection) {
      const loaded = yield* context.load(selected)
      if (selected.replModeKey !== undefined && CodeModeRepl.needsEmptyNotice(loaded.messages)) {
        if (yield* repl.isEmpty(db, selected.session.id, selected.replModeKey)) {
          yield* bus.publish(SessionEvent.Synthetic, {
            sessionID: selected.session.id,
            text: CodeModeRepl.EMPTY_NOTICE,
            description: "Code Mode REPL reset",
            metadata: { notice: CodeModeRepl.NOTICE_KIND },
          })
          return yield* context.load(selected)
        }
      }
      return loaded
    })

    /** Owns logical Step policy; each attempt owns its streaming, tools, and durable settlement. */
    const runStep = Effect.fn("SessionRunner.runStep")(function* (
      first: SessionContext.Loaded,
      step: number,
      input: DrainInput,
      expected?: UsageLedger.Expected,
    ) {
      const sessionID = first.session.id
      const interruption = input.interruption
      const stopReason = input.stopReason
      const usageStep = UsageLedger.step(expected)
      let quotaHold = !!expected
      const userMessageID = first.messages.findLast((message) => message.type === "user")?.id
      let assistantMessageID = SessionMessage.ID.create()
      const retry = yield* SessionRunnerRetry.make(bus, sessionID)
      let initial: SessionContext.Loaded | undefined = first
      let recoverOverflow = true
      let mediaRecoveries = MAX_MEDIA_RECOVERIES
      let recoverSignature = true
      let recoverContinuation = true
      let recoverQuota = true
      let allowResume = !expected && !first.session.parentID
      let fallback: { ref: Model.Ref; failure: StepFailedError } | undefined
      let retryAttempt: number | undefined
      while (true) {
        // Reuse boundary preparation once; retries refresh context without delivering more input.
        const loaded =
          initial ??
          (yield* prepareContext(sessionID).pipe(
            Effect.map((selection) =>
              fallback ? { ...selection, session: { ...selection.session, model: fallback.ref } } : selection,
            ),
            Effect.flatMap(retryAttempt === undefined ? loadContext : context.load),
            Effect.provideService(UsageRouting.RetryRoute, first.model.routeGroup),
          ))
        initial = undefined
        const backup = loaded.model.backup
        if (backup?.ask) {
          const title = `OpenAI API · ${loaded.model.ref.id} · ≤ $${backup.amount}`
          const response = yield* forms
            .ask({
              sessionID,
              title,
              metadata: { kind: "question", apiBackup: true },
              fields: [
                {
                  type: "string",
                  key: "backup",
                  title,
                  required: true,
                  options: [
                    { value: "stop", label: "✕" },
                    { value: "pay", label: `OpenAI API · ≤ $${backup.amount}` },
                  ],
                },
              ],
            })
            .pipe(Effect.orDie)
          if (response.status === "cancelled" || response.answer.backup !== "pay")
            return yield* new StepFailedError({ error: interrupted })
          backup.approved = true
        }
        const bound = usageStep.expected
        if (
          bound &&
          (!loaded.model.usageObserver ||
            loaded.agent.id !== bound.agent ||
            userMessageID !== bound.userMessageID ||
            loaded.model.ref.id !== bound.model.id ||
            loaded.model.ref.providerID !== bound.model.providerID ||
            loaded.model.ref.variant !== bound.model.variant ||
            !(yield* bound.valid))
        ) {
          if (retryAttempt !== undefined) yield* settleAssistant(sessionID, assistantMessageID)
          // Retire this attempt without retiring the wake for input admitted during the wait.
          return yield* new StepFailedError({ error: interrupted })
        }
        // A provider hook can substitute a different model during context resolution.
        if (
          fallback &&
          (loaded.model.ref.providerID !== fallback.ref.providerID ||
            loaded.model.ref.id !== fallback.ref.id ||
            (fallback.ref.providerID === "openai"
              ? !loaded.model.codexAccount || loaded.model.cost.length !== 0
              : fallback.ref.providerID === "google-ai-plan"
                ? loaded.model.cost.length !== 0
                : !Strategies.free(loaded.model.cost)))
        )
          return yield* fallback.failure
        const personal = memoryAvailable
          ? yield* PersonalMemory.load().pipe(
              Effect.provideService(Global.Service, global),
              Effect.map((current) => PersonalMemory.select(current, loaded.session.projectID).text),
              Effect.orElseSucceed(() => ""),
            )
          : ""
        const snapshot = yield* SessionFolder.read(db, sessionID)
        const folder = SessionFolder.context(snapshot, loaded.session)
        const work = SessionFolder.guidance(snapshot?.work)
        const memory = [personal, folder, work].filter(Boolean).join("\n\n")
        const full = lazy(() => SessionModelRequest.baseTranscript({ ...loaded, agent: loaded.agent.info }))
        const baseEstimate = SessionCompaction.estimatePrompt(loaded, full)
        const estimate = {
          ...baseEstimate,
          estimated: baseEstimate.estimated + Token.estimate(personal) + folderTokens(folder) + Token.estimate(work),
        }
        // A first prompt has no older exchange to summarize. An estimate alone must not replace the user's request.
        const firstPrompt = loaded.messages.length === 1 && loaded.messages[0]?.type === "user"
        if (!firstPrompt) {
          const compacted = yield* compaction.compact({ reason: "auto", context: loaded, estimate })
          if (compacted.status === "failed") return yield* new StepFailedError({ error: compacted.error })
          if (compacted.status === "completed") {
            mediaLimits.clearSession(sessionID)
            assistantMessageID = SessionMessage.ID.create()
            continue
          }
          yield* compaction.precompute(Effect.succeed(loaded), estimate)
        }
        const stepLimitReached = loaded.agent.info.steps !== undefined && step >= loaded.agent.info.steps
        const transcript = full()
        const prepared = yield* context.request
          .primary({
            session: loaded.session,
            agent: loaded.agent.id,
            model: loaded.model,
            tools: loaded.tools,
            system: memory ? [...transcript.system, SystemPart.make(memory)] : transcript.system,
            messages: stepLimitReached
              ? [...transcript.messages, Message.assistant(MAX_STEPS_PROMPT)]
              : transcript.messages,
            // Keep tool definitions on the final Step to preserve the provider's cached prefix.
            toolChoice: stepLimitReached ? "none" : undefined,
            webSocket: "session",
            inputTokens: estimate,
          })
          .pipe(
            // The hook event holds every message from before images are bounded, screenshots included, and is a separate
            // copy once a plugin hook has rewritten it. The step and its tool callbacks live as long as the slowest tool,
            // so they keep only what they use.
            Effect.map((prepared) => ({
              request: prepared.request,
              options: prepared.options,
              retry: prepared.retry,
              executeTool: prepared.executeTool,
            })),
          )
        const activeCwd = yield* cwd.current(sessionID)
        const endsTurnTool =
          (yield* flags.enabled("codemode_agents")) &&
          CodeModeAgents.sessionMarker(loaded.session.id, loaded.session.metadata)?.structured === true
            ? CodeModeAgents.OUTPUT_TOOL
            : undefined
        const dispatched = yield* Clock.currentTimeMillis
        const outcome = yield* steps
          .attempt({
            isLocationClosed: lifecycle.isClosed,
            interruption,
            stopReason,
            // Flag off sees exactly the daemon ticket, as on dev.
            handoffPrepared: () => pty.handoffPrepared() || (flags.current().full_codemode.enabled && handoff.active()),
            sessionID,
            usageStep,
            commitSuccess: quotaHold ? () => store.holdQuota(sessionID, false) : undefined,
            userMessageID,
            parentID: loaded.session.parentID,
            assistantMessageID,
            agent: loaded.agent.id,
            model: loaded.model,
            quotaPrimary: fallback ? first.model.ref : undefined,
            prepared: {
              ...prepared,
              // A tool call can arrive during a reload; its permission check reads the session's agent.
              executeTool: (call) => plugins.awaitActivation.pipe(Effect.andThen(prepared.executeTool(call))),
            },
            ...(endsTurnTool === undefined ? {} : { endsTurnTool }),
            retryAttempt,
            retry: (cause, error, proposed, clean) =>
              Effect.gen(function* () {
                const failed = usageStep.failure()
                if (expected) return { retry: false as const }
                const attempt =
                  clean &&
                  !fallback &&
                  failed?.assistantMessageID === assistantMessageID &&
                  failed.sessionID === sessionID &&
                  UsageRecovery.limited(error)
                    ? failed
                    : undefined
                const settings =
                  attempt || error.type === "provider.quota" || error.type === "provider.go-limit"
                    ? yield* quota.strategies({ scope: "session", sessionID })
                    : null
                const strategies = !settings?.some((row) => row.policy?.strategiesEnabled === false)
                const initial = strategies && attempt ? yield* recovery.observe(attempt) : undefined
                const exhausted = !!initial?.empty.size
                const quotaDelay =
                  initial && recovery.state().wait
                    ? RecoveryWindows.delay(initial, yield* Clock.currentTimeMillis)
                    : undefined
                const decision = yield* retry.decide({
                  cause,
                  error,
                  agent: loaded.agent.id,
                  model: loaded.model.ref,
                  hook: prepared.retry,
                  retry: proposed,
                  subscription:
                    strategies &&
                    clean &&
                    (exhausted ||
                      (recoverQuota && (error.type === "provider.quota" || error.type === "provider.go-limit")))
                      ? Effect.gen(function* () {
                          if (!recoverQuota) return "stop" as const
                          recoverQuota = false
                          const rejectedAt = yield* Clock.currentTimeMillis
                          const read = quota.strategies({ scope: "session", sessionID })
                          const policy = Strategies.policy(settings)
                          if (!policy) return exhausted ? ("stop" as const) : undefined
                          const manual = policy.profile === "manual"
                          if (manual) allowResume = false
                          const requested =
                            exhausted && quotaDelay === undefined
                              ? undefined
                              : quotaDelay === undefined
                                ? error.retryAfterMs
                                : Math.max(quotaDelay, error.retryAfterMs ?? 0)
                          if (error.type !== "provider.quota" && error.type !== "provider.go-limit") {
                            const delay = Strategies.wait(settings, requested)
                            if (manual || !delay) return "stop" as const
                            return delay
                          }
                          const cards = loaded.model.routeGroup
                            ? []
                            : yield* quota.snapshot({ alternativesFor: loaded.model.ref.providerID })
                          const options = loaded.model.routeGroup
                            ? []
                            : Strategies.candidates(
                                yield* catalog.available(),
                                loaded.model.ref,
                                cards ?? [],
                                estimate.measured + estimate.estimated,
                                SessionModelRequest.hasMedia(prepared.request.messages) ? "continuation" : "text",
                                policy.providers,
                              ).filter((option) => error.type !== "provider.go-limit" || option.action !== "free")
                          const account =
                            error.type === "provider.go-limit"
                              ? undefined
                              : (loaded.model.codexAccount ?? loaded.model.glmAccount)
                          const delay = Strategies.wait(settings, requested)
                          let choice: string | undefined
                          let selected = options.at(0)
                          if (manual) {
                            const provider = loaded.model.ref.providerID
                            const preview =
                              account && Strategies.enabled(settings, "autoReset")
                                ? yield* quota.preview(account)
                                : undefined
                            const matching = cards?.filter((card) => card.providerID === provider)
                            const count =
                              preview?.available ??
                              (matching?.length === 1 && !matching[0]?.stale ? matching[0]?.banked?.count : undefined)
                            const inventory = provider !== "claude-agent" && provider !== "anthropic"
                            const actions = [
                              ...options.map(({ ref }) => ({
                                value: `${ref.providerID}/${ref.id}`,
                                label: `${ref.providerID}/${ref.id}`,
                              })),
                              ...(preview?.ready
                                ? [{ value: "reset", label: loaded.model.glmAccount ? "GLM ↻" : "Codex ↻" }]
                                : []),
                              ...(delay ? [{ value: "wait", label: `⏱ ${Math.ceil(delay / 1000)} s` }] : []),
                              { value: "cancel", label: "×" },
                            ]
                            const response = yield* forms
                              .ask({
                                sessionID,
                                title: provider,
                                metadata: { kind: "question", quota: true, count, retryAfterMs: requested },
                                fields: [
                                  {
                                    type: "string",
                                    key: "recovery",
                                    title: provider,
                                    required: true,
                                    description: `${provider}${inventory ? ` · ↻ ${count ?? "?"}` : ""} · ⏱ ${requested === undefined ? "?" : Math.ceil(requested / 1000) + " s"}`,
                                    options: actions,
                                  },
                                ],
                              })
                              .pipe(Effect.orDie)
                            if (response.status === "cancelled") return "stop" as const
                            const answer = response.answer.recovery
                            if (
                              answer === "cancel" ||
                              typeof answer !== "string" ||
                              !actions.some((action) => action.value === answer)
                            )
                              return "stop" as const
                            selected = options.find(({ ref }) => `${ref.providerID}/${ref.id}` === answer)
                            choice = selected?.action ?? answer
                            if (Strategies.policy(yield* read)?.profile !== policy.profile) return "stop" as const
                          }
                          const retryDelay = yield* Strategies.retry(
                            read,
                            requested,
                            account
                              ? quota.recover(sessionID, "autoReset", account, assistantMessageID, policy.profile)
                              : undefined,
                            (action) => {
                              const target = manual ? selected : options.find((option) => option.action === action)
                              if (!target || target.action !== action) return false
                              fallback = { ref: target.ref, failure: new StepFailedError({ error }) }
                              return true
                            },
                            choice,
                          )
                          // Retry-After runs during quota refresh and any manual choice.
                          // Apply the configured wait limit to the original delay above.
                          if (retryDelay === "stop" || (manual && retryDelay === undefined)) {
                            allowResume = false
                            return "stop" as const
                          }
                          if (fallback) return "switch" as const
                          if (retryDelay === undefined && exhausted) return "stop" as const
                          if (!retryDelay) return retryDelay
                          return Math.max(0, rejectedAt + retryDelay - (yield* Clock.currentTimeMillis))
                        })
                      : undefined,
                })
                if (
                  !decision.retry &&
                  allowResume &&
                  attempt &&
                  !fallback &&
                  input.execution &&
                  initial &&
                  (error.type !== "provider.rate-limit" || exhausted)
                ) {
                  yield* recovery.arm({
                    execution: input.execution,
                    step,
                    attempt,
                    initial,
                    model: loaded.model.ref,
                    session: loaded.session,
                    error,
                  })
                }
                if (decision.retry && attempt && !fallback && decision.delay > 0) quotaHold = true
                if (decision.retry && attempt && quotaDelay && !fallback && userMessageID) {
                  usageStep.expected = {
                    step,
                    model: loaded.model.ref,
                    connectionID: attempt.connectionID,
                    group: loaded.model.routeGroup,
                    agent: loaded.agent.id,
                    userMessageID,
                    valid: Effect.sync(() => !lifecycle.isClosed() && recovery.state().wait),
                  }
                }
                return decision
              }),
            recoverContinuation,
            firstPrompt,
            recoverOverflow: Effect.suspend(() =>
              recoverOverflow && !firstPrompt
                ? compaction
                    .compact({ reason: "overflow", context: loaded, estimate })
                    .pipe(Effect.map((result) => result.status === "completed"))
                : Effect.succeed(false),
            ),
            recoverMedia: (failure, request) =>
              Effect.sync(() => {
                if (mediaRecoveries <= 0) return false
                const media = SessionModelRequest.measureMedia(request.messages)
                if (failure.details.kind === "media-limit") {
                  const detail = [failure.message, failure.reason.body]
                    .filter((v): v is string => Boolean(v))
                    .join("\n")
                  return mediaLimits.recordCountFailure(sessionID, loaded.model, detail, media.counts)
                }
                return mediaLimits.recordPayloadFailure(sessionID, loaded.model, media.bytes)
              }),
            recoverSignature: Effect.sync(() => {
              if (!recoverSignature) return false
              signatures.reject(loaded.model)
              return true
            }),
          })
          .pipe(Effect.provideService(Environment.CurrentWorkingDirectory, activeCwd))
        retryAttempt = undefined
        const completed = yield* SessionStep.Outcome.$match(outcome, {
          Completed: Effect.fnUntraced(function* (outcome) {
            // The Session is about to go idle, which leaves the background summary time to finish.
            if (!outcome.needsContinuation)
              yield* compaction.precompute(
                store.context(sessionID).pipe(Effect.map((messages) => ({ ...loaded, messages }))),
              )
            return outcome.needsContinuation
          }),
          Retry: Effect.fnUntraced(function* (outcome) {
            retryAttempt = outcome.decision.attempt
            const account = loaded.model.codexAccount ?? loaded.model.glmAccount
            yield* retry
              .wait({
                decision: outcome.decision,
                error: outcome.error,
                assistantMessageID,
                commit: quotaHold ? () => store.holdQuota(sessionID, true) : undefined,
                restored:
                  outcome.error.type === "provider.quota" && account
                    ? quota.restoredAfter(account, dispatched)
                    : undefined,
              })
              .pipe(
                Effect.onInterrupt(() =>
                  outcome.freshAssistant || interruption?.() === "shutdown"
                    ? Effect.void
                    : settleAssistant(sessionID, assistantMessageID),
                ),
              )
            if (outcome.freshAssistant) assistantMessageID = SessionMessage.ID.create()
          }),
          OutputLimit: Effect.fn("SessionRunner.continueOutputLimit")(function* (outcome) {
            // The current response is included. User input or any other finish breaks the streak.
            const recent = yield* db
              .select({
                type: SessionMessageTable.type,
                finish: sql<string | null>`json_extract(${SessionMessageTable.data}, '$.finish')`,
              })
              .from(SessionMessageTable)
              .where(
                and(
                  eq(SessionMessageTable.session_id, sessionID),
                  inArray(SessionMessageTable.type, ["user", "assistant"]),
                ),
              )
              .orderBy(desc(SessionMessageTable.seq))
              .limit(3)
              .all()
              .pipe(Effect.orDie)
            const exhausted =
              recent.length === 3 && recent.every((row) => row.type === "assistant" && row.finish === "length")
            if (exhausted)
              return yield* new StepFailedError({
                error: {
                  type: "output-limit",
                  message: "Response still truncated after two output token limit continuations",
                },
              })
            if (outcome.needsContinuation) return true
            yield* bus.publish(SessionEvent.Synthetic, { sessionID, text: CONTINUE_AFTER_OUTPUT_LIMIT })
            assistantMessageID = SessionMessage.ID.create()
          }),
          Compacted: Effect.fnUntraced(function* () {
            recoverOverflow = false
            mediaLimits.clearSession(sessionID)
            assistantMessageID = SessionMessage.ID.create()
          }),
          TrimMedia: Effect.fnUntraced(function* () {
            mediaRecoveries--
          }),
          RequireSignature: Effect.fnUntraced(function* () {
            recoverSignature = false
          }),
          RecoverFull: Effect.fnUntraced(function* () {
            recoverContinuation = false
          }),
        })
        if (completed !== undefined) return completed
      }
    })

    const settleStaleCompactions = Effect.fn("SessionRunner.settleStaleCompactions")(function* (
      sessionID: SessionSchema.ID,
    ) {
      // A process death skips compaction finalizers. Include orphans behind a
      // completed checkpoint, and settle newest first to match event projection.
      const rows = yield* db
        .select()
        .from(SessionMessageTable)
        .where(
          and(
            eq(SessionMessageTable.session_id, sessionID),
            eq(SessionMessageTable.type, "compaction"),
            sql`json_extract(${SessionMessageTable.data}, '$.status') = 'running'`,
          ),
        )
        .orderBy(desc(SessionMessageTable.seq))
        .all()
        .pipe(Effect.orDie)
      for (const row of rows) {
        const message = yield* SessionHistory.decodeMessageRow(row)
        if (message.type !== "compaction") continue
        yield* bus.publish(SessionEvent.Compaction.Failed, {
          sessionID,
          reason: message.reason,
          inputID: message.id,
          error: { type: "compaction.interrupted", message: "Compaction was interrupted" },
        })
      }
    })

    const settleStaleToolCalls = Effect.fn("SessionRunner.settleStaleToolCalls")(function* (
      sessionID: SessionSchema.ID,
    ) {
      for (const message of yield* SessionHistory.incompleteAssistants(db, sessionID)) {
        if (message.type !== "assistant") continue
        for (const tool of message.content) {
          if (tool.type !== "tool" || (tool.state.status !== "streaming" && tool.state.status !== "running")) continue
          const metadata = tool.state.status === "running" ? tool.state.metadata : undefined
          const childID =
            tool.name === "subagent" && typeof metadata?.sessionID === "string" ? metadata.sessionID : undefined
          yield* bus.publish(SessionEvent.Tool.Failed, {
            sessionID,
            assistantMessageID: message.id,
            id: tool.id,
            error: {
              type: "aborted",
              message: `Tool execution interrupted: ${tool.name}${childID ? ` (sessionID: ${childID})` : ""}`,
            },
            ...(metadata && Object.keys(metadata).length > 0 ? { metadata } : {}),
            executed: tool.executed === true,
          })
        }
        yield* settleAssistant(sessionID, message.id)
      }
    })

    return Service.of({
      drain: (input) => drain(input).pipe(Effect.annotateSpans("session.id", input.sessionID)),
    })
  }),
)

export const node = makeLocationNode({
  service: Service,
  layer,
  deps: [
    Bus.node,
    App.node,
    Global.node,
    Environment.node,
    Flag.node,
    Quota.node,
    UsageRecovery.node,
    Model.node,
    Form.node,
    LocationLifecycle.node,
    Environments.node,
    aiClient,
    SessionContext.node,
    SessionModelTransport.node,
    SessionStore.node,
    SessionInbox.node,
    SessionCompaction.node,
    Plugin.node,
    PluginHooks.node,
    Job.node,
    SessionTitle.node,
    MediaLimit.node,
    ThinkingSignature.node,
    Snapshot.node,
    PersistentPty.node,
    ServerHandoff.node,
    CodeModeRepl.node,
    ToolOutput.node,
    Database.node,
  ],
})
