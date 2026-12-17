export * as UsageImport from "./import.js"

import { createHmac, randomUUID } from "node:crypto"
import { lstat, readFile, realpath, rename, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { Context, Effect, Layer, Option, Schema } from "effect"
import { makeLocationNode } from "@opencode/util/effect/app-node"
import { EffectFlock } from "@opencode/util/effect-flock"
import { Global } from "@opencode/util/global"
import { UsageLimits } from "@opencode/schema/usage-limits"
import { Environment } from "../environment/index.js"
import { Flag } from "../flag.js"
import { KV } from "../kv.js"
import { UsageMigration } from "./migration.js"
import { CustomUsage } from "./custom.js"
import { UsagePrivacy } from "./privacy.js"
import { UsageRegistry } from "./registry.js"
import { UsageMonitor } from "./service.js"
import { UsageRecovery } from "./recovery.js"

const object = Schema.is(Schema.Record(Schema.String, Schema.Unknown))
const receipt = Schema.fromJsonString(UsageLimits.Migration)

async function read(directory: string, name: string) {
  const file = path.join(directory, name)
  const stat = await lstat(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error
  })
  if (!stat) return
  if (!stat.isFile() || stat.size > 1024 * 1024) throw Error("Invalid settings file")
  if ((await realpath(file)) !== path.join(await realpath(directory), name)) throw Error("Indirect settings path")
  return readFile(file, "utf8")
}

async function locate(directory: string) {
  for (const [file, source] of [
    ["opencode-quota-gui/config.jsonc", "gui"],
    ["opencode-quota/quota-toast.jsonc", "legacy"],
    ["opencode-quota/quota-toast.json", "legacy"],
    ["opencode.jsonc", "inline"],
    ["opencode.json", "inline"],
  ] as const) {
    const raw = await read(directory, file)
    if (raw === undefined) continue
    const config = UsageMigration.document(raw)
    if (!config) return { status: "invalid" } as const
    if (source !== "inline") return { source, file, raw, config }
    if (!object(config.experimental) || config.experimental.quotaToast === undefined) continue
    if (!object(config.experimental.quotaToast)) return { status: "invalid" } as const
    return { source, file, raw, config: config.experimental.quotaToast }
  }
  return { status: "missing" } as const
}

export class Service extends Context.Service<
  Service,
  {
    run: (revision?: string) => Effect.Effect<UsageLimits.Migration>
  }
>()("@opencode/UsageImport") {}

export const node = makeLocationNode({
  service: Service,
  deps: [
    Global.node,
    EffectFlock.node,
    Environment.node,
    Flag.node,
    KV.node,
    CustomUsage.settings,
    UsageRegistry.node,
    UsageRegistry.scopeKey,
    UsagePrivacy.node,
    UsageMonitor.node,
    UsageRecovery.node,
  ],
  layer: Layer.effect(
    Service,
    Effect.gen(function* () {
      const global = yield* Global.Service
      const flock = yield* EffectFlock.Service
      const environment = yield* Environment.Service
      const flags = yield* Flag.Service
      const kv = yield* KV.Service
      const custom = yield* CustomUsage.Settings
      const registry = yield* UsageRegistry.Service
      const scope = yield* UsageRegistry.ScopeKey
      const privacy = yield* UsagePrivacy.Service
      const usage = yield* UsageMonitor.Service
      const recovery = yield* UsageRecovery.Service
      const key = `usage:import:1:${scope}`
      const file = path.join(global.config, "usage.jsonc")
      const unavailable = { status: "unavailable" } as const
      const run = Effect.fn("UsageImport.run")(function* (expected?: string) {
        if (!environment.local || !flags.current().native_usage.enabled) return unavailable
        // Separate services can share the config directory without sharing a database.
        if (expected !== undefined) yield* flock.acquire("usage.jsonc", global.config, { timeoutMs: 5000 })
        const saved = yield* kv.get(key)
        if (saved) {
          if (!expected) {
            const previous = Schema.decodeUnknownOption(receipt)(saved)
            if (Option.isSome(previous)) return previous.value
          }
          return { status: "done" } as const
        }
        const source = yield* Effect.tryPromise(() => locate(global.config))
        if (source.status) return { status: source.status }
        const current = yield* Effect.tryPromise(() => read(global.config, "usage.jsonc"))
        const accounts = (yield* registry.entries())
          .map((entry) => ({
            id: entry.connection.id,
            provider: entry.connection.providerID ?? entry.connection.integrationID,
            credential: entry.route.connection?.type === "credential" ? entry.route.connection.id : undefined,
          }))
          .sort((a, b) => a.id.localeCompare(b.id))
        const plan = UsageMigration.plan(source.config, accounts, current)
        const previous = privacy.current().polling
        const state = recovery.state()
        const revision = createHmac("sha256", scope)
          .update(JSON.stringify([1, source.file, source.raw, current, accounts, previous, state.wait, state.resume]))
          .digest("hex")
        const result = { ...plan.result, source: source.source, revision }
        if (expected === undefined) return result
        if (expected !== revision) return { status: "changed" } as const
        // Only a confirmed plan may touch configuration. Publish the entire global document at once.
        if (plan.text !== undefined) {
          const text = plan.text
          const temporary = `${file}.${randomUUID()}.tmp`
          const published = yield* Effect.tryPromise(async () => {
            await writeFile(temporary, text, { flag: "wx", mode: 0o600 })
            try {
              // An editor outside Codeberth does not participate in the import lock.
              if ((await read(global.config, "usage.jsonc")) !== current) return false
              await rename(temporary, file)
              return true
            } finally {
              await rm(temporary, { force: true })
            }
          })
          if (!published) return { status: "changed" } as const
        }
        // A prior interrupted confirmation may already have published the file.
        if (plan.text !== undefined || current !== undefined) yield* custom.reload
        if (result.wait !== undefined) yield* recovery.change({ wait: result.wait })
        if (result.resume !== undefined) yield* recovery.change({ resume: result.resume })
        if (result.polling) yield* usage.privacy({ polling: { ...previous, ...result.polling } })
        // A window can disappear after confirmation. Retain only the app's part for explicit completion.
        yield* kv.set(
          key,
          Schema.encodeSync(receipt)({
            status: "done",
            revision,
            preferences: result.preferences,
            polling: result.polling?.intervalMs ? { intervalMs: result.polling.intervalMs } : undefined,
          }),
        )
        return { ...result, status: "applied" as const }
      })
      return Service.of({
        run: (revision) =>
          run(revision).pipe(
            Effect.scoped,
            Effect.orElseSucceed(() => unavailable),
            Effect.uninterruptible,
          ),
      })
    }),
  ),
})
