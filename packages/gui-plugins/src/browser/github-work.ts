import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { Schema } from "effect"
import { repositoryOutput, type RepositoryInput, type RepositoryOutput } from "@opencode/plugin/gui/builtin"
import { credential, options } from "./github-access"
import { operations } from "./github-operations"

const exec = promisify(execFile)

const decode = Schema.decodeUnknownSync(repositoryOutput)

const page = Schema.Struct({ hasNextPage: Schema.Boolean, endCursor: Schema.NullOr(Schema.String) })

const connection = <S extends Schema.Top>(node: S) => Schema.Struct({ nodes: Schema.Array(node), pageInfo: page })

const summary = `number title state updatedAt author {login} labels(first:20){nodes{name}} assignees(first:20){nodes{login}}`

const comment = `author {login} body createdAt url`

const linked = `nodes {number title repository {nameWithOwner}} pageInfo {hasNextPage endCursor}`

const user = Schema.Struct({ login: Schema.String })

const searchResult = connection(
  Schema.Struct({
    repository: Schema.Struct({ nameWithOwner: Schema.String }),
    number: Schema.Number,
    title: Schema.String,
    state: Schema.String,
    updatedAt: Schema.String,
    author: Schema.NullOr(user),
    labels: Schema.Unknown,
    assignees: Schema.Unknown,
    isDraft: Schema.optional(Schema.Boolean),
    statusCheckRollup: Schema.optional(Schema.NullOr(Schema.Struct({ state: Schema.String }))),
  }),
)

const lookup = Schema.Struct({
  repository: Schema.Struct({
    viewerPermission: Schema.NullOr(Schema.String),
    entry: Schema.NullOr(
      Schema.Struct({
        number: Schema.Number,
        title: Schema.String,
        state: Schema.String,
        updatedAt: Schema.String,
        author: Schema.NullOr(user),
        labels: Schema.Unknown,
        assignees: Schema.Unknown,
        body: Schema.String,
        locked: Schema.Boolean,
        viewerCanUpdate: Schema.Boolean,
        viewerCanClose: Schema.Boolean,
        viewerCanReopen: Schema.Boolean,
        comments: connection(Schema.Unknown),
        related: connection(Schema.Unknown),
        isDraft: Schema.optional(Schema.Boolean),
        baseRefName: Schema.optional(Schema.String),
        headRefName: Schema.optional(Schema.String),
        headRefOid: Schema.optional(Schema.String),
        headRepositoryOwner: Schema.optional(Schema.NullOr(user)),
        additions: Schema.optional(Schema.Number),
        deletions: Schema.optional(Schema.Number),
        changedFiles: Schema.optional(Schema.Number),
        reviews: Schema.optional(
          connection(
            Schema.Struct({
              author: Schema.NullOr(user),
              body: Schema.String,
              createdAt: Schema.String,
              state: Schema.String,
              url: Schema.String,
              comments: connection(
                Schema.Struct({
                  path: Schema.String,
                  line: Schema.NullOr(Schema.Number),
                  body: Schema.String,
                  url: Schema.String,
                  author: Schema.NullOr(user),
                  replyTo: Schema.NullOr(Schema.Struct({ url: Schema.String })),
                }),
              ),
            }),
          ),
        ),
        statusCheckRollup: Schema.optional(
          Schema.NullOr(
            Schema.Struct({
              contexts: connection(
                Schema.Struct({
                  name: Schema.String,
                  conclusion: Schema.optional(Schema.NullOr(Schema.String)),
                  detailsUrl: Schema.optional(Schema.NullOr(Schema.String)),
                  state: Schema.optional(Schema.String),
                  status: Schema.optional(Schema.String),
                }),
              ),
            }),
          ),
        ),
      }),
    ),
  }),
})

const files = Schema.fromJsonString(
  Schema.Array(
    Schema.Array(
      Schema.Struct({
        filename: Schema.String,
        previous_filename: Schema.optional(Schema.String),
        status: Schema.String,
        additions: Schema.Number,
        deletions: Schema.Number,
        patch: Schema.optional(Schema.String),
      }),
    ),
  ),
)

const saved = Schema.fromJsonString(Schema.Struct({ id: Schema.Number, number: Schema.optional(Schema.Number) }))

export function searchTerms(input: RepositoryInput) {
  const r = input.request

  if (r.action !== "search") return ""
  const pr = r.kind === "changes"

  const state =
    r.state === "draft"
      ? "draft:true is:open"
      : r.state === "merged"
        ? "is:merged"
        : r.state === "closed" && pr
          ? "is:closed is:unmerged"
          : r.state === "all"
            ? ""
            : `is:${r.state}`

  const filter = { mine: "author:@me", assigned: "assignee:@me", review: "review-requested:@me", all: "" }[r.filter]
  const quote = (value: string) => `"${value.trim().replace(/["\\\r\n]/g, " ")}"`

  return [
    `repo:${input.name}`,
    pr ? "is:pr" : "is:issue",
    state,
    filter,
    r.author && `author:${quote(r.author.trim().replace(/^@/, ""))}`,
    r.assignee && `assignee:${quote(r.assignee.trim().replace(/^@/, ""))}`,
    r.label && `label:${quote(r.label)}`,
    r.query && `in:title,body,comments ${quote(r.query)}`,
    "sort:updated-desc",
  ]
    .filter(Boolean)
    .join(" ")
}

export async function work(input: RepositoryInput, signal: AbortSignal): Promise<RepositoryOutput> {
  return request(input, signal).catch((error: Error) => {
    if (/rate.?limit|HTTP 429/i.test(error.message)) return { status: "limited" } as const

    if (/bad credentials|401/i.test(error.message)) return { status: "expired" } as const

    if (/HTTP 40[34]|forbidden|not found/i.test(error.message)) return { status: "denied" } as const

    return { status: "failed" } as const
  })
}

async function request(input: RepositoryInput, signal: AbortSignal): Promise<RepositoryOutput> {
  const token = await credential(input.login, signal)

  if (!token) return { status: "expired" }
  const config = options(signal)

  const run = (args: string[], payload?: string) => {
    const result = exec("gh", ["api", "--hostname", "github.com", ...args], {
      ...config,
      maxBuffer: 16000000,
      env: { ...config.env, GH_TOKEN: token },
    })

    result.child.stdin?.on("error", () => undefined)
    result.child.stdin?.end(payload)

    return result.then((response) => response.stdout)
  }

  const graphql = async (
    query: string,
    variables: { q: string; cursor: string | null } | { owner: string; name: string; number: number },
  ) => {
    const raw = await run(["graphql", "--input", "-"], JSON.stringify({ query, variables }))

    const response = Schema.decodeUnknownSync(
      Schema.fromJsonString(Schema.Struct({ data: Schema.Struct({ viewer: user, result: Schema.Unknown }) })),
    )(raw)

    if (response.data.viewer.login !== input.login) throw Error("401")

    return response.data.result
  }

  const r = input.request
  const [owner, name] = input.name.split("/")
  const path = `repos/${input.name}`

  if (r.action === "diff") {
    const raw = await run([`${path}/pulls/${r.number}/files?per_page=100`, "--paginate", "--slurp"])
    const revision = await run([`${path}/pulls/${r.number}`, "--jq", ".head.sha"])

    if (revision.trim() !== r.sha) return { status: "stale" }

    const statuses = new Map([
      ["removed", "deleted"],
      ["added", "added"],
    ])

    return decode({
      status: "diff",
      files: Schema.decodeUnknownSync(files)(raw)
        .flat()
        .map((file) => ({
          file: file.filename,
          additions: file.additions,
          deletions: file.deletions,
          status: statuses.get(file.status) ?? "modified",
          patch: file.patch
            ? `--- a/${file.previous_filename ?? file.filename}\n+++ b/${file.filename}\n${file.patch}\n`
            : "",
        })),
    })
  }

  if (r.action === "search") {
    const pr = r.kind === "changes"

    const data = Schema.decodeUnknownSync(searchResult)(
      await graphql(
        `query($q:String!,$cursor:String){
      viewer{login} result:search(type:ISSUE,query:$q,first:25,after:$cursor){
        nodes{... on ${pr ? "PullRequest" : "Issue"}{repository{nameWithOwner} ${summary} ${pr ? "isDraft statusCheckRollup{state}" : ""}}}
        pageInfo{hasNextPage endCursor}
      }
    }`,
        { q: searchTerms(input), cursor: r.cursor || null },
      ),
    )

    return decode({
      status: "list",
      items: data.nodes
        .filter((item) => item.repository.nameWithOwner.toLowerCase() === input.name.toLowerCase())
        .map((item) => ({ ...item, checking: item.statusCheckRollup?.state === "PENDING" })),
      cursor: data.pageInfo.hasNextPage ? data.pageInfo.endCursor : "",
    })
  }

  if (r.action === "detail") {
    const pr = r.kind === "changes"

    const repo = Schema.decodeUnknownSync(lookup.fields.repository)(
      await graphql(
        `query($owner:String!,$name:String!,$number:Int!){
      viewer{login} result:repository(owner:$owner,name:$name){
        viewerPermission entry:${pr ? "pullRequest" : "issue"}(number:$number){
          ${summary} body locked viewerCanUpdate viewerCanClose viewerCanReopen
          comments(last:100){nodes{${comment}} pageInfo{hasNextPage:hasPreviousPage endCursor}}
          ${
            pr
              ? `isDraft baseRefName headRefName headRefOid headRepositoryOwner{login} additions deletions changedFiles
          related:closingIssuesReferences(first:50){${linked}}
          reviews(last:50){nodes{${comment} state comments(first:50){nodes{path line body url author{login} replyTo{url}} pageInfo{hasNextPage endCursor}}} pageInfo{hasNextPage:hasPreviousPage endCursor}}
          statusCheckRollup{contexts(first:100){nodes{... on CheckRun{name conclusion status detailsUrl} ... on StatusContext{name:context state}} pageInfo{hasNextPage endCursor}}}`
              : `related:closedByPullRequestsReferences(first:50,includeClosedPrs:true){${linked}}`
          }
        }
      }
    }`,
        { owner, name, number: r.number },
      ),
    )

    const item = repo.entry

    if (!item) return { status: "denied" }
    const checks = item.statusCheckRollup?.contexts

    return decode({
      ...item,
      status: "detail",
      viewerCanComment: !item.locked || ["WRITE", "MAINTAIN", "ADMIN"].includes(repo.viewerPermission ?? ""),
      comments: item.comments.nodes,
      related: item.related.nodes,
      partial: [
        item.comments,
        item.related,
        item.reviews,
        checks,
        ...(item.reviews?.nodes.map((review) => review.comments) ?? []),
      ].some((group) => group?.pageInfo.hasNextPage),
      change: pr
        ? {
            head: [item.headRepositoryOwner?.login, item.headRefName].filter(Boolean).join(":"),
            sha: item.headRefOid,
            write: ["WRITE", "MAINTAIN", "ADMIN"].includes(repo.viewerPermission ?? ""),
            base: item.baseRefName,
            additions: item.additions,
            deletions: item.deletions,
            files: item.changedFiles,
            reviews: item.reviews?.nodes.map((review) => ({
              ...review,
              notes: review.comments.nodes.map((note) => ({
                ...note,
                id: note.url.split("#discussion_r")[1] ?? "",
                root: (note.replyTo?.url ?? note.url).split("#discussion_r")[1] ?? "",
              })),
            })),
            checkLinks: checks?.nodes.map((check) => check.detailsUrl ?? null),
            checks:
              checks?.nodes.map((check) => `${check.name}: ${check.conclusion ?? check.status ?? check.state}`) ?? [],
          }
        : undefined,
    })
  }

  if (r.action === "runs" || r.action === "jobs" || r.action === "log") return operations(path, r, run)

  if ((await run(["user", "--jq", ".login"])).trim() !== input.login) return { status: "expired" }

  if ("sha" in r || r.action === "publish") return operations(path, r, run)
  const target = `${path}/issues`
  const endpoint = r.action === "create" ? target : `${target}/${r.number}`

  if (r.action !== "create") {
    const current = await run([endpoint, "--jq", `if .pull_request then "pr" else .number end`])

    if (current.trim() !== String(r.number)) return { status: "denied" }
  }

  const payload =
    r.action === "comment"
      ? { body: r.body }
      : "title" in r
        ? { title: r.title, body: r.body }
        : { state: r.action === "close" ? "closed" : "open" }

  const raw = await run(
    [
      r.action === "comment" ? `${endpoint}/comments` : endpoint,
      "--method",
      r.action === "comment" || r.action === "create" ? "POST" : "PATCH",
      "--input",
      "-",
    ],
    JSON.stringify(payload),
  )

  const result = Schema.decodeUnknownSync(saved)(raw)
  const number = r.action === "create" ? result.number : r.number

  return number ? { status: "saved", number } : { status: "failed" }
}
