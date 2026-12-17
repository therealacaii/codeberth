import { Schema } from "effect"
import { parseGitHubPR, publicGitHub, type GitHubLimit } from "./github-pr"

const nullable = Schema.NullOr(Schema.String)

const line = Schema.optional(Schema.NullOr(Schema.Int))

const Item = Schema.Struct({ number: Schema.Int, title: Schema.String, body: Schema.optional(nullable) })

const Head = Schema.Struct({
  ref: Schema.String,
  sha: Schema.String,
  repo: Schema.NullOr(Schema.Struct({ full_name: Schema.String })),
})

const Pull = Schema.Struct({ ...Item.fields, head: Head })

const Runs = Schema.Struct({
  check_runs: Schema.Array(
    Schema.Struct({
      id: Schema.Int,
      name: Schema.String,
      conclusion: nullable,
      html_url: Schema.String,
      output: Schema.Struct({ title: nullable, summary: nullable }),
    }),
  ),
})

const Status = Schema.Struct({
  statuses: Schema.Array(
    Schema.Struct({ context: Schema.String, state: Schema.String, description: nullable, target_url: nullable }),
  ),
})

const Annotation = Schema.Struct({ path: Schema.String, start_line: Schema.Int, message: Schema.String })

const Comment = Schema.Struct({
  html_url: Schema.String,
  body: nullable,
  path: Schema.optional(Schema.String),
  line,
  original_line: line,
  commit_id: Schema.optional(nullable),
})

export type Problem = "denied" | "limited" | "unavailable"

export type Target = { repo: string; number: number; kind: "pull" | "issues" }

export type Finding = { name: string; text: string; url: string; path?: string; line?: number; stale?: boolean }

export function target(input: string): Target | undefined {
  const url = URL.parse(input.trim())

  if (!url || url.port || !/^\/[^/]+\/[^/]+\/(issues|pull)\/\d+(?:\/|$)/.test(url.pathname)) return
  const kind = url.pathname.split("/")[3] === "issues" ? "issues" : "pull"
  url.pathname = url.pathname.replace(/^(\/[^/]+\/[^/]+)\/issues\//, "$1/pull/")
  const ref = parseGitHubPR(url.href)

  if (ref) return { repo: `${ref.owner}/${ref.repo}`, number: ref.number, kind }
}

export function link(item: Target) {
  return `https://github.com/${item.repo}/${item.kind}/${item.number}`
}

function request(repo: string, signal: AbortSignal, limit: GitHubLimit) {
  if (!parseGitHubPR(`https://github.com/${repo}/pull/1`) || repo.split("/").length !== 2) throw new Error("repository")

  return async <T>(path: string, schema: Schema.Codec<T, unknown>) => {
    const body = await limit.read?.(repo, path, signal)

    if (body !== undefined) return Schema.decodeUnknownSync(Schema.fromJsonString(schema))(body)

    const response = await publicGitHub(limit, `${repo}/${path}`, AbortSignal.any([signal, AbortSignal.timeout(15000)]))

    if ([401, 403, 404].includes(response.status)) throw new Error("denied")

    if (!response.ok || response.headers.get("link")?.includes('rel="next"')) throw new Error("unavailable")

    return Schema.decodeUnknownSync(schema)(await response.json())
  }
}

// SAFETY: Rejections from fetch and createLatest are untyped. Only expose known GitHub failure codes.
// oxlint-disable-next-line anti-slop/no-unknown-parameters
export function problem(error: unknown): Problem {
  return error instanceof Error && (error.message === "limited" || error.message === "denied")
    ? error.message
    : "unavailable"
}

export async function candidates(
  repositories: readonly string[],
  branch: string,
  signal: AbortSignal,
  limit: GitHubLimit,
) {
  const found = new Map<string, string>()
  const owners = new Set(repositories.map((repo) => repo.split("/")[0]))

  const results = await Promise.allSettled(
    repositories.flatMap((repo) =>
      [...owners].map(async (owner) => {
        const get = request(repo, signal, limit)
        const query = new URLSearchParams({ state: "open", head: `${owner}:${branch}`, per_page: "100" })
        const pulls = await get(`pulls?${query}`, Schema.Array(Pull))

        for (const pr of pulls) {
          if (
            pr.head.ref !== branch ||
            !repositories.some((name) => name.toLowerCase() === pr.head.repo?.full_name.toLowerCase())
          )
            continue
          found.set(link({ repo, kind: "pull", number: pr.number }), pr.title)
        }
      }),
    ),
  )

  const failed = results.find((result) => result.status === "rejected")

  return { found, error: failed && problem(failed.reason) }
}

export async function details(item: Target, signal: AbortSignal, limit: GitHubLimit) {
  const get = request(item.repo, signal, limit)

  if (item.kind === "issues") return { item, info: await get(`issues/${item.number}`, Item) }
  const info = await get(`pulls/${item.number}`, Pull)

  return { item, info, head: info.head }
}

export type Details = Awaited<ReturnType<typeof details>>

export function outcome(state: string | null) {
  if (!state || state === "pending") return "pending"

  if (state === "success") return "passed"

  if (state === "neutral" || state === "skipped") return "skipped"

  return "failed"
}

export async function checks(detail: Details, signal: AbortSignal, limit: GitHubLimit) {
  const get = request(detail.item.repo, signal, limit)
  const prefix = `commits/${encodeURIComponent(detail.head?.sha ?? "")}`

  const [runs, status] = await Promise.allSettled([
    get(`${prefix}/check-runs?per_page=100`, Runs),
    get(`${prefix}/status?per_page=100`, Status),
  ])

  const failure = runs.status === "rejected" ? runs : status.status === "rejected" ? status : undefined

  const rows = [
    ...(runs.status === "fulfilled" ? runs.value.check_runs : []).map((run) => ({
      name: run.name,
      text: run.output.summary || run.output.title || run.name,
      url: run.html_url,
      state: outcome(run.conclusion),
      id: run.id,
    })),
    ...(status.status === "fulfilled" ? status.value.statuses : []).map((row) => ({
      name: row.context,
      text: row.description || row.context,
      url: row.target_url || `${link(detail.item)}/checks`,
      state: outcome(row.state),
      id: undefined,
    })),
  ]

  const error = failure && problem(failure.reason)

  const state = rows.some((row) => row.state === "failed")
    ? "failed"
    : error
      ? error
      : !rows.length
        ? "none"
        : rows.some((row) => row.state === "pending")
          ? "pending"
          : rows.some((row) => row.state === "passed")
            ? "passed"
            : "skipped"

  return { rows, state, error, time: Date.now() } as const
}

export async function annotations(repo: string, id: number, signal: AbortSignal, limit: GitHubLimit) {
  return request(repo, signal, limit)(`check-runs/${id}/annotations?per_page=100`, Schema.Array(Annotation))
}

export async function reviews(detail: Details, signal: AbortSignal, limit: GitHubLimit) {
  const get = request(detail.item.repo, signal, limit)

  const rows = await Promise.all(
    ["comments", "reviews"].map((kind) =>
      get(`pulls/${detail.item.number}/${kind}?per_page=100`, Schema.Array(Comment)),
    ),
  )

  return rows
    .flat()
    .filter((comment) => comment.body?.trim())
    .map((comment) => ({
      name: `#${detail.item.number}`,
      text: comment.body ?? "",
      url: comment.html_url,
      path: comment.path,
      line: comment.line ?? comment.original_line ?? undefined,
      stale:
        !!comment.path && (comment.line === null || (!!comment.commit_id && comment.commit_id !== detail.head?.sha)),
    }))
}
