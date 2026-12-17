import { expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { UsageMigration } from "@opencode/core/usage/migration"
import { CustomUsage } from "@opencode/core/usage/custom"

const local = {
  id: "atlas",
  mode: "local-estimate",
  modelIds: ["demo"],
  windows: [{ id: "daily", type: "utc-day", requestLimit: 42 }],
  pricingModelMap: { demo: "openai/gpt-5" },
}
const remote = { id: "other", mode: "remote-api", format: "quota-v1", url: "https://example.test/usage" }

test("resolves only unique credentials, preserves zero and empty choices and limits the public preview", () => {
  const account = "private-credential"
  const card = "openai:" + createHash("sha256").update(`ocq-card-v1\0openai\0${account}`).digest("hex")
  const config = {
    enabledProviders: ["copilot", "quota-providers"],
    quotaProviders: [remote],
    opencodeMonthlyLimit: 0,
    formatStyle: "grouped",
    minIntervalMs: 45678,
    waitForQuotaReset: false,
    nativeQuotaNotifications: {
      duplicateCooldownMinutes: 0,
      reset: { windows: [] },
      low: { thresholdRemainingPercent: 1 },
    },
    dashboard: {
      hiddenCards: [card],
      hiddenRows: [card + "#window:week|quota:percent"],
      providerOrder: ["openai"],
      temporalProviderOverrides: { copilot: false },
    },
  }
  const a = { id: "a", provider: "openai", credential: account }
  const b = { id: "b", provider: "openai", credential: "second" }
  const preview = UsageMigration.plan(config, [b, a]).result
  expect(preview).toMatchObject({
    polling: { providers: ["github-copilot", "other"], intervalMs: 45678 },
    wait: false,
    preferences: {
      order: ["b", "a"],
      hidden: ["a"],
      hiddenRows: [{ connection: "a", kind: "window:week" }],
      single: false,
      monthly: 0,
      mutedRates: ["github-copilot"],
      alerts: { minutes: 0, windows: [], thresholds: [1] },
    },
  })
  expect(JSON.stringify(preview)).not.toMatch(/example\.test|private-credential|openai:/)
  expect(UsageMigration.plan(config, [a, { ...a, id: "duplicate" }]).result).toMatchObject({
    skipped: 2,
    preferences: { hidden: [], hiddenRows: [] },
  })
  expect(UsageMigration.plan({ enabledProviders: [] }, []).result.polling?.providers).toEqual([])
  expect(UsageMigration.plan({ enabledProviders: "copilot" }, []).result).toMatchObject({
    polling: { providers: [] },
    skipped: 1,
  })
  expect(
    UsageMigration.plan({ enabledProviders: [" GitHub-Copilot ", "claude", 1, "unrelated", "copilot"] }, []).result,
  ).toMatchObject({
    polling: { providers: ["github-copilot", "claude-agent"] },
    skipped: 2,
  })
})

test("imports declarations without executing code and rolls back only unchanged sources", () => {
  const before = '{\n  // retain this\n  "unrelated": true,\n}'
  const result = UsageMigration.sources([local, remote], before)!
  expect(result.remote).toBe(1)
  expect(result.text).toContain("// retain this")
  expect(CustomUsage.definitions(result.text)).toMatchObject([
    { ...local, providerId: "atlas", label: "atlas" },
    { ...remote, providerId: "other", label: "other" },
  ])
  expect(UsageMigration.sources([local, remote], result.text)?.text).toBe(result.text)
  const next = UsageMigration.plan({ enabledProviders: ["quota-providers"], quotaProviders: [remote] }, [], result.text)
  expect(next.text).toBeUndefined()
  expect(next.result.polling?.providers).toEqual(["other"])
  const changed = result.text.replace("42", "84")
  const undone = UsageMigration.undoSources(changed, result.added)
  expect(undone).toContain("// retain this")
  expect(CustomUsage.definitions(undone)).toMatchObject([{ id: "atlas", windows: [{ requestLimit: 84 }] }])
  expect(UsageMigration.undoSources(undone, result.added)).toBe(undone)
})

test("rejects ambiguous targets, malformed files, embedded credentials and unknown executable fields", () => {
  const current = UsageMigration.sources([local])!.text
  expect(CustomUsage.definitions(current)).toHaveLength(1)
  expect(UsageMigration.sources([remote], "{bad")).toBeUndefined()
  expect(UsageMigration.sources([remote], '{"quotaProviders":[{}]}')).toBeUndefined()
  const result = UsageMigration.sources(
    [
      { ...local, id: "competing", providerId: "atlas" },
      { ...remote, url: "https://user:pw@example.test/" },
      { ...remote, id: "unsafe", url: "https://example.test/?token=private" },
      { ...remote, id: "script", code: "run()" },
      { ...remote, id: "key", apiKey: "private" },
    ],
    current,
  )
  expect(result?.text).toBe(current)
  expect(result?.skipped).toBe(5)
})
