import { expect } from "bun:test"
import { Plugin } from "@opencode/core/plugin"
import { PluginHost } from "@opencode/core/plugin/host"
import { UsageRegistry } from "@opencode/core/usage/registry"
import { Effect } from "effect"
import { testEffect } from "../lib/effect"
import { makePluginTestLayer } from "./fixture"

const it = testEffect(makePluginTestLayer(undefined, undefined, [], UsageRegistry.node))

it.effect("late-plugin registers a usable provider after the first snapshot and rotates its token", () =>
  Effect.gen(function* () {
    const registry = yield* UsageRegistry.Service
    const plugins = yield* Plugin.Service
    const host = yield* PluginHost.make(plugins, "usage-test")
    const read = registry.list().pipe(Effect.map((rows) => rows.filter((row) => row.providerID === "late-plugin")))
    expect(yield* read).toEqual([])
    const config = { token: "private-a", enabled: true }
    yield* host.provider.transform((editor) => {
      if (!config.enabled) return
      editor.update("late-plugin", (provider) => {
        provider.package = "@opencode/ai/providers/anthropic-compatible"
        provider.settings = { baseURL: "https://messages.invalid/v1", authToken: config.token }
      })
      editor.models.update("late-plugin", "demo", () => {})
    })
    const first = yield* read
    expect(first).toMatchObject([{ method: "config", active: true }])
    expect(JSON.stringify(first)).not.toContain("private-a")
    config.token = "private-b"
    yield* host.provider.reload()
    const [next] = yield* read
    expect(next.id).not.toBe(first[0].id)
    config.enabled = false
    yield* host.provider.reload()
    expect(yield* read).toEqual([])
  }),
)
