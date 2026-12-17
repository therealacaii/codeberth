import { expect, test } from "bun:test"
import { chmod } from "node:fs/promises"
import { Credential } from "@opencode/core/credential"
import { Flag } from "@opencode/core/flag"
import { Integration } from "@opencode/core/integration"
import { KV } from "@opencode/core/kv"
import { Plugin } from "@opencode/core/plugin"
import { PluginHost } from "@opencode/core/plugin/host"
import { AntigravityPlugin } from "@opencode/core/plugin/provider/antigravity"
import { Strategies } from "@opencode/core/quota/strategies"
import { AntigravityUsage } from "@opencode/core/usage/antigravity"
import { UsageMeasure } from "@opencode/core/usage/measure"
import { UsageMonitor } from "@opencode/core/usage/service"
import { UsageSubscriptions } from "@opencode/core/usage/subscriptions"
import { Global } from "@opencode/util/global"
import { Effect, Fiber, Schedule, Schema } from "effect"
import { TestClock } from "effect/testing"
import { withEnv } from "./fixture/env"
import { tmpdirScoped } from "./fixture/tmpdir"
import { it } from "./lib/effect"
import { makePluginTestLayer } from "./plugin/fixture"

const now = Date.parse("2026-12-06T15:00:00Z")
function response(groups: unknown[]) {
  return JSON.stringify({ status: "SUCCESS", command: { name: "usage", data: { groups } } })
}

// Public CLI shape: spacering-net/codeg@10261bd9, agy_usage.json. No account data.
test("Antigravity keeps independent family windows and never proposes the agent as a model fallback", () => {
  const text = response([
    {
      name: "Claude and GPT models",
      buckets: [
        { id: "claude-gpt-5h", window: "5h", remaining_fraction: 0.55, reset_time: "2026-12-06T16:10:00Z" },
        { id: "claude-gpt-weekly", window: "weekly", remaining_fraction: 0.7, reset_time: "2026-12-09T08:00:00Z" },
      ],
    },
    {
      name: "Gemini",
      buckets: [
        { id: "gemini-5h", window: "5h", remaining_fraction: 1, reset_time: "1970-01-01T00:00:00Z" },
        { id: "gemini-weekly", window: "weekly", remaining_fraction: 1 },
        { id: "gemini-extra", window: "weekly" },
      ],
    },
  ])
  const items = UsageMeasure.reconcile(AntigravityUsage.decode("current", text, now, true)!, now)
  expect(items).toHaveLength(5)
  expect(items.every(Schema.is(UsageMeasure.Input))).toBe(true)
  expect(items[0]).toMatchObject({
    scope: { type: "group", family: "Claude / GPT" },
    remaining: 55,
    used: 45,
    resetsAt: Date.parse("2026-12-06T16:10:00Z"),
  })
  expect(items[2].resetsAt).toBeUndefined()
  expect(items[3].scope.family).toBe("Gemini")
  expect(items[4].state).toBe("unknown")
  const card = UsageSubscriptions.card(AntigravityUsage.id, items, false)
  expect(new Set(card.windows.map((item) => item.rowID)).size).toBe(5)
  expect(card.windows[0]).toMatchObject({ window: "five_hour", remainingPercent: 55, rowID: "claude-gpt-five_hour" })
  expect(card.windows[3]).toMatchObject({ window: "week", remainingPercent: 100, rowID: "gemini-week" })
  const available = UsageSubscriptions.card(AntigravityUsage.id, items.slice(0, 4), false)
  expect(available.stale).toBe(false)
  expect(Strategies.alternatives([available], "google-ai-plan")).toEqual([])
})

test("missing and legacy zero quantities do not signal exhaustion or become credits", () => {
  const text = response([
    { name: "info" },
    {
      name: "private-profile",
      buckets: [
        { id: "a", window: "5h", remaining_fraction: 0, remaining_amount: 0 },
        { id: "b", window: "weekly", remaining_fraction: 2, reset_time: "not a date" },
        { id: "c", remaining_amount: 9 },
        { id: "d", remaining_amount: 4 },
        { id: "e", disabled: true, remaining_amount: 7 },
      ],
    },
  ])
  const old = AntigravityUsage.decode("a", text, now, false)!
  expect(old[0].state).toBe("unknown")
  expect(old[0].blocked).toBeUndefined()
  const items = UsageMeasure.reconcile(AntigravityUsage.decode("a", text, now, true)!, now)
  expect(items).toHaveLength(4)
  expect(items[0]).toMatchObject({ blocked: true, remaining: 0, limit: 100 })
  expect(items[1].remaining).toBeUndefined()
  expect(items[1].resetsAt).toBeUndefined()
  expect(items[2]).toMatchObject({ unit: "count", remaining: 9 })
  expect(items[2].limit).toBeUndefined()
  expect(items[3].remaining).toBe(4)
  expect(JSON.stringify(items)).not.toContain("private-profile")
  expect(AntigravityUsage.decode("b", text, now, true)![0].scope.id).not.toBe(items[0].scope.id)
  for (const invalid of ["{", text.replace("SUCCESS", "ERROR"), text.replace("usage", "credits"), '{"usage":{}}'])
    expect(AntigravityUsage.decode("a", invalid, now, true)).toBeUndefined()
})

// POSIX executable in an isolated HOME. The fixture accepts only read-only invocations.
const cli = process.platform === "win32" ? it.live.skip : it.live
const script = `#!/bin/sh
test -z "$GEMINI_API_KEY$GOOGLE_API_KEY$OPENCODE_SERVER_PASSWORD" || exit 3
test "$PWD" = "$HOME" || exit 4
echo "$*" >> calls
case "$*" in
  --version) echo "agy 1.5.30" ;;
  "acp --help") echo "agy acp" ;;
  "login --status") cat owner ;;
  "usage --json") cat usage ;;
  "-p /credits --output-format json")
    if test -f switch; then cat switch > owner; fi
    echo '{"status":"SUCCESS","num_turns":0,"command":{"name":"credits","data":{"remaining_credits":42}}}' ;;
  *) exit 5 ;;
esac`

const timed = process.platform === "win32" ? it.effect.skip : it.effect
timed("a stalled quota read is stopped on timeout or cancellation, and optional credits cannot lose a good quota", () =>
  Effect.gen(function* () {
    const root = yield* tmpdirScoped()
    const file = `${root.path}/.local/bin/agy`
    const read = AntigravityUsage.read(root.path, "demo", 5000)
    const run = Effect.fn(function* (command: string, marker: string) {
      yield* Effect.promise(() =>
        Bun.write(
          file,
          script.replace(
            'echo "$*" >> calls',
            () => `if test "$*" = "${command}"; then echo $$ > ${marker}; exec /bin/sleep 30; fi`,
          ),
        ),
      )
      yield* Effect.promise(() => chmod(file, 0o700))
      const fiber = yield* read.pipe(Effect.forkChild({ startImmediately: true }))
      const pid = yield* Effect.promise(async () =>
        Number(
          await Bun.file(`${root.path}/${marker}`)
            .text()
            .catch(() => 0),
        ),
      ).pipe(
        Effect.repeat({ until: (pid) => pid > 0, schedule: Schedule.spaced("5 millis") }),
        Effect.timeout("5 seconds"),
        TestClock.withLive,
      )
      return { fiber, pid }
    })
    yield* Effect.promise(() => Bun.write(`${root.path}/owner`, "demo"))
    yield* Effect.promise(() =>
      Bun.write(
        `${root.path}/usage`,
        response([{ name: "Gemini", buckets: [{ window: "weekly", remaining_fraction: 1 }] }]),
      ),
    )
    const optional = yield* run("-p /credits --output-format json", "credits-pid")
    yield* TestClock.adjust(2000)
    expect(yield* Fiber.join(optional.fiber)).toMatchObject([{ remaining: 100 }])
    expect(() => process.kill(optional.pid, 0)).toThrow()
    const timedOut = yield* run("usage --json", "quota-pid")
    yield* TestClock.adjust(5000)
    expect(yield* Fiber.join(timedOut.fiber)).toMatchObject([{ error: "timeout" }])
    expect(() => process.kill(timedOut.pid, 0)).toThrow()
    const cancelled = yield* run("login --status", "login-pid")
    yield* Fiber.interrupt(cancelled.fiber)
    expect(() => process.kill(cancelled.pid, 0)).toThrow()
  }),
)

cli("Antigravity rejects unsupported versions, missing login and unreadable responses", () =>
  Effect.gen(function* () {
    const root = yield* tmpdirScoped()
    const file = `${root.path}/.local/bin/agy`
    for (const [body, error] of [
      [script.replace("1.5.30", "1.5.21"), "invalid"],
      [script.replace('echo "agy acp"', "exit 2"), "unavailable"],
      [script.replace("cat owner", "exit 1"), "auth"],
      [script.replace("cat owner", "true").replace("cat usage", "echo private-broken"), "invalid"],
      [script.replace("cat owner", "true").replace("cat usage", "head -c 600000 /dev/zero"), "unavailable"],
    ]) {
      yield* Effect.promise(() => Bun.write(file, body))
      yield* Effect.promise(() => chmod(file, 0o700))
      const values = yield* AntigravityUsage.read(root.path, "demo", 5000)
      expect(values).toMatchObject([{ error, resource: "access" }])
      expect(JSON.stringify(values)).not.toContain("private")
    }
    expect(yield* Effect.promise(() => Bun.file(`${root.path}/calls`).text())).not.toContain("-p ")
  }),
)

cli(
  "one external Antigravity login reflects the current profile, without storing Google data or invoking a model",
  () =>
    Effect.gen(function* () {
      const root = yield* tmpdirScoped()
      const layer = makePluginTestLayer(undefined, undefined, [
        Flag.node.replace(Flag.testLayer([], { overrides: "native_usage" })),
        Global.node.replace(Global.layerWith({ home: root.path })),
      ])
      const file = `${root.path}/.local/bin/agy`
      const write = (name: string, text: string) => Effect.promise(() => Bun.write(`${root.path}/${name}`, text))
      yield* write(".local/bin/agy", script)
      yield* Effect.promise(() => chmod(file, 0o700))
      yield* write("owner", "private-1")
      const update = (remaining_fraction: number) =>
        write("usage", response([{ name: "Gemini", buckets: [{ id: "group", window: "weekly", remaining_fraction }] }]))
      yield* update(0.75)
      yield* withEnv({ GEMINI_API_KEY: "private-key", GOOGLE_API_KEY: "private-other" }, () =>
        Effect.gen(function* () {
          const plugin = yield* Plugin.Service
          const host = yield* PluginHost.make(plugin, "test")
          yield* AntigravityPlugin.effect(host)
          const integration = yield* Integration.Service
          const monitor = yield* UsageMonitor.Service
          const credentials = yield* Credential.Service
          const kv = yield* KV.Service
          const integrationID = AntigravityUsage.id
          const methodID = Integration.MethodID.make(AntigravityUsage.method)
          const rows = monitor
            .snapshot()
            .pipe(
              Effect.map((snapshot) =>
                snapshot!.activity.filter((row) => row.connection.integrationID === integrationID),
              ),
            )
          expect(yield* rows).toEqual([])
          yield* integration.connection.external({ integrationID, methodID })
          expect((yield* credentials.list(integrationID))[0].value).toEqual({ type: "external", methodID })
          const initial = (yield* rows)[0]
          expect(initial.connection).toMatchObject({ name: "Google Antigravity", method: "external", active: true })
          expect(initial.connection.accountID).toBeUndefined()
          expect(initial.connection.providerID).toBeUndefined()
          expect(initial.refreshAt).toBe(0)
          const calls = `${root.path}/calls`
          yield* monitor.privacy({ polling: { providers: [] } })
          yield* monitor.refresh(initial.connection.id, true)
          expect(yield* Effect.promise(() => Bun.file(calls).exists())).toBe(false)
          yield* monitor.privacy({ polling: { providers: [integrationID] } })
          yield* monitor.refresh(initial.connection.id)
          yield* monitor.refresh(initial.connection.id)
          const readings = rows.pipe(
            Effect.map(([row]) => row.measurements.filter((item) => item.source === "official")),
          )
          expect((yield* readings).map((r) => [r.unit, r.remaining])).toEqual([
            ["percent", 75],
            ["credits", 42],
          ])
          expect(yield* Effect.promise(() => Bun.file(calls).text())).toBe(
            "--version\nacp --help\nlogin --status\nusage --json\n-p /credits --output-format json\nlogin --status\n",
          )
          yield* write("switch", "private-2")
          yield* monitor.refresh(initial.connection.id, true)
          expect(yield* readings).toMatchObject([{ error: "unavailable" }])
          yield* update(0)
          yield* monitor.refresh(initial.connection.id, true)
          expect((yield* readings)[0]).toMatchObject({ remaining: 0, blocked: true })
          expect((yield* rows)[0].requests).toEqual([])
          expect(JSON.stringify(yield* rows)).not.toContain("private-")
          expect((yield* kv.scan({ prefix: "usage:remote:" })).entries).toEqual([])
          yield* integration.connection.external({ integrationID, methodID })
          expect(yield* rows).toHaveLength(1)
          expect(yield* readings).toEqual([])
        }).pipe(Effect.provide(layer)),
      )
    }),
)
