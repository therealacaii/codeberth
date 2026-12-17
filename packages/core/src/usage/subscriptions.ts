export * as UsageSubscriptions from "./subscriptions.js"

import { createHash } from "node:crypto"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { googlePlanModels } from "../plugin/provider/google-plan-info.js"
import type { UsageRegistry } from "./registry.js"

type Reading = UsageLimits.Measurement
type Card = UsageLimits.Subscription

const links = new Map([
  ["subq", "https://console.subq.ai"],
  ["github-copilot", "https://github.com/settings/copilot"],
  ["claude-agent", "https://claude.ai/settings/usage"],
  ["google-ai-plan", "https://one.google.com/"],
  ["google-antigravity", "https://antigravity.google/docs/cli/commands/usage/"],
])

function period(item: Reading) {
  const window = item.window
  const ms =
    window.type === "fixed" ? window.end - window.start : "durationMs" in window ? window.durationMs : undefined
  if (item.meter === "modelShare") return "model_share"
  if (item.meter === "monthly") return "month"
  if (item.meter === "weekly" || ms === 604800000) return "week"
  if (ms === 18000000) return "five_hour"
}

function window(item: Reading, index: number, go: boolean): Card["windows"] {
  if (item.resource === "access" || item.resource === "resets") return []
  const share = item.meter === "modelShare"
  const kind = share
    ? "usage"
    : item.resource === "quota" ||
        item.resource === "spend" ||
        item.resource === "balance" ||
        item.resource === "budget"
      ? item.resource
      : item.limit !== undefined || item.remaining !== undefined
        ? "rate_limit"
        : "usage"
  const available = item.state === "known" && !item.conflict ? item.remaining : undefined
  const percent =
    available === undefined
      ? undefined
      : item.unit === "percent"
        ? available
        : item.limit && item.limit > 0 && available >= 0 && available <= item.limit
          ? (100 * available) / item.limit
          : undefined
  const model = item.scope.modelID
  const family = item.scope.family
  const group = family === "Gemini" ? "gemini" : family === "Claude / GPT" ? "claude-gpt" : undefined
  const quantity = share ? item.used : (item.remaining ?? item.used)
  return [
    {
      rowID:
        group && period(item)
          ? `${group}-${period(item)}`
          : share && model && Object.hasOwn(googlePlanModels, model)
            ? googlePlanModels[model]
            : go && kind === "quota"
              ? (item.meter ?? "rolling")
              : (item.slot ?? `${item.meter ?? kind}-${index}`),
      kind,
      window: period(item),
      unit: item.currency ?? (item.unit === "percent" ? "%" : item.unit),
      quantity: quantity?.toString(),
      resetsAt: item.resetsAt,
      remainingPercent: share ? undefined : percent,
    },
  ]
}

/** Public dimensions only. Agent output must not inherit labels, links or account bindings. */
export function card(providerID: string, items: readonly Reading[], needsAuth: boolean): Card {
  const remote = items.filter((item) => item.source === "official" || item.source === "header" || item.source === "sdk")
  const bank =
    providerID !== "anthropic" && providerID !== "claude-agent"
      ? remote.find(
          (item) =>
            item.resource === "resets" &&
            item.unit === "credits" &&
            item.state === "known" &&
            !item.conflict &&
            Number.isSafeInteger(item.remaining),
        )
      : undefined
  const retries = items.flatMap((item) => item.retryAt ?? [])
  const go = providerID === "opencode-go"
  const subscribed =
    ["google-ai-plan", "google-antigravity", "github-copilot", "claude-agent"].includes(providerID) ||
    (go && remote.some((item) => item.resource === "quota" && item.state === "known"))
  const windows = remote.flatMap((item, index) => window(item, index, go))
  if (providerID === "google-antigravity") {
    const seen = new Set<string>()
    for (const [index, item] of windows.entries()) {
      if (seen.has(item.rowID)) windows[index] = { ...item, rowID: `${item.rowID}-${index}` }
      seen.add(item.rowID)
    }
  }
  return {
    providerID,
    windows,
    billing: providerID === "subq" ? "metered" : subscribed ? "subscription" : undefined,
    banked: bank?.remaining === undefined ? undefined : { count: bank.remaining, credits: bank.resetCredits ?? [] },
    stale:
      !windows.length ||
      (providerID === "google-antigravity" &&
        !remote.some((item) => item.resource === "quota" && item.state === "known")) ||
      needsAuth ||
      remote.some((item) => item.state === "stale" || item.conflict || (item.error && !item.retryAt)),
    retryAt: retries.length ? Math.max(...retries) : undefined,
  }
}

export function hasGo(snapshot: UsageLimits.Snapshot) {
  return snapshot.activity.some(
    ({ connection, measurements }) =>
      connection.active &&
      (connection.providerID === "opencode-go" ||
        (connection.providerID === "opencode" &&
          measurements.some((item) => item.plan === "OpenCode Go" && item.error !== "permission"))),
  )
}

/** Settings show all accounts. Recovery evaluates only the selected account's freshly checked allowance. */
export function list(snapshot: UsageLimits.Snapshot, entries: readonly UsageRegistry.Entry[], since?: number) {
  const routes = new Map(entries.map((entry) => [entry.connection.id, entry.route]))
  return snapshot.activity.flatMap(({ connection, measurements }): Card[] => {
    if (since !== undefined && !connection.active) return []
    const route = routes.get(connection.id)
    if (!route) return []
    const provider = connection.providerID ?? connection.integrationID
    const items = [
      ...measurements,
      ...snapshot.pools.filter((pool) => pool.connections.includes(connection.id)).flatMap((pool) => pool.measurements),
    ]
    const result: Card[] = []
    const workspace = provider === "opencode" && connection.active && route.credential?.metadata?.orgID
    const go = items.filter((item) => item.plan === "OpenCode Go")
    // A selected Console workspace without an answer is not evidence that the free fallback is safe.
    if (
      typeof workspace === "string" &&
      workspace &&
      !go.some((item) => item.error === "permission" && item.resource === "access")
    ) {
      result.push({
        ...card("opencode-go", go, connection.needsAuth),
        providerLabel: "OpenCode Go",
        usageURL: `https://opencode.ai/${encodeURIComponent(workspace)}/go`,
      })
    }
    const values = provider === "opencode" ? items.filter((item) => item.plan !== "OpenCode Go") : items
    const value = card(provider, values, connection.needsAuth)
    if (
      !value.windows.length &&
      !value.banked &&
      !links.has(provider) &&
      provider !== "opencode-go" &&
      !values.some((item) => item.error || item.blocked)
    )
      return result
    const auth = route.connection
    const login = provider === "openai" && auth?.type === "credential" && route.credential?.type === "oauth"
    const remote = values.filter(
      (item) => item.source === "official" || item.source === "header" || item.source === "sdk",
    )
    const observed = remote.map((item) => item.observedAt)
    const stale =
      value.stale ||
      (since !== undefined &&
        (!!connection.modelIDs ||
          values.some((item) => item.blocked || item.error || item.conflict) ||
          !remote.some(
            (item) =>
              item.resource === "quota" &&
              item.source === "official" &&
              item.state === "known" &&
              item.successfulAt !== undefined &&
              item.successfulAt >= since,
          )))
    result.push({
      ...value,
      stale,
      providerLabel: connection.name,
      planLabel: remote.find((item) => item.plan)?.plan,
      observedAt: observed.length ? Math.max(...observed) : undefined,
      usageURL: links.get(provider),
      cardID: login
        ? `openai:${createHash("sha256").update(`ocq-card-v1\0openai\0${auth.id}`).digest("hex")}`
        : undefined,
    })
    return result
  })
}
