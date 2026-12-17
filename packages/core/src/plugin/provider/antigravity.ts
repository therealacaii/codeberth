import { define } from "@opencode/plugin/effect/plugin"
import { Effect } from "effect"
import { Environment } from "../../environment/index.js"
import { Flag } from "../../flag.js"
import { AntigravityUsage } from "../../usage/antigravity.js"

// Antigravity owns the Google login, model selection and agent loop. There is deliberately
// no Provider or Model to select as an OpenCode fallback.
export const AntigravityPlugin = define({
  id: "opencode.integration.google-antigravity",
  effect: Effect.fn("Antigravity.Plugin")(function* (ctx) {
    const environment = yield* Environment.Service
    const flags = yield* Flag.Service
    if (!environment.local || !flags.current().native_usage.enabled) return
    yield* ctx.integration.transform((editor) => {
      editor.update(AntigravityUsage.id, (entry) => {
        entry.name = "Google Antigravity"
      })
      editor.method.update({
        integrationID: AntigravityUsage.id,
        method: { type: "external", id: AntigravityUsage.method, label: "Antigravity CLI · agy acp --login" },
      })
    })
  }),
})
