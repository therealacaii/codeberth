import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { access, chmod, constants, mkdtemp, symlink } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { promisify } from "node:util"
import type { RepositoryAccount, RepositoryCatalog } from "@opencode/plugin/gui/builtin"
import { Option, Schema } from "effect"

const exec = promisify(execFile)

const login = Schema.String.check(Schema.isPattern(/^[\w-]{1,100}$/))

export const identitiesStore = { schema: Schema.Array(login), initial: [] }

const identities = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      hosts: Schema.Struct({
        "github.com": Schema.optional(
          Schema.Array(
            Schema.Struct({
              login: Schema.optional(login),
              active: Schema.Boolean,
              state: Schema.String,
              tokenSource: Schema.optional(Schema.String),
            }),
          ),
        ),
      }),
    }),
  ),
)

const rollup = Schema.optional(
  Schema.NullOr(
    Schema.Struct({
      state: Schema.String,
      id: Schema.optional(Schema.String),
      contexts: Schema.optional(
        Schema.Struct({
          totalCount: Schema.Number,
          nodes: Schema.Array(
            Schema.Struct({ id: Schema.String, completedAt: Schema.optional(Schema.NullOr(Schema.String)) }),
          ),
        }),
      ),
    }),
  ),
)

const pages = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Array(
      Schema.Struct({
        data: Schema.Struct({
          viewer: Schema.Struct({
            login,
            repositories: Schema.Struct({
              nodes: Schema.Array(
                Schema.Struct({
                  nameWithOwner: Schema.String.check(Schema.isPattern(/^[\w-]+\/(?!\.{1,2}$)[\w.-]+$/)),
                  isPrivate: Schema.Boolean,
                  isFork: Schema.Boolean,
                  defaultBranchRef: Schema.optional(
                    Schema.NullOr(
                      Schema.Struct({
                        target: Schema.Struct({ statusCheckRollup: rollup }),
                      }),
                    ),
                  ),
                  pullRequests: Schema.optional(
                    Schema.Struct({
                      nodes: Schema.Array(Schema.Struct({ statusCheckRollup: rollup })),
                    }),
                  ),
                  viewerPermission: Schema.NullOr(Schema.Literals(["ADMIN", "MAINTAIN", "WRITE", "TRIAGE", "READ"])),
                }),
              ),
            }),
          }),
          rateLimit: Schema.Struct({ remaining: Schema.Number, resetAt: Schema.String }),
        }),
      }),
    ),
  ),
)

const query = `query($endCursor: String) {
  viewer {
    login
    repositories(first: 100, after: $endCursor, affiliations: [OWNER,COLLABORATOR,ORGANIZATION_MEMBER], orderBy: {field: NAME, direction: ASC}) {
      nodes {
        nameWithOwner isPrivate isFork viewerPermission
        defaultBranchRef { target { ... on Commit { statusCheckRollup { ...result } } } }
        pullRequests(first:5,states:OPEN,orderBy:{field:UPDATED_AT,direction:DESC}) {
          nodes { statusCheckRollup { ...result } }
        }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
  rateLimit { remaining resetAt }
}
fragment result on StatusCheckRollup {
  id state
  contexts(first: 10) {
    totalCount
    nodes {
      ... on CheckRun { id completedAt }
      ... on StatusContext { id }
    }
  }
}`

export function options(signal: AbortSignal) {
  return {
    signal,
    timeout: 20000,
    maxBuffer: 8_000_000,
    env: {
      ...process.env,
      GH_PROMPT_DISABLED: "1",
      GH_NO_UPDATE_NOTIFIER: "1",
      GH_DEBUG: undefined,
      GH_TOKEN: undefined,
      GITHUB_TOKEN: undefined,
      ...(process.platform === "darwin" && {
        PATH: `${process.env.PATH || "/usr/bin:/bin"}:/opt/homebrew/bin:/usr/local/bin`,
      }),
    },
  }
}

// gh writes hosts.yml even when Keychain refuses a credential. Route both
// configuration files to the null device before gh can request a device code.
// The private directory also rejects new files and atomic replacements.
async function loginDirectory() {
  if (process.platform !== "darwin") return

  const directory = await mkdtemp(path.join(tmpdir(), "codeberth-gh-"))

  await Promise.all(["hosts.yml", "config.yml"].map((name) => symlink("/dev/null", path.join(directory, name))))
  await chmod(directory, 0o500)

  const writable = await access(directory, constants.W_OK).then(
    () => true,
    () => false,
  )

  if (!writable) return directory
}

export async function credential(user: string, signal: AbortSignal) {
  const config = options(signal)

  return exec("gh", ["auth", "token", "--secure-storage", "--no-refresh", "--hostname", "github.com", "--user", user], {
    ...config,
    env: { ...config.env, GH_CONFIG_DIR: "/var/empty" },
  }).then(
    (result) => result.stdout.trim(),
    () => undefined,
  )
}

export async function review(input: { login: string; name: string; path: string }, signal: AbortSignal) {
  if (input.name.split("/").some((part) => part === "." || part === "..")) return { status: "denied" } as const
  const token = await credential(input.login, signal)

  if (!token) return { status: "denied" } as const
  const config = options(signal)

  return exec("gh", ["api", "--hostname", "github.com", `repos/${input.name}/${input.path}`, "--include"], {
    ...config,
    env: { ...config.env, GH_TOKEN: token },
  }).then(
    ({ stdout }) => {
      const separator = /\r?\n\r?\n/.exec(stdout)

      if (!separator || /^link:.*rel="next"/im.test(stdout.slice(0, separator.index))) return { status: "unavailable" } as const

      return { status: "ok", body: stdout.slice(separator.index + separator[0].length) } as const
    },
    (error: Error & { stderr?: string }) => {
      const message = error.stderr ?? ""

      if (/rate.?limit|HTTP 429/i.test(message)) return { status: "limited" } as const

      if (/HTTP 40[134]/i.test(message)) return { status: "denied" } as const

      return { status: "unavailable" } as const
    },
  )
}

async function verified(user: string, signal: AbortSignal): Promise<RepositoryAccount["state"]> {
  const token = await credential(user, signal)

  if (!token) return "unsecured"

  const config = options(signal)

  const viewer = await exec("gh", ["api", "--hostname", "github.com", "user", "--jq", ".login"], {
    ...config,
    env: { ...config.env, GH_TOKEN: token },
  }).then(
    (result) => result.stdout.trim(),
    () => undefined,
  )

  return viewer === user ? "connected" : "expired"
}

// gh stores the active credential separately from its named user entries.
// GH_CONFIG_DIR does not isolate this empty-account Keychain item.
const activeItem = ["-s", "gh:github.com", "-a", ""]

async function activeCredential() {
  const result = await exec("/usr/bin/security", ["find-generic-password", ...activeItem, "-w"], {
    timeout: 60_000,
    maxBuffer: 4096,
  }).then(
    (response) => response.stdout.replace(/\n$/, ""),
    (error: NodeJS.ErrnoException) => (Number(error.code) === 44 ? null : undefined),
  )

  // Only errSecItemNotFound means the slot was empty. Reject values that
  // cannot round-trip through security's single-line input protocol.
  if (result === null) return null

  return result && /^[a-zA-Z0-9_:+/=-]{1,3950}$/.test(result) ? result : undefined
}

async function restoreActive(previous: string | null) {
  const current = await activeCredential()

  if (current === previous) return true

  if (previous === null) {
    if (!current) return false

    await exec("/usr/bin/security", ["delete-generic-password", ...activeItem], { timeout: 60_000 }).catch(
      () => undefined,
    )
  } else {
    // Keep the Keychain representation opaque and out of argv, IPC and logs.
    await new Promise<void>((resolve) => {
      const child = execFile("/usr/bin/security", ["-i"], { timeout: 60_000 }, () => resolve())

      child.stdin?.on("error", () => undefined)
      child.stdin?.end(`add-generic-password -U -s gh:github.com -a '' -w ${previous}\n`)
    })
  }

  return (await activeCredential()) === previous
}

export async function signIn(display: (code: string) => void, signal: AbortSignal) {
  const directory = await loginDirectory().catch(() => undefined)

  if (!directory) return { status: "unsecured" } as const

  const previous = await activeCredential()

  if (previous === undefined || signal.aborted) return { status: "unsecured" } as const

  const result = await deviceLogin(directory, display, signal).catch(() => ({ status: "failed" }) as const)

  // Restoration must outlive a closed window or cancelled device request.
  if (!(await restoreActive(previous))) return { status: "restore" } as const

  if ("status" in result) return result

  const state = await verified(result.login, signal)

  if (state !== "connected") return { status: state } as const

  return { status: "complete", login: result.login } as const
}

function deviceLogin(directory: string, display: (code: string) => void, signal: AbortSignal) {
  const config = options(signal)

  return new Promise<{ login: string } | { status: "expired" | "denied" | "failed" | "unsecured" }>((resolve) => {
    const child = execFile(
      "gh",
      ["auth", "login", "--hostname", "github.com", "--web", "--skip-ssh-key"],
      {
        ...config,
        signal: undefined,
        timeout: 900_000,
        // Only the requesting window opens the fixed device URL.
        env: { ...config.env, GH_CONFIG_DIR: directory, GH_BROWSER: "/usr/bin/true", NO_COLOR: "1" },
      },
      (error, _, stderr) => {
        if (/plain ?text|keyring|keychain/i.test(stderr)) return resolve({ status: "unsecured" })

        if (!error) {
          const user = stderr.match(/Logged in as ([\w-]{1,100})\s*$/m)?.[1]

          return resolve(user ? { login: user } : { status: "failed" })
        }

        if (error.killed || /expired_token|token expired|code (?:has )?expired|device flow timed out/i.test(stderr))
          return resolve({ status: "expired" })

        if (/access_denied|access denied|authorization (?:was )?denied/i.test(stderr))
          return resolve({ status: "denied" })

        resolve({ status: "failed" })
      },
    )

    let tail = ""

    const cancel = () => child.kill()

    signal.addEventListener("abort", cancel, { once: true })
    child.once("close", () => signal.removeEventListener("abort", cancel))
    child.stdin?.end()
    child.stderr?.on("data", (chunk) => {
      tail = (tail + chunk).slice(-512)
      const match = tail.match(/\b[A-Z0-9]{4}-[A-Z0-9]{4}\b/)

      if (!match || signal.aborted) return

      display(match[0])
      tail = ""
    })
  })
}

export async function accounts(signal: AbortSignal, saved: readonly string[] = []): Promise<RepositoryAccount[]> {
  const result = await exec(
    "gh",
    ["auth", "status", "--no-refresh", "--hostname", "github.com", "--json", "hosts"],
    options(signal),
  ).catch(() => undefined)

  const decoded = identities(result?.stdout)

  if (Option.isNone(decoded) && !saved.length) throw new Error("github.accounts.unavailable")

  const hosts = Option.isSome(decoded) ? (decoded.value.hosts["github.com"] ?? []) : []

  const existing = hosts.flatMap((account): RepositoryAccount[] =>
    account.login
      ? [
          {
            login: account.login,
            active: account.active,
            state:
              account.state !== "success" ? "expired" : account.tokenSource === "keyring" ? "connected" : "unsecured",
          },
        ]
      : [],
  )

  const missing = saved.filter((user) => !existing.some((entry) => entry.login === user))

  const extra = await Promise.all(
    missing.map(async (user) => ({
      login: user,
      active: false,
      state: await verified(user, signal),
    })),
  )

  return [...existing, ...extra]
}

export async function catalog(user: string, signal: AbortSignal): Promise<RepositoryCatalog> {
  // Never switch the user's global gh account or send credentials across IPC.
  const config = options(signal)

  const key = await credential(user, signal)

  if (!key) return { status: "expired" }

  const result = await exec(
    "gh",
    ["api", "--hostname", "github.com", "graphql", "--paginate", "--slurp", "-f", `query=${query}`],
    {
      ...config,
      env: { ...config.env, GH_TOKEN: key },
    },
  ).then(
    (response) => ({ status: "ok", stdout: response.stdout }) as const,
    (error: Error & { stderr?: string }) => {
      // error.message includes our GraphQL query, which itself contains "rateLimit".
      const message = error.stderr ?? ""

      if (/rate.?limit|HTTP 429/i.test(message)) return { status: "limited" } as const

      if (/bad credentials|HTTP 401/i.test(message)) return { status: "expired" } as const

      return { status: "unavailable" } as const
    },
  )

  if (result.status !== "ok") return result
  const decoded = pages(result.stdout)

  if (Option.isNone(decoded)) return { status: "unavailable" }
  const last = decoded.value.at(-1)?.data.rateLimit

  if (!last || decoded.value.some((page) => page.data.viewer.login !== user)) return { status: "unavailable" }

  return {
    status: "ok",
    login: user,
    remaining: last.remaining,
    reset: last.resetAt,
    items: decoded.value.flatMap((page) =>
      page.data.viewer.repositories.nodes.map((node) => {
        const results = [
          node.defaultBranchRef?.target.statusCheckRollup,
          ...(node.pullRequests?.nodes.map((pr) => pr.statusCheckRollup) ?? []),
        ].filter((result) => result != null)

        const checks = checkStatus(results.map((result) => result.state))

        const versions = results
          .flatMap((result) => (checkStatus([result.state]) === checks ? [JSON.stringify(result)] : []))
          .sort()

        return {
          name: node.nameWithOwner,
          private: node.isPrivate,
          fork: node.isFork,
          permission: node.viewerPermission ?? "UNKNOWN",
          checks,
          checkVersion: checks ? createHash("sha256").update(versions.join("\n")).digest("hex") : undefined,
        }
      }),
    ),
  }
}

function checkStatus(states: (string | undefined)[]) {
  if (states.includes("ERROR") || states.includes("FAILURE")) return "failure"

  if (states.includes("PENDING") || states.includes("EXPECTED")) return "in_progress"

  if (states.includes("SUCCESS")) return "success"
}
