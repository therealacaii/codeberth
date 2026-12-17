import { Option, Schema } from "effect"
import { createStore } from "solid-js/store"

export type PullRequestStatus = "open" | "draft" | "merged" | "closed"

export type PullRequestInfo = {
  readonly status: PullRequestStatus
  readonly title?: string
}

export type PullRequestRef = {
  readonly owner: string
  readonly repo: string
  readonly number: number
  readonly key: string
}

export type LinkedPullRequest = PullRequestRef & { readonly url: string; readonly label?: string }

export function linkedPullRequests(links: readonly { readonly url: string; readonly label?: string }[]) {
  const requests = new Map<string, LinkedPullRequest>()

  for (const link of links) {
    const pr = parseGitHubPR(link.url)

    if (!pr || requests.has(pr.key)) continue

    requests.set(pr.key, {
      ...pr,
      url: `https://github.com/${pr.owner}/${pr.repo}/pull/${pr.number}`,
      label: link.label,
    })
  }

  return [...requests.values()]
}

type CacheEntry = {
  readonly fetchedAt: number
  readonly info?: PullRequestInfo
}

const TTL_MS = 5 * 60 * 1000

const OWNER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/

const REPO_PATTERN = /^[A-Za-z0-9._-]{1,100}$/

const NUMBER_PATTERN = /^[1-9]\d{0,9}$/

const RESERVED_OWNERS = [
  "about",
  "codespaces",
  "collections",
  "customer-stories",
  "discussions",
  "enterprise",
  "events",
  "explore",
  "features",
  "issues",
  "login",
  "marketplace",
  "new",
  "notifications",
  "orgs",
  "organizations",
  "pricing",
  "pulls",
  "readme",
  "search",
  "security",
  "settings",
  "signup",
  "site",
  "sponsors",
  "team",
  "topics",
  "trending",
  "users",
]

const PullRequestPayload = Schema.Struct({
  title: Schema.optional(Schema.String),
  state: Schema.optional(Schema.String),
  merged: Schema.optional(Schema.Boolean),
  draft: Schema.optional(Schema.Boolean),
})

const decodePayload = Schema.decodeUnknownOption(Schema.fromJsonString(PullRequestPayload))

/** Strictly parses a GitHub PR URL into owner, repo, and number; never forwards query strings or credentials. */
export function parseGitHubPR(url: string): PullRequestRef | undefined {
  if (!URL.canParse(url)) return undefined
  const parsed = new URL(url)

  if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || parsed.username || parsed.password) {
    return undefined
  }

  const host = parsed.hostname.toLowerCase()

  if (host !== "github.com" && host !== "www.github.com") return undefined

  const segments = parsed.pathname.split("/").filter(Boolean)

  if (segments.length < 4 || segments[2] !== "pull") return undefined

  const owner = segments[0]
  const repo = segments[1]
  const rawNumber = segments[3]

  if (
    !OWNER_PATTERN.test(owner) ||
    RESERVED_OWNERS.includes(owner.toLowerCase()) ||
    !REPO_PATTERN.test(repo) ||
    repo === "." ||
    repo === ".." ||
    !NUMBER_PATTERN.test(rawNumber)
  ) {
    return undefined
  }

  const number = Number(rawNumber)

  return {
    owner,
    repo,
    number,
    key: `${owner.toLowerCase()}/${repo.toLowerCase()}#${number}`,
  }
}

/** Decodes GitHub's `/repos/{owner}/{repo}/pulls/{number}` JSON response body into status and title. */
export function decodeGitHubPR(body: string): PullRequestInfo | undefined {
  const payload = Option.getOrUndefined(decodePayload(body))

  if (!payload) return undefined

  const status: PullRequestStatus | undefined = payload.merged
    ? "merged"
    : payload.state === "closed"
      ? "closed"
      : payload.draft
        ? "draft"
        : payload.state === "open"
          ? "open"
          : undefined

  if (!status) return undefined
  const title = payload.title?.trim()

  return title ? { status, title } : { status }
}

export type GitHubPRFetcher = (ref: PullRequestRef) => Promise<PullRequestInfo | undefined>

// Only the unauthenticated REST calls in this window share this limit, never gh accounts.
export type GitHubLimit = {
  reset: number
  read?: (name: string, path: string, signal: AbortSignal) => Promise<string | undefined>
}

export class PublicGitHubLimit extends Error {
  constructor(readonly reset: number) {
    super("limited")
  }
}

export async function publicGitHub(limit: GitHubLimit, path: string, signal?: AbortSignal) {
  if (limit.reset > Date.now()) throw new PublicGitHubLimit(limit.reset)

  const response = await fetch(`https://api.github.com/repos/${path}`, {
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    signal,
    headers: { Accept: "application/vnd.github+json" },
  })

  const empty = response.headers.get("x-ratelimit-remaining") === "0"
  const retry = Number(response.headers.get("retry-after"))

  if (empty) limit.reset = Math.max(limit.reset, Number(response.headers.get("x-ratelimit-reset")) * 1000 || 0)

  if (response.status === 429 || (response.status === 403 && (empty || retry > 0))) {
    if (retry > 0) limit.reset = Math.max(limit.reset, Date.now() + retry * 1000)
    throw new PublicGitHubLimit(limit.reset)
  }

  return response
}

async function defaultFetcher(limit: GitHubLimit, ref: PullRequestRef) {
  const response = await publicGitHub(limit, `${ref.owner}/${ref.repo}/pulls/${ref.number}`).catch(() => undefined)

  if (!response?.ok) return undefined
  const body = await response.text().catch(() => undefined)

  return body ? decodeGitHubPR(body) : undefined
}

/** Reactive, TTL-cached GitHub PR metadata lookup with in-flight deduplication and negative caching for private repos. */
export function createGitHubPRCache(fetcher?: GitHubPRFetcher, now: () => number = () => Date.now()) {
  const limit = { reset: 0 }
  const [entries, setEntries] = createStore<Record<string, CacheEntry | undefined>>({})
  const inFlight = new Map<string, Promise<void>>()

  const read = (url: string): PullRequestInfo | undefined => {
    const ref = parseGitHubPR(url)

    return ref ? entries[ref.key]?.info : undefined
  }

  const load = (url: string) => {
    const ref = parseGitHubPR(url)

    if (!ref) return
    const existing = entries[ref.key]

    if (existing && now() - existing.fetchedAt < TTL_MS) return

    if (inFlight.has(ref.key)) return

    if (limit.reset > now()) return

    const task = (fetcher ? fetcher(ref) : defaultFetcher(limit, ref))
      .catch(() => undefined)
      .then((info) => {
        inFlight.delete(ref.key)
        setEntries(ref.key, { fetchedAt: now(), info })
      })

    inFlight.set(ref.key, task)
  }

  return { read, load, limit }
}
