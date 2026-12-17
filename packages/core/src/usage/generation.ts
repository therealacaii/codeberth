import { Context } from "effect"

export interface Generation {
  generateReason: "goal_review" | "goal_review_retry" | "cache_warming" | "programmatic" | "other"
  generationID: string
  generationRetry?: "verdict" | "overflow" | "schema"
}

// Fiber-local so neither plugin inputs nor provider requests carry accounting fields.
export const CurrentGeneration = Context.Reference<Generation | undefined>("@opencode/UsageGeneration", {
  defaultValue: () => undefined,
})
