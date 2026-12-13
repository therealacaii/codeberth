import { appendFileSync } from "node:fs"
import { createInterface } from "node:readline"

// Isolated stdio peer. Only operation IDs are recorded, never login frames.
const [scenario, journal, ...args] = process.argv.slice(2)
if (!journal || args.join(" ") !== '-c cli_auth_credentials_store="ephemeral" app-server --listen stdio://')
  process.exit(1)
if (process.env.CODEX_HOME !== process.cwd() || process.env.HOME !== process.cwd()) process.exit(1)
if (process.env.OPENCODE_TEST_HOME || process.env.OPENAI_API_KEY) process.exit(1)
const send = (frame: unknown) => process.stdout.write(JSON.stringify(frame) + "\n")
let stage = "initialize"
let spent = false
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params } = JSON.parse(line)
  if (method !== stage) process.exit(2)
  if (method === "initialize") {
    if (params.capabilities.experimentalApi !== true) process.exit(3)
    send({ id, result: { codexHome: scenario === "profile" ? "/" : process.cwd() } })
    stage = "initialized"
    continue
  }
  if (method === "initialized") {
    stage = "account/login/start"
    continue
  }
  if (method === "account/login/start") {
    if (
      params.type !== "chatgptAuthTokens" ||
      params.chatgptAccountId !== scenario ||
      params.accessToken !== "synthetic-access" ||
      Object.keys(params).length !== 3
    )
      process.exit(4)
    if (scenario === "unsupported") {
      send({ id, error: { code: -32602, message: "Unsupported login type" } })
      continue
    }
    const reply = { id, result: { type: "chatgptAuthTokens" } }
    if (scenario !== "early") send(reply)
    if (scenario === "missing-completion") process.exit(0)
    const success = scenario !== "failed-login"
    send({ method: "account/login/completed", params: { loginId: null, success, error: success ? null : "failed" } })
    if (scenario === "early") send(reply)
    send({ method: "account/updated", params: { authMode: scenario === "logout" ? null : "chatgptAuthTokens" } })
    stage = "account/rateLimits/read"
    continue
  }
  if (method === "account/rateLimits/read") {
    if (params.supportsLunaReserve !== false || params.excludeResetCreditDetails !== false) process.exit(5)
    if (scenario === "refresh" || (spent && scenario === "refresh-after")) {
      send({
        method: "account/chatgptAuthTokens/refresh",
        id: 8,
        params: { reason: "unauthorized", previousAccountId: scenario },
      })
    }
    send({
      id,
      result: {
        accountId:
          scenario === "anonymous"
            ? null
            : scenario === "mismatch" || (spent && scenario === "changed")
              ? "different"
              : scenario,
        ordinaryUsageAllowed:
          scenario === "unknown" ? null : spent && !["not-restored", "redeemed-blocked"].includes(scenario),
        rateLimits: {
          limitId: "codex",
          spendControlReached: false,
          rateLimitReachedType: spent ? null : "rate_limit_reached",
        },
        rateLimitResetCredits: spent
          ? { availableCount: 0, credits: [] }
          : {
              availableCount: 1,
              credits:
                scenario === "count-only"
                  ? null
                  : [{ id: "card", grantedAt: 0, expiresAt: null, status: "available", resetType: "codexRateLimits" }],
            },
      },
    })
    stage = "account/rateLimitResetCredit/consume"
    continue
  }
  if (
    spent ||
    params.creditId !== "card" ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(params.idempotencyKey)
  )
    process.exit(6)
  appendFileSync(journal, `${params.idempotencyKey}\n`)
  spent = true
  if (scenario === "lost") process.exit(0)
  const outcome =
    scenario === "redeemed-blocked"
      ? "alreadyRedeemed"
      : ["nothingToReset", "noCredit", "alreadyRedeemed"].includes(scenario)
        ? scenario
        : "reset"
  send({ id: scenario === "wrong-id" ? id + 1 : id, result: { outcome } })
  stage = "account/rateLimits/read"
}
