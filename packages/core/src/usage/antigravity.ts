export * as AntigravityUsage from "./antigravity.js"

import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import path from "node:path"
import { Integration } from "@opencode/schema/integration"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { Clock, Effect, Option, Schema } from "effect"
import { which } from "../util/which.js"

export const id = Integration.ID.make("google-antigravity")
export const method = "agy-acp"
type Reading = UsageLimits.Measurement
const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const fraction = Schema.is(Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 })))
const amount = Schema.is(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))
const instant = Schema.decodeUnknownOption(Schema.DateTimeUtcFromString)
const result = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      status: Schema.Literal("SUCCESS"),
      num_turns: Schema.optionalKey(Schema.Literal(0)),
      command: Schema.Struct({ name: Schema.String, data: Schema.Record(Schema.String, Schema.Unknown) }),
    }),
  ),
)

function data(text: string, command: string) {
  const parsed = Option.getOrUndefined(result(text))
  if (parsed?.command.name === command) return parsed.command.data
}

// The CLI can return informational groups, unmetered windows, or counts without a unit.
// Neither the envelope's `usage` nor an ACP usage_update describes subscription consumption.
export function decode(connection: string, text: string, now: number, reliableZero: boolean): Reading[] | undefined {
  const payload = data(text, "usage")
  if (!payload || !Array.isArray(payload.groups)) return
  const plan = ["Google AI Pro", "Google AI Ultra", "Google AI Plus"].find((name) => name === payload.description)
  const readings: Reading[] = []
  for (const group of payload.groups.slice(0, 64)) {
    if (!object(group) || !Array.isArray(group.buckets) || typeof group.name !== "string" || !group.name.trim())
      continue
    const family = /^(?:gemini|gemini models)$/i.test(group.name)
      ? "Gemini"
      : /^(?:claude (?:and|&) gpt models|claude\/gpt)$/i.test(group.name)
        ? "Claude / GPT"
        : undefined
    for (const bucket of group.buckets.slice(0, 64)) {
      if (!object(bucket) || (bucket.disabled !== undefined && bucket.disabled !== false)) continue
      const key = createHash("sha256")
        .update(JSON.stringify([connection, group.name, typeof bucket.id === "string" ? bucket.id : bucket.window]))
        .digest("hex")
      const durationMs = bucket.window === "5h" ? 18_000_000 : bucket.window === "weekly" ? 604_800_000 : undefined
      const reset =
        typeof bucket.reset_time === "string" && /^\d{4}-\d\d-\d\dT.+(?:Z|[+-]\d\d:\d\d)$/.test(bucket.reset_time)
          ? Option.getOrUndefined(instant(bucket.reset_time))?.epochMilliseconds
          : undefined
      const resetsAt = reset && reset > 0 ? reset : undefined
      // Prior to 1.5.28 agy could serialize an absent quantity as zero.
      const percent =
        fraction(bucket.remaining_fraction) && (reliableZero || bucket.remaining_fraction > 0)
          ? Number((bucket.remaining_fraction * 100).toPrecision(15))
          : undefined
      const count =
        amount(bucket.remaining_amount) && (reliableZero || bucket.remaining_amount > 0)
          ? bucket.remaining_amount
          : undefined
      const remaining = percent ?? count
      if (remaining === undefined && !durationMs && !resetsAt) continue
      readings.push({
        resource: "quota",
        source: "official",
        plan,
        scope: { type: "group", id: key, family },
        window: durationMs ? { type: "period", durationMs } : { type: "unknown" },
        unit: percent !== undefined ? "percent" : count !== undefined ? "count" : "status",
        state: remaining === undefined ? "unknown" : "known",
        remaining,
        limit: percent === undefined ? undefined : 100,
        used: percent === undefined ? undefined : 100 - percent,
        blocked: remaining === undefined ? undefined : remaining === 0,
        resetsAt,
        observedAt: now,
        successfulAt: now,
        freshUntil: now + 300_000,
      })
      if (readings.length === 256) return readings
    }
  }
  return readings
}

// Only a fixed set of read-only commands in the same CLI profile as agy acp. Do not
// search the workspace or pass provider keys, model overrides or the server environment.
function run(file: string, home: string, args: string[]) {
  return Effect.callback<{ code: number; text: string }>((resume) => {
    const proc = execFile(
      file,
      args,
      {
        cwd: home,
        env: {
          HOME: home,
          PATH: process.env.PATH,
          TMPDIR: process.env.TMPDIR,
          USERPROFILE: process.env.USERPROFILE,
          SystemRoot: process.env.SystemRoot,
          LOCALAPPDATA: process.env.LOCALAPPDATA,
          APPDATA: process.env.APPDATA,
          XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
          XDG_DATA_HOME: process.env.XDG_DATA_HOME,
          XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR,
          DBUS_SESSION_BUS_ADDRESS: process.env.DBUS_SESSION_BUS_ADDRESS,
        },
        maxBuffer: 512 * 1024,
        windowsHide: true,
        killSignal: "SIGKILL",
      },
      (error, text) =>
        resume(
          Effect.succeed({
            code: error ? (typeof error.code === "number" ? error.code : -1) : 0,
            text: error ? "" : text,
          }),
        ),
    )
    proc.stdin?.end()
    return Effect.callback<void>((done) => {
      if (!proc.pid || proc.exitCode !== null || proc.signalCode) return done(Effect.void)
      proc.once("close", () => done(Effect.void))
      proc.kill("SIGKILL")
    })
  })
}

export const read = Effect.fn("AntigravityUsage.read")(function* (home: string, connection: string, timeout: number) {
  const failure = (error: NonNullable<Reading["error"]>) =>
    Clock.currentTimeMillis.pipe(
      Effect.map((observedAt): Reading[] => [
        {
          source: "official",
          resource: "access",
          unit: "status",
          scope: { type: "connection", id: connection },
          window: { type: "unknown" },
          state: error === "auth" ? "denied" : "unavailable",
          error,
          observedAt,
        },
      ]),
    )
  const dirs = [path.join(home, ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"]
  const file = which("agy", { PATH: dirs.join(path.delimiter) })
  if (!file) return yield* failure("unavailable")
  const deadline = (yield* Clock.currentTimeMillis) + timeout
  return yield* Effect.gen(function* () {
    const version = yield* run(file, home, ["--version"])
    const match = /\bv?(\d+)\.(\d+)\.(\d+)\b/.exec(version.text)
    if (!match || version.code !== 0) return yield* failure("invalid")
    const recent = Number(match[1]) > 1 || (Number(match[1]) === 1 && Number(match[2]) > 5)
    const supports = (patch: number) =>
      recent || (Number(match[1]) === 1 && Number(match[2]) === 5 && Number(match[3]) >= patch)
    if (!supports(22)) return yield* failure("invalid")
    const acp = yield* run(file, home, ["acp", "--help"])
    if (acp.code !== 0) return yield* failure("unavailable")
    const login = yield* run(file, home, ["login", "--status"])
    if (login.code !== 0) return yield* failure(login.code === 1 ? "auth" : "unavailable")
    const usage = yield* run(file, home, ["usage", "--json"])
    if (usage.code !== 0) return yield* failure("unavailable")
    const now = yield* Clock.currentTimeMillis
    const rows = decode(connection, usage.text, now, supports(28))
    if (!rows) return yield* failure("invalid")
    if (!rows.length)
      rows.push({
        resource: "quota",
        source: "official",
        scope: { type: "connection", id: connection },
        window: { type: "unknown" },
        unit: "status",
        state: "unknown",
        observedAt: now,
        successfulAt: now,
        freshUntil: now + 300_000,
      })
    // /credits is a read-only command from 1.1.11. Bound both calls by the
    // remaining budget and discard a snapshot spanning a visible profile change.
    const budget = Math.min(2_000, Math.floor((deadline - now) / 2))
    if (budget <= 0) return rows
    const extra = yield* Effect.gen(function* () {
      const credits = yield* run(file, home, ["-p", "/credits", "--output-format", "json"])
      const current = yield* run(file, home, ["login", "--status"])
      return { current, remaining: data(credits.text, "credits")?.remaining_credits }
    }).pipe(Effect.timeoutOption(budget), Effect.map(Option.getOrUndefined))
    if (!extra) return rows
    if (extra.current.code === 1) return yield* failure("auth")
    if (extra.current.code !== 0 || extra.current.text !== login.text) return yield* failure("unavailable")
    const remaining = extra.remaining
    if (amount(remaining))
      rows.push({
        resource: "balance",
        source: "official",
        scope: { type: "connection", id: connection },
        window: { type: "instant" },
        unit: "credits",
        state: "known",
        remaining,
        observedAt: now,
        successfulAt: now,
        freshUntil: now + 300_000,
      })
    return rows
  }).pipe(
    Effect.timeoutOrElse({ duration: timeout, orElse: () => failure("timeout") }),
    Effect.catchDefect(() => failure("unavailable")),
  )
})
