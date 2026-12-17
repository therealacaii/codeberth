import { stripVTControlCharacters } from "node:util"
import { Schema } from "effect"
import { repositoryOutput, type RepositoryInput, type RepositoryOutput } from "@opencode/plugin/gui/builtin"

const decode = Schema.decodeUnknownSync(repositoryOutput)

const runs = Schema.fromJsonString(
  Schema.Struct({ total_count: Schema.Number, workflow_runs: Schema.Array(Schema.Unknown) }),
)

const jobs = Schema.fromJsonString(Schema.Array(Schema.Struct({ jobs: Schema.Array(Schema.Unknown) })))

const revision = Schema.fromJsonString(
  Schema.Struct({
    node_id: Schema.String,
    head: Schema.Struct({ sha: Schema.String }),
    base: Schema.Struct({ ref: Schema.String }),
  }),
)

const attempt = Schema.fromJsonString(
  Schema.Struct({ head_sha: Schema.String, run_attempt: Schema.Number, conclusion: Schema.NullOr(Schema.String) }),
)

const created = Schema.fromJsonString(Schema.Struct({ number: Schema.Number }))

const merged = Schema.fromJsonString(Schema.Struct({ merged: Schema.Boolean }))

type Request = Exclude<
  RepositoryInput["request"],
  { action: "search" | "detail" | "diff" | "create" | "edit" | "close" | "reopen" | "comment" }
>

export async function operations(
  path: string,
  r: Request,
  run: (args: string[], payload?: string) => Promise<string>,
): Promise<RepositoryOutput> {
  const actions = `${path}/actions`
  const write = async () => (await run([path, "--jq", ".permissions.push"])).trim() === "true"

  const send = (url: string, method: string, data: Record<string, string | number | boolean>) =>
    run([url, "--method", method, "--input", "-"], JSON.stringify(data))

  if (r.action === "runs") {
    const query = new URLSearchParams({ per_page: "25", page: String(r.page) })

    if (r.branch) query.set("branch", r.branch)

    if (r.state) query.set("status", r.state)
    const result = Schema.decodeUnknownSync(runs)(await run([`${actions}/runs?${query}`]))

    return decode({ status: "runs", items: result.workflow_runs, more: r.page * 25 < result.total_count })
  }

  if (r.action === "jobs") {
    const workflow = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown))(
      await run([`${actions}/runs/${r.id}`]),
    )

    const result = Schema.decodeUnknownSync(jobs)(
      await run([`${actions}/runs/${r.id}/jobs?per_page=100`, "--paginate", "--slurp"]),
    )

    return decode({ status: "jobs", run: workflow, items: result.flatMap((page) => page.jobs), write: await write() })
  }

  if (r.action === "log") {
    const text = await run([`${actions}/jobs/${r.id}/logs`])

    return { status: "log", text: stripVTControlCharacters(text) }
  }

  if (r.action === "rerun") {
    if (!(await write())) return { status: "denied" }
    const url = `${actions}/runs/${r.id}`
    const current = Schema.decodeUnknownSync(attempt)(await run([url]))

    if (current.head_sha !== r.sha || current.run_attempt !== r.attempt || current.conclusion !== "failure")
      return { status: "stale" }
    await run([`${url}/rerun-failed-jobs`, "--method", "POST"])

    return { status: "queued" }
  }

  const pulls = `${path}/pulls`

  if (r.action === "publish") {
    const raw = await send(pulls, "POST", { head: r.head, base: r.base, title: r.title, body: r.body, draft: r.draft })

    return decode({ status: "saved", number: Schema.decodeUnknownSync(created)(raw).number })
  }

  const url = `${pulls}/${r.number}`
  const current = Schema.decodeUnknownSync(revision)(await run([url]))

  if (current.head.sha !== r.sha || current.base.ref !== r.base) return { status: "stale" }

  switch (r.action) {
    case "ready": {
      const result = await run(
        ["graphql", "--input", "-", "--jq", ".data.markPullRequestReadyForReview.pullRequest.isDraft"],
        JSON.stringify({
          query: `mutation($id:ID!){markPullRequestReadyForReview(input:{pullRequestId:$id}){pullRequest{isDraft}}}`,
          variables: { id: current.node_id },
        }),
      )

      if (result.trim() !== "false") return { status: "failed" }
      break
    }

    case "merge": {
      const result = await send(`${url}/merge`, "PUT", { sha: r.sha })

      if (!Schema.decodeUnknownSync(merged)(result).merged) return { status: "failed" }
      break
    }

    case "review":
      await send(`${url}/reviews`, "POST", { event: r.event, body: r.body, commit_id: r.sha })
      break
    case "line":
      await send(`${url}/comments`, "POST", {
        body: r.body,
        path: r.file,
        line: r.line,
        side: r.side,
        commit_id: r.sha,
      })
      break
    case "reply":
      await send(`${url}/comments/${r.id}/replies`, "POST", { body: r.body })
      break
    case "update":
      await send(url, "PATCH", { title: r.title, body: r.body })
      break
    case "stop":
    case "restore":
      await send(url, "PATCH", { state: r.action === "stop" ? "closed" : "open" })
      break
  }

  return { status: "saved", number: r.number }
}
