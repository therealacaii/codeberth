import { expect } from "bun:test"
import path from "node:path"
import { Database } from "@opencode/core/database/database"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Location } from "@opencode/core/location"
import { AbsolutePath } from "@opencode/core/schema"
import { Model } from "@opencode/core/model"
import { Session } from "@opencode/core/session"
import { SessionExecution } from "@opencode/core/session/execution"
import { SessionProjector } from "@opencode/core/session/projector"
import { SessionTable } from "@opencode/core/session/sql"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { UsageBudget } from "@opencode/core/usage/budget"
import { Provider } from "@opencode/schema/provider"
import { UsageHistory } from "@opencode/core/usage/history"
import { UsagePrivacy } from "@opencode/core/usage/privacy"
import { UsageMeasure } from "@opencode/core/usage/measure"
import type { UsageLedger } from "@opencode/core/usage/ledger"
import { Integration } from "@opencode/schema/integration"
import { SessionID } from "@opencode/schema/session-id"
import { SessionMessage } from "@opencode/schema/session-message"
import { WorkspaceID } from "@opencode/schema/workspace-id"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { Global } from "@opencode/util/global"
import { Effect } from "effect"
import { sql } from "drizzle-orm"
import { tmpdir } from "./fixture/tmpdir"
import { initRepo } from "./fixture/git"
import { offlineModels } from "./fixture/models"
import { it } from "./lib/effect"

const open = (dir: string, workspaceID?: WorkspaceID, folder = dir) =>
  AppNodeBuilder.build(
    LayerNode.group([
      UsageHistory.node,
      UsageRegistry.identity,
      UsageBudget.node,
      UsagePrivacy.node,
      Database.node,
      Location.node,
    ]),
    [
      Global.node.replace(Global.layerWith({ data: path.join(dir, "data"), config: path.join(dir, "config") })),
      Database.node.replace(Database.configured({ path: "opencode.db" })),
      Location.node.replace(Location.boundNode({ directory: AbsolutePath.make(folder), workspaceID })),
    ],
  )

it.live("privacy survives a restart and prevents reimport without changing a sibling folder", () =>
  Effect.gen(function* () {
    const root = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("usage-policy-")))
    const save = Effect.gen(function* () {
      const privacy = yield* UsagePrivacy.Service
      yield* privacy.change({ analytics: false }, Effect.void, () => {})
      yield* privacy.change({ days: 365 }, Effect.void, () => {})
      yield* privacy.change({ remote: false }, Effect.void, () => {})
    })
    yield* save.pipe(Effect.provide(open(root.path)))
    const read = Effect.gen(function* () {
      const privacy = yield* UsagePrivacy.Service
      const history = yield* UsageHistory.Service
      return { settings: privacy.current(), imported: yield* history.backfill(0, 1000) }
    })
    expect(yield* read.pipe(Effect.provide(open(root.path)))).toEqual({
      settings: { remote: false, analytics: false, days: 365 },
      imported: false,
    })
    expect(yield* read.pipe(Effect.provide(open(root.path, undefined, path.join(root.path, "other"))))).toEqual({
      settings: { remote: true, analytics: true, days: 90 },
      imported: true,
    })
  }),
)

it.live("archive keeps usage once; removing the chat erases usage for it and its subagents", () =>
  Effect.gen(function* () {
    const root = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("usage-session-")))
    const location = Location.Ref.make({ directory: AbsolutePath.make(root.path) })
    const layer = AppNodeBuilder.build(
      LayerNode.group([Session.node, SessionProjector.node, UsageHistory.node, Database.node]),
      [
        Location.node.replace(Location.boundNode(location)),
        SessionExecution.node.replace(SessionExecution.noopLayer),
        offlineModels,
      ],
    )
    yield* Effect.gen(function* () {
      const sessions = yield* Session.Service
      const history = yield* UsageHistory.Service
      const db = (yield* Database.Service).db
      const parent = yield* sessions.create({ location })
      const child = yield* sessions.create({ parentID: parent.id })
      const other = yield* sessions.create({ location })
      const [first, pending] = yield* Effect.forEach([parent, child, other], (session, index) =>
        Effect.gen(function* () {
          const item = {
            id: `request-${index}`,
            sessionID: session.id,
            projectID: session.projectID,
            assistantMessageID: SessionMessage.ID.create(),
            stepID: `step-${index}`,
            connectionID: "demo",
            modelID: Model.ID.make("demo"),
            operation: "chat",
            number: 1,
            started: 100 + index,
            ended: 140,
            outcome: "completed",
            spend: { total: 17 },
          } satisfies UsageLedger.Attempt
          yield* history.start(item)
          if (session !== child) yield* history.finish(item)
          return item
        }),
      )
      for (const action of [sessions.archive, sessions.unarchive, sessions.archive]) {
        yield* action(parent.id)
        expect(yield* history.totals(0, 1000)).toMatchObject({ attempts: 3, steps: 3, tokens: 34 })
      }
      const grandchild = yield* sessions.create({ parentID: child.id })
      const compact = {
        ...first,
        id: "compact",
        sessionID: grandchild.id,
        operation: "compaction" as const,
        spend: { total: 99, usd: 1.25, pricing: "provider" as const },
        started: 120,
      }
      yield* history.start(compact)
      yield* history.finish(compact)
      const query = { group: "session", boundaries: [100, 121], session: parent.id, sort: "attempts" } as const
      expect((yield* history.analysis(query))?.total).toMatchObject({ total: 17, reported: null })
      const tree = yield* history.analysis({ ...query, tree: true })
      expect(tree?.total).toMatchObject({ attempts: 3, total: 116, reported: 1.25, missingTokens: 1, compactions: 1 })
      expect(tree?.rows).toMatchObject([
        { key: parent.id, parent: null, attempts: 3, total: 116 },
        { key: child.id, parent: parent.id, attempts: 2, total: 99 },
        { key: grandchild.id, parent: child.id, attempts: 1, total: 99 },
      ])
      expect((yield* history.analysis({ ...query, tree: true, session: child.id, offset: 1 }))?.rows).toMatchObject([
        { key: grandchild.id },
      ])
      expect(
        (yield* history.analysis({ ...query, group: "time", tree: true, boundaries: [100, 120, 121] }))?.rows,
      ).toMatchObject([{ total: 17 }, { total: 99 }])
      expect((yield* history.analysis({ ...query, tree: true, boundaries: [120, 121] }))?.rows).toHaveLength(3)
      yield* sessions.remove(parent.id)
      yield* history.finish(pending)
      yield* history.backfill(0, 1000)
      expect(yield* history.totals(0, 1000)).toMatchObject({ attempts: 1, tokens: 17 })
      expect((yield* history.minute(500)).get("demo")).toEqual([102])
      expect(yield* history.recent()).toMatchObject([{ sessionID: other.id }])
      const stored = JSON.stringify(yield* db.all(sql`SELECT * FROM usage_attempt`))
      for (const item of [first, pending]) {
        expect(stored).not.toContain(item.sessionID)
        expect(stored).not.toContain(item.assistantMessageID)
      }
    }).pipe(Effect.provide(layer))
  }),
)

it.live("old messages and service usage are imported once, without guessing the active connection", () =>
  Effect.gen(function* () {
    const root = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("usage-import-")))
    const expected = { messages: 1, steps: 264, attempts: 1, tokens: 263 * 15 + 31, usd: 263 * 0.25, unknownRoute: 263 }
    yield* Effect.gen(function* () {
      const location = yield* Location.Service
      const db = (yield* Database.Service).db
      const history = yield* UsageHistory.Service
      const session = {
        id: SessionID.create(),
        project_id: location.project.id,
        slug: "demo",
        version: "test",
        directory: location.directory,
        time_created: 100,
      }
      const fork = SessionID.create()
      const moved = SessionID.create()
      const outside = SessionID.create()
      yield* db
        .insert(SessionTable)
        .values([
          session,
          { ...session, id: fork, fork_session_id: session.id, time_created: 300 },
          { ...session, id: moved },
          { ...session, id: outside, directory: path.join(root.path, "another") },
        ])
        .run()
      const cost = {
        tokens: { input: 1, output: 2, reasoning: 3, cache: { read: 4, write: 5 } },
        cost: 0.25,
      }
      const data = JSON.stringify({
        ...cost,
        model: { id: "demo", providerID: "previous" },
        agent: "build",
        time: { firstToken: 210, streamed: 220 },
        content: [{ text: "private-message" }],
      })
      const live = SessionMessage.ID.create()
      yield* db.run(sql`
        INSERT INTO session_message (id, session_id, type, seq, time_created, time_updated, data) VALUES
          ('msg_first', ${session.id}, 'user', 0, 100, 100, '{}'),
          ('msg_copy', ${fork}, 'assistant', 1, 200, 200, ${data}),
          ('msg_compact', ${fork}, 'compaction', 2, 400, 400, ${data}),
          ('msg_outside', ${outside}, 'assistant', 1, 200, 200, ${data}),
          ('msg_before', ${moved}, 'assistant', 1, 200, 200, ${data}),
          ('msg_move', ${moved}, 'location-switched', 2, 300, 300, '{}'),
          ('msg_early', ${session.id}, 'assistant', 261, 20, 20, ${data}),
          ('msg_late', ${session.id}, 'assistant', 262, 500, 500, ${data}),
          ('msg_projection', ${session.id}, 'compaction', 263, 350, 350, ${data}),
          (${live}, ${session.id}, 'assistant', 264, 450, 450, ${data})
      `)
      yield* db.run(sql`
        WITH RECURSIVE n(i) AS (VALUES (1) UNION ALL SELECT i+1 FROM n WHERE i < 260)
        INSERT INTO session_message (id, session_id, type, seq, time_created, time_updated, data)
        SELECT 'msg_old' || i, ${session.id}, 'assistant', i, 200, 200, ${data} FROM n
      `)
      yield* db.run(sql`INSERT INTO event_sequence (aggregate_id, seq) VALUES (${session.id}, 2)`)
      yield* db.run(sql`
        INSERT INTO event (id, aggregate_id, seq, type, created, data) VALUES
          ('evt_a', ${session.id}, 1, 'session.usage.recorded.1', 300, ${JSON.stringify({ ...cost, source: "title" })}),
          ('evt_b', ${session.id}, 2, 'session.usage.recorded.1', 350, ${JSON.stringify({ ...cost, source: "compaction" })})
      `)
      const attempt = {
        id: "native",
        sessionID: session.id,
        assistantMessageID: live,
        projectID: session.project_id,
        stepID: "step",
        connectionID: "active",
        modelID: Model.ID.make("demo"),
        operation: "chat",
        number: 1,
        started: 450,
        ended: 480,
        outcome: "completed",
        spend: { total: 31 },
      } satisfies UsageLedger.Attempt
      yield* history.start(attempt)
      yield* Effect.all([history.backfill(100, 500), history.finish(attempt)], { concurrency: 2 })
      expect(yield* history.totals(0, 1000)).toMatchObject(expected)
      expect(yield* history.totals(0, 1000, "active")).toMatchObject({ steps: 1, tokens: 31 })
      const row = yield* db.get(sql`SELECT * FROM usage_attempt WHERE message_id = 'msg_old1'`)
      expect(row).toMatchObject({
        provider_id: "previous",
        model_id: "demo",
        connection_id: null,
        time_first_token: 210,
      })
      expect(JSON.stringify(row)).not.toContain("private-message")
    }).pipe(Effect.provide(open(root.path)))
    yield* Effect.gen(function* () {
      const history = yield* UsageHistory.Service
      expect(yield* history.backfill(0, 1000)).toBe(false)
      expect(yield* history.totals(0, 1000)).toMatchObject(expected)
      yield* history.prune(1000)
      expect(yield* history.backfill(0, 1000)).toBe(false)
      expect(yield* history.totals(0, 1000)).toMatchObject({ steps: 0, tokens: null })
    }).pipe(Effect.provide(open(root.path)))
  }),
)

it.live("SQLite keeps subscription equivalents and unknown prices out of API charges", () =>
  Effect.gen(function* () {
    const root = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("usage-money-")))
    yield* Effect.gen(function* () {
      const history = yield* UsageHistory.Service
      const projectID = (yield* Location.Service).project.id
      const amounts: UsageLedger.Attempt["spend"][] = [
        { pricing: "provider", usd: 0.21 },
        { pricing: "estimate", usd: 0.32 },
        { pricing: "subscription", equivalent: 1.55 },
        { pricing: "subscription" },
        { pricing: "free", usd: 0 },
        { total: 22 },
      ]
      for (const [i, spend] of amounts.entries()) {
        const row: UsageLedger.Attempt = {
          id: `test-${i}`,
          projectID,
          connectionID: "paid",
          modelID: Model.ID.make("test"),
          operation: "chat",
          stepID: `step-${i}`,
          number: 1,
          started: 10 + i,
          ended: 11 + i,
          outcome: "completed",
          spend,
        }
        yield* history.start(row)
        yield* history.finish(row)
      }
      const report = yield* history.analysis({ group: "time", boundaries: [0, 20] })
      expect(report?.total).toMatchObject({
        reported: 0.21,
        estimate: 0.32,
        equivalent: 1.55,
        planRequests: 2,
        freeRequests: 1,
        unpriced: 1,
        historical: null,
      })
      expect(yield* history.totals(10, 15, "paid")).toMatchObject({ usd: 0.53, unpriced: 0 })
      expect(yield* history.totals(10, 16, "paid")).toMatchObject({ usd: 0.53, unpriced: 1 })
      const readings = UsageMeasure.activity("paid", (yield* history.activity(20, 0)).get("paid")!, 20, 0)
      expect(readings.filter((r) => r.resource === "spend").map((r) => [r.meter ?? r.unit, r.used])).toEqual([
        ["currency", 0.21],
        ["currency", 0.32],
        ["equivalent", 1.55],
        ["planRequests", 2],
        ["freeRequests", 1],
        ["requests", 1],
      ])
    }).pipe(Effect.provide(open(root.path)))
  }),
)

it.live("a background summary settles once across retries and cannot recreate erased attempts", () =>
  Effect.gen(function* () {
    const root = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("usage-summary-")))
    yield* Effect.gen(function* () {
      const location = yield* Location.Service
      const history = yield* UsageHistory.Service
      const summary = { id: "summary", trigger: "idle", created: 0 } as const
      for (const number of [1, 2]) {
        const row = {
          id: `request-${number}`,
          projectID: location.project.id,
          modelID: Model.ID.make("demo"),
          connectionID: "demo",
          operation: "compaction",
          stepID: "step",
          number,
          started: 100 * number,
          ended: 100 * number + 50,
          outcome: number === 1 ? "failed" : "completed",
          summary,
        } satisfies UsageLedger.Attempt
        yield* history.start(row)
        yield* history.finish(row)
      }
      yield* history.summary(summary.id, { ready: 260 })
      expect((yield* history.recent()).map((row) => row.summary?.outcome)).toEqual([undefined, undefined])
      yield* history.summary(summary.id, { wait: 12, outcome: "applied" })
      yield* history.summary(summary.id, { outcome: "cancelled" })
      const applied = { ...summary, ready: 260, wait: 12, outcome: "applied" } as const
      expect((yield* history.recent()).map((row) => row.summary)).toEqual([applied, applied])
      expect((yield* history.analysis({ group: "summary", boundaries: [0, 1000] }))?.rows).toMatchObject([
        { key: "applied", attempts: 2, steps: 1 },
      ])
      yield* history.prune(1000)
      yield* history.summary(summary.id, { outcome: "stale" })
      expect(yield* history.recent()).toEqual([])
    }).pipe(Effect.provide(open(root.path)))
  }),
)

it.live("generation retries survive reopening without reclassifying old rows or charging twice", () =>
  Effect.gen(function* () {
    const root = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("usage-generation-")))
    const projectID = yield* Location.Service.pipe(
      Effect.map((location) => location.project.id),
      Effect.provide(open(root.path)),
    )
    const row = {
      id: "legacy",
      projectID,
      connectionID: "demo",
      modelID: Model.ID.make("demo"),
      operation: "generate",
      stepID: "step",
      number: 1,
      started: 100,
      ended: 200,
      outcome: "failed",
    } as const
    const retry = {
      ...row,
      id: "fallback",
      number: 2,
      started: 201,
      ended: 250,
      outcome: "completed",
      generateReason: "programmatic",
      generationID: "job",
      generationRetry: "schema",
      toolChoiceFallback: true,
      spend: { pricing: "provider", usd: 1 },
    } as const
    yield* Effect.gen(function* () {
      const history = yield* UsageHistory.Service
      for (const item of [row, retry, retry]) {
        yield* history.start(item)
        yield* history.finish(item)
      }
    }).pipe(Effect.provide(open(root.path)))
    yield* Effect.gen(function* () {
      const history = yield* UsageHistory.Service
      const rows = yield* history.recent()
      expect(rows).toMatchObject([row, retry])
      expect(rows[0]?.generateReason).toBeUndefined()
      expect(rows[0]?.spend).toBeUndefined()
      expect(
        (yield* history.analysis({ group: "generation", boundaries: [0, 1000], ascending: true }))?.rows,
      ).toMatchObject([
        { key: "unknown", attempts: 1 },
        { key: "programmatic", attempts: 1 },
      ])
      expect(yield* history.totals(0, 1000)).toMatchObject({ attempts: 2, steps: 1, usd: 1 })
    }).pipe(Effect.provide(open(root.path)))
  }),
)

it.live("clearing a folder after git init does not move earlier charges to its new project budget", () =>
  Effect.gen(function* () {
    const root = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("usage-project-")))
    const previous = yield* Effect.gen(function* () {
      const location = yield* Location.Service
      const history = yield* UsageHistory.Service
      const row = {
        id: "before-git",
        projectID: location.project.id,
        connectionID: "demo",
        modelID: Model.ID.make("demo"),
        operation: "chat",
        stepID: "step",
        number: 1,
        started: 100,
        ended: 200,
        outcome: "completed",
        spend: { pricing: "provider", usd: 2 },
      } satisfies UsageLedger.Attempt
      yield* history.start(row)
      yield* history.finish(row)
      return location.project.id
    }).pipe(Effect.provide(open(root.path)))
    yield* Effect.promise(() => initRepo(root.path))
    yield* Effect.gen(function* () {
      const location = yield* Location.Service
      expect(location.project.id).not.toBe(previous)
      const budget = yield* UsageBudget.Service
      const privacy = yield* UsagePrivacy.Service
      for (const scope of ["total", "project"] as const)
        yield* budget.change({ scope, period: "day", change: { limit: 1, hard: false } }, [])
      const amounts = budget.list(300, []).pipe(Effect.map((rows) => rows.map((row) => row.used)))
      expect(yield* amounts).toEqual([2, 0])
      yield* privacy.change({ clear: true }, budget.preserve(300), () => {})
      expect(yield* amounts).toEqual([2, 0])
    }).pipe(Effect.provide(open(root.path)))
  }),
)

it.live("budget-only charges keep their start period even when the next period settles first", () =>
  Effect.gen(function* () {
    const root = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("usage-rollover-")))
    yield* Effect.gen(function* () {
      const budget = yield* UsageBudget.Service
      const location = yield* Location.Service
      const boundary = Date.UTC(2026, 5, 1) // Monday, first of the month
      const periods = ["day", "week", "month"] as const
      const change = Effect.fn(function* (limit: number) {
        for (const period of periods)
          yield* budget.change({ scope: "total", period, change: { limit, hard: true } }, [])
      })
      const debit = (started: number, ended: number, usd: number) =>
        budget.debit({
          id: `test-${started}`,
          stepID: `step-${started}`,
          connectionID: "demo",
          budgetOwner: "demo",
          providerID: Provider.ID.make("test"),
          projectID: location.project.id,
          modelID: Model.ID.make("demo"),
          operation: "chat",
          number: 1,
          started,
          ended,
          outcome: "completed",
          spend: { pricing: "provider", usd },
        })
      yield* change(2)
      yield* debit(boundary - 3, boundary - 2, 1)
      yield* debit(boundary, boundary + 1, 0.25)
      yield* debit(boundary - 1, boundary + 2, 0.5)
      yield* change(1)
      const rows = yield* budget.list(boundary + 2, [])
      expect(rows).toHaveLength(3)
      for (const row of rows) expect(row).toMatchObject({ used: 0.25, previous: 1.5 })
      expect(yield* budget.blocked(boundary + 2, { budgetOwner: "demo" })).toBe(false)
      yield* debit(boundary + 3, boundary + 4, 0.75)
      expect(yield* budget.blocked(boundary + 4, { budgetOwner: "demo" })).toBe(true)
      const tomorrow = boundary + 86_400_000
      yield* debit(tomorrow - 1, tomorrow, 0.5)
      expect((yield* budget.list(tomorrow, [])).find((row) => row.period === "day")).toMatchObject({
        used: 0,
        previous: 1.5,
      })
    }).pipe(Effect.provide(open(root.path)))
  }),
)

it.live("budgets count confirmed charges across local folders without sharing history or crossing workspaces", () =>
  Effect.gen(function* () {
    const root = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("usage-budget-")))
    const sibling = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("usage-sibling-")))
    const start = Date.UTC(2026, 2, 1)
    const hour = 3_600_000
    const now = start + 2 * hour
    const providerID = Provider.ID.make("test")
    const integrationID = Integration.ID.make("test")
    const route = { integrationID }
    const account = Effect.gen(function* () {
      const identify = yield* UsageRegistry.Identity
      const connection = {
        ...identify(route),
        providerID,
        integrationID,
        name: "Demo",
        method: "keyless" as const,
        active: true,
        needsAuth: false,
      }
      const budgetOwner = identify(route, "budget").id
      return { entries: [{ connection, route }], dispatch: { budgetOwner, providerID }, connectionID: connection.id }
    })
    yield* Effect.gen(function* () {
      const budget = yield* UsageBudget.Service
      const history = yield* UsageHistory.Service
      const location = yield* Location.Service
      const { entries, dispatch, connectionID } = yield* account
      const change = { limit: 6, hard: false }
      expect(yield* budget.change({ scope: "account", period: "week", connectionID: "other", change }, entries)).toBe(
        false,
      )
      expect(yield* budget.change({ scope: "total", period: "day", change }, entries)).toBe(true)
      expect(yield* budget.change({ scope: "project", period: "day", change }, entries)).toBe(true)
      expect(yield* budget.change({ scope: "provider", period: "month", connectionID, change }, entries)).toBe(true)
      expect(yield* budget.change({ scope: "account", period: "week", connectionID, change }, entries)).toBe(true)
      const add = Effect.fn(function* (started: number, usd: number, pricing: "provider" | "estimate" = "provider") {
        const row: UsageLedger.Attempt = {
          ...dispatch,
          connectionID,
          projectID: location.project.id,
          id: `test-${started}`,
          operation: "chat",
          modelID: Model.ID.make("demo"),
          stepID: `s-${started}`,
          number: 1,
          started,
          ended: started,
          outcome: "completed",
          spend: { pricing, usd },
        }
        yield* history.start(row)
        yield* history.finish(row)
      })
      expect((yield* budget.list(now, entries))[0].daily).toBeUndefined()
      yield* add(start - 1, 4)
      yield* add(start, 1)
      yield* add(start + 1, 60, "estimate")
      yield* add(start + hour, 1)
      expect((yield* budget.list(now, entries))[0].hourly).toBeUndefined()
      yield* add(now, 1)
      yield* add(now + 1, 30)
      const rows = yield* budget.list(now, [...entries, ...entries])
      expect(rows).toHaveLength(4)
      expect(rows.find((row) => row.scope === "total")).toMatchObject({
        start,
        used: 3,
        previous: 4,
        samples: 3,
        unconfirmed: 1,
        hourly: 1.5,
        daily: 36,
        exhaustedAt: start + 4 * hour,
        resetAt: start + 24 * hour,
      })
      expect(rows.find((row) => row.scope === "provider")).toMatchObject({
        start,
        previous: 4,
        used: 3,
        resetAt: Date.UTC(2026, 3, 1),
      })
      expect(rows.find((row) => row.scope === "account")).toMatchObject({
        start: Date.UTC(2026, 1, 23),
        used: 7,
        resetAt: Date.UTC(2026, 2, 2),
      })
      expect(yield* budget.blocked(now, dispatch)).toBe(false)
      yield* budget.change(
        { scope: "account", connectionID, period: "week", change: { limit: 7, hard: true } },
        entries,
      )
      expect(yield* budget.blocked(now, dispatch)).toBe(true)
      expect(yield* budget.blocked(now, { ...dispatch, budgetOwner: "replacement" })).toBe(false)
      expect(yield* budget.blocked(start + 24 * hour, dispatch)).toBe(false)
      const tomorrow = start + 24 * hour
      yield* budget.change({ scope: "project", period: "day", change: { limit: 0.8, hard: true } }, entries)
      yield* add(tomorrow, 0)
      yield* add(tomorrow + hour, 0)
      yield* add(tomorrow + 2 * hour, 0)
      expect((yield* budget.list(tomorrow + 2 * hour, entries))[0].exhaustedAt).toBeUndefined()
      yield* add(tomorrow + 3 * hour, 0.1)
      yield* add(tomorrow + 4 * hour, 0.7)
      expect(yield* budget.blocked(tomorrow + 4 * hour, dispatch)).toBe(true)
      expect((yield* budget.list(tomorrow + 4 * hour, entries))[0].used).toBe(0.8)
    }).pipe(Effect.provide(open(root.path)))
    yield* Effect.gen(function* () {
      const budget = yield* UsageBudget.Service
      const history = yield* UsageHistory.Service
      const { entries, dispatch, connectionID } = yield* account
      expect(yield* history.recent()).toEqual([])
      const rows = yield* budget.list(now, entries)
      expect(rows.map((row) => row.scope).sort()).toEqual(["account", "provider", "total"])
      expect(rows.find((row) => row.scope === "total")?.used).toBe(3)
      expect(yield* budget.blocked(now, dispatch)).toBe(true)
      expect(yield* budget.change({ scope: "account", connectionID, period: "week", change: null }, entries)).toBe(true)
      expect(yield* budget.blocked(now, dispatch)).toBe(false)
    }).pipe(Effect.provide(open(root.path, undefined, sibling.path)))
    yield* Effect.gen(function* () {
      const budget = yield* UsageBudget.Service
      expect(yield* budget.list(now, (yield* account).entries)).toEqual([])
    }).pipe(Effect.provide(open(root.path, WorkspaceID.make("wrk_other"))))
  }),
)

it.live("SQLite retries, repeated delivery, restart, other workspace, interrupted calls and retention", () =>
  Effect.gen(function* () {
    const root = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("usage-db-")))
    const attempt = Effect.gen(function* () {
      const location = yield* Location.Service
      const identify = yield* UsageRegistry.Identity
      return {
        id: "request",
        projectID: location.project.id,
        connectionID: identify({ integrationID: Integration.ID.make("test") }).id,
        modelID: Model.ID.make("demo"),
        operation: "text",
        stepID: "one",
        number: 1,
        started: 100,
        ended: 400,
        firstToken: 200,
        outcome: "completed",
        spend: { input: 24, read: 6, output: 10, total: 34, usd: 1.27, pricing: "provider" },
      } satisfies UsageLedger.Attempt
    })
    const original = yield* Effect.gen(function* () {
      const history = yield* UsageHistory.Service
      const row = yield* attempt
      yield* history.start(row)
      yield* history.finish(row)
      yield* history.start({ ...row, number: 2, id: "unfinished", started: 500 })
      return row
    }).pipe(Effect.provide(open(root.path)))
    const check = Effect.gen(function* () {
      const history = yield* UsageHistory.Service
      const row = yield* attempt
      expect(row.connectionID).toBe(original.connectionID)
      yield* history.start(row)
      yield* history.finish({ ...row, spend: { total: 200 } })
      expect(yield* history.totals(0, 1000)).toMatchObject({
        steps: 1,
        attempts: 2,
        retries: 1,
        tokens: 34,
        usd: 1.27,
        unknownRoute: 0,
      })
      expect(yield* history.totals(0, 1000, "another")).toMatchObject({ attempts: 0, tokens: null })
      const report = yield* history.analysis({ boundaries: [0, 100, 500, 501], group: "time" })
      expect(report?.total).toMatchObject({
        attempts: 2,
        steps: 1,
        retries: 1,
        reported: 1.27,
        estimate: null,
        unpriced: 1,
        cacheShare: 0.25,
        ttft: 100,
        latency: 300,
        speed: 50,
      })
      expect(report?.rows).toMatchObject([
        { key: "0", attempts: 0, unpriced: 0, total: null },
        { key: "100", attempts: 1, total: 34, cacheShare: 0.25, reported: 1.27 },
        { key: "500", attempts: 1, total: null, unpriced: 1 },
      ])
      expect(yield* history.analysis({ boundaries: [0, 500, 500], group: "time" })).toBeNull()
      expect(
        (yield* history.analysis({ boundaries: [0, 501], group: "model", connection: row.connectionID }))?.rows,
      ).toMatchObject([{ key: "demo", attempts: 2 }])
      expect((yield* history.analysis({ boundaries: [0, 501], group: "connection", model: "another" }))?.rows).toEqual(
        [],
      )
      expect((yield* history.minute(60_100)).get(row.connectionID)).toEqual([500])
      expect((yield* history.activity(60_100, 0)).get(row.connectionID)).toMatchObject([
        { modelID: row.modelID, today: 2, minute: null, tokens: 34, last: 500 },
      ])
      expect((yield* history.activity(500, 500)).get(row.connectionID)).toMatchObject([
        { today: 1, minute: 34, tokens: null },
      ])
      expect((yield* history.recent())[1]).toMatchObject({ outcome: "interrupted", spend: undefined })
    })
    yield* check.pipe(Effect.provide(open(root.path)))
    yield* check.pipe(Effect.provide(open(root.path)))
    yield* Effect.gen(function* () {
      const history = yield* UsageHistory.Service
      expect((yield* attempt).connectionID).not.toBe(original.connectionID)
      expect(yield* history.recent()).toEqual([])
      expect((yield* history.minute(1000)).size).toBe(0)
      expect((yield* history.activity(1000, 0)).size).toBe(0)
    }).pipe(Effect.provide(open(root.path, WorkspaceID.make("wrk_other"))))
    yield* Effect.gen(function* () {
      const history = yield* UsageHistory.Service
      const db = (yield* Database.Service).db
      const plan = yield* db.all<{ detail: string }>(sql`
        EXPLAIN QUERY PLAN SELECT connection_id, time_started FROM usage_attempt
        WHERE scope = 'one' AND time_started > 100 AND time_started <= 60100 ORDER BY time_started
      `)
      expect(plan.some((row) => row.detail.includes("usage_scope_time_idx"))).toBe(true)
      const cheaper = {
        ...original,
        id: "cheaper",
        modelID: Model.ID.make("small"),
        spend: { ...original.spend, usd: 0.1 },
      }
      yield* history.start(cheaper)
      yield* history.finish(cheaper)
      yield* history.start({ ...original, id: "unknown", modelID: Model.ID.make("unknown") })
      const query = { boundaries: [0, 501], group: "model", sort: "reported" } as const
      expect((yield* history.analysis(query))?.rows.map((row) => row.key)).toEqual(["demo", "small", "unknown"])
      expect((yield* history.analysis({ ...query, ascending: true, offset: 1 }))?.rows.map((row) => row.key)).toEqual([
        "demo",
        "unknown",
      ])
      for (let i = 1; i <= 6; i++) {
        const row = {
          ...original,
          id: `many-${i}`,
          modelID: Model.ID.make(`many-${i}`),
          spend: { ...original.spend, usd: i },
        }
        yield* history.start(row)
        yield* history.finish(row)
      }
      const leaders = yield* history.analysis({ ...query, top: true })
      expect(leaders?.rows.map((row) => row.reported)).toEqual([6, 5, 4, 3, 2])
      expect(leaders?.others).toMatchObject({ attempts: 5, steps: 1, missingTokens: 2, total: 102 })
      expect(leaders?.others?.reported).toBeCloseTo(2.37)
      expect(leaders?.total.attempts).toBe(10)
      yield* history.prune(501)
      yield* history.finish(original)
      expect(yield* history.recent()).toEqual([])
    }).pipe(Effect.provide(open(root.path)))
  }),
)
