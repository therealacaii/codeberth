import { expect } from "bun:test"
import path from "node:path"
import { Credential } from "@opencode/core/credential"
import { Integration } from "@opencode/core/integration"
import { CodexAppServer } from "@opencode/core/quota/codex-app-server"
import { QuotaRecovery } from "@opencode/core/quota/recovery"
import { Effect } from "effect"
import { tmpdir } from "./fixture/tmpdir"
import { testEffect } from "./lib/effect"
import { PluginTestLayer } from "./plugin/fixture"

const it = testEffect(PluginTestLayer)
const policy = { requestID: "manual", allowFreeResets: true, reserve: 0, maxIn24Hours: 3 }

const fixture = Effect.fn(function* (accountID: string, method = "chatgpt-browser") {
  const tmp = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("quota-app-server-")))
  const journal = path.join(tmp.path, "calls")
  const credentials = yield* Credential.Service
  const saved = yield* credentials.create({
    integrationID: Integration.ID.make("openai"),
    value: Credential.OAuth.make({
      type: "oauth",
      methodID: Integration.MethodID.make(method),
      access: "synthetic-access",
      refresh: "not-for-transport",
      expires: 0,
      metadata: { accountID },
    }),
  })
  const command = [
    process.execPath,
    path.join(import.meta.dir, "fixture/quota-app-server.ts"),
    accountID,
    journal,
  ] as const
  return { credentialID: saved.id, command, journal: Bun.file(journal), missing: path.join(tmp.path, "absent") }
})

it.live("a manual approval is bound to the reviewed credential and can only be used once", () =>
  Effect.gen(function* () {
    const peer = yield* fixture("manual")
    const credentialID = peer.credentialID
    expect(yield* CodexAppServer.preview("manual", peer.command)).toEqual({ available: 1, ready: false })
    const review = yield* CodexAppServer.manual({ credentialID, action: "review" }, peer.command)
    expect(review.status).toBe("ready")
    expect(review.confirmation).toBeTruthy()
    expect(yield* Effect.promise(() => peer.journal.exists())).toBe(false)
    const confirm = { credentialID, action: "confirm", confirmation: review.confirmation } as const
    expect((yield* CodexAppServer.manual({ ...confirm, confirmation: "invalid" }, peer.command)).status).toBe("denied")
    const result = yield* CodexAppServer.manual(confirm, peer.command)
    expect(result.status).toBe("reset")
    expect(result.history).toEqual([{ at: expect.any(Number), outcome: "reset" }])
    expect((yield* CodexAppServer.manual(confirm, peer.command)).status).toBe("duplicate")
    expect((yield* CodexAppServer.manual({ credentialID, action: "review" }, peer.command)).status).toBe("limit")
    const other = yield* fixture("another")
    expect((yield* CodexAppServer.manual(confirm, peer.command)).status).toBe("unavailable")
    expect((yield* CodexAppServer.manual({ ...confirm, credentialID: other.credentialID }, other.command)).status).toBe(
      "denied",
    )
    expect(yield* Effect.promise(() => other.journal.exists())).toBe(false)
    expect((yield* Effect.promise(() => peer.journal.text())).trim().split("\n")).toHaveLength(1)
  }),
)

it.live("switching away and back invalidates the approval even when the same card is still available", () =>
  Effect.gen(function* () {
    const credentials = yield* Credential.Service
    const peer = yield* fixture("returning")
    const credentialID = peer.credentialID
    const review = yield* CodexAppServer.manual({ credentialID, action: "review" }, peer.command)
    expect(review.status).toBe("ready")
    const confirm = { credentialID, action: "confirm", confirmation: review.confirmation } as const
    const other = yield* fixture("temporary")
    yield* credentials.activate(credentialID)
    expect((yield* CodexAppServer.manual(confirm, peer.command)).status).toBe("denied")
    expect(yield* Effect.promise(() => peer.journal.exists())).toBe(false)
    expect(yield* Effect.promise(() => other.journal.exists())).toBe(false)
    const fresh = yield* CodexAppServer.manual({ credentialID, action: "review" }, peer.command)
    expect(fresh.status).toBe("ready")
    expect(fresh.history).toEqual([])
  }),
)

it.live("Codex stdio uses a private profile and one account-bound idempotency key across clients", () =>
  Effect.gen(function* () {
    const account = "shared-stdio"
    const peer = yield* fixture(account, "chatgpt-headless")
    const run = CodexAppServer.recover(account, policy, peer.command)
    const results = yield* Effect.all([run, run], { concurrency: 2 })
    expect(results).toContain("reset")
    expect(yield* run).toBe("duplicate")
    expect(yield* CodexAppServer.recover(account, { ...policy, requestID: "different" }, peer.command)).toBe(
      "duplicate",
    )
    const entries = yield* QuotaRecovery.history(account)
    expect(entries).toHaveLength(1)
    expect(yield* Effect.promise(() => peer.journal.text())).toBe(`${entries?.[0]?.id}\n`)
  }),
)

for (const [scenario, expected] of [
  ["profile", "unavailable"],
  ["failed-login", "unavailable"],
  ["missing-completion", "unavailable"],
  ["unsupported", "unavailable"],
  ["logout", "unavailable"],
  ["refresh", "unavailable"],
  ["anonymous", "unavailable"],
  ["count-only", "ineligible"],
  ["mismatch", "unavailable"],
  ["unknown", "ineligible"],
] as const) {
  it.live(`Codex refuses ${scenario} before sending a reset`, () =>
    Effect.gen(function* () {
      const peer = yield* fixture(scenario)
      expect(yield* CodexAppServer.recover(scenario, policy, peer.command)).toBe(expected)
      expect(yield* Effect.promise(() => peer.journal.exists())).toBe(false)
      expect(yield* QuotaRecovery.history(scenario)).toEqual([])
    }),
  )
}

for (const scenario of ["lost", "changed", "wrong-id", "not-restored", "redeemed-blocked", "refresh-after"]) {
  it.live(`Codex blocks a retry after ${scenario} response`, () =>
    Effect.gen(function* () {
      const peer = yield* fixture(scenario)
      const run = CodexAppServer.recover(scenario, policy, peer.command)
      expect(yield* run).toBe("uncertain")
      expect(yield* run).toBe("uncertain")
      expect((yield* Effect.promise(() => peer.journal.text())).trim().split("\n")).toHaveLength(1)
    }),
  )
}

for (const scenario of ["early", "alreadyRedeemed"]) {
  it.live(`Codex accepts ${scenario} once and accounts for the reset in the rolling limit`, () =>
    Effect.gen(function* () {
      const peer = yield* fixture(scenario)
      expect(yield* CodexAppServer.recover(scenario, policy, peer.command)).toBe("reset")
      expect(yield* QuotaRecovery.history(scenario)).toMatchObject([{ outcome: "reset", acknowledged: true }])
      const review = yield* CodexAppServer.manual({ credentialID: peer.credentialID, action: "review" }, peer.command)
      expect(review.status).toBe("limit")
      expect((yield* Effect.promise(() => peer.journal.text())).trim().split("\n")).toHaveLength(1)
    }),
  )
}

for (const outcome of ["nothingToReset", "noCredit"] as const) {
  it.live(`Codex preserves ${outcome} without attempting another card`, () =>
    Effect.gen(function* () {
      const peer = yield* fixture(outcome)
      expect(yield* CodexAppServer.recover(outcome, policy, peer.command)).toBe(outcome)
      expect(yield* QuotaRecovery.history(outcome)).toMatchObject([{ outcome }])
    }),
  )
}

it.live(
  "Codex requires the intended active sign-in and explicit permission, without falling back to another profile",
  () =>
    Effect.gen(function* () {
      const peer = yield* fixture("selected")
      expect(yield* CodexAppServer.recover("selected", undefined, peer.command)).toBe("denied")
      expect(yield* CodexAppServer.recover("different", policy, peer.command)).toBe("unavailable")
      expect(yield* CodexAppServer.recover("selected", policy, [peer.missing])).toBe("unavailable")
      const legacy = yield* fixture("legacy", "chatgpt-token-sharing")
      expect(yield* CodexAppServer.recover("legacy", policy, legacy.command)).toBe("unavailable")
      expect(yield* CodexAppServer.recover("selected", policy, peer.command)).toBe("unavailable")
      expect(yield* Effect.promise(() => peer.journal.exists())).toBe(false)
      expect(yield* Effect.promise(() => legacy.journal.exists())).toBe(false)
    }),
)

it.live("switching the workspace on the same saved connection invalidates the in-flight selection", () =>
  Effect.gen(function* () {
    const account = "switch"
    const peer = yield* fixture(account)
    const credentials = yield* Credential.Service
    const result = yield* CodexAppServer.recover(account, policy, peer.command).pipe(
      Effect.provideService(
        Credential.Service,
        Credential.Service.of({
          ...credentials,
          get: (id) =>
            credentials.get(id).pipe(
              Effect.tap((saved) => {
                if (saved?.value.type !== "oauth" || saved.value.metadata?.accountID !== account) return Effect.void
                return credentials.update(id, {
                  value: { ...saved.value, metadata: { accountID: "different" } },
                })
              }),
            ),
        }),
      ),
    )
    expect(result).toBe("cancelled")
    expect(yield* Effect.promise(() => peer.journal.exists())).toBe(false)
    expect(yield* QuotaRecovery.history(account)).toMatchObject([{ outcome: "cancelled" }])
  }),
)
