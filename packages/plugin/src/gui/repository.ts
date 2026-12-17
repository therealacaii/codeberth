import { Schema } from "effect"

const name = Schema.String.check(Schema.isPattern(/^[\w-]+\/(?!\.{1,2}$)[\w.-]+$/))

const number = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 2147483647 }))

const short = Schema.String.check(Schema.isMaxLength(256))

const body = Schema.String.check(Schema.isMaxLength(65536))

const kind = Schema.Literals(["issues", "changes"])

const actor = Schema.NullOr(Schema.Struct({ login: Schema.String }))

const comment = Schema.Struct({ author: actor, body: Schema.String, createdAt: Schema.String, url: Schema.String })

const id = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }))

const sha = Schema.String.check(Schema.isPattern(/^[a-f0-9]{40}$/))

const revision = { number, sha, base: short }

const check = { id, name: Schema.String, status: Schema.String, conclusion: Schema.NullOr(Schema.String) }

const timing = {
  started_at: Schema.optional(Schema.NullOr(Schema.String)),
  completed_at: Schema.optional(Schema.NullOr(Schema.String)),
}

const workflow = Schema.Struct({
  ...check,
  head_branch: Schema.NullOr(Schema.String),
  head_sha: sha,
  run_attempt: number,
  run_number: Schema.optional(number),
  event: Schema.optional(Schema.String),
  actor: Schema.optional(actor),
  triggering_actor: Schema.optional(actor),
  run_started_at: Schema.optional(Schema.NullOr(Schema.String)),
  updated_at: Schema.optional(Schema.String),
  path: Schema.optional(Schema.String),
  display_title: Schema.String,
  created_at: Schema.String,
})

const reference = Schema.Struct({ number, title: Schema.String, repository: Schema.Struct({ nameWithOwner: name }) })

const item = {
  number,
  title: Schema.String,
  state: Schema.Literals(["OPEN", "CLOSED", "MERGED"]),
  author: actor,
  updatedAt: Schema.String,
  isDraft: Schema.optional(Schema.Boolean),
  checking: Schema.optional(Schema.Boolean),
  labels: Schema.Struct({ nodes: Schema.Array(Schema.Struct({ name: Schema.String })) }),
  assignees: Schema.Struct({ nodes: Schema.Array(Schema.Struct({ login: Schema.String })) }),
}

const request = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("search"),
    kind,
    query: short,
    author: short,
    assignee: short,
    label: short,
    state: Schema.Literals(["all", "open", "closed", "merged", "draft"]),
    filter: Schema.Literals(["all", "mine", "assigned", "review"]),
    cursor: short,
  }),
  Schema.Struct({ action: Schema.Literal("detail"), kind, number }),
  Schema.Struct({ action: Schema.Literal("diff"), number, sha }),
  Schema.Struct({ action: Schema.Literal("runs"), branch: short, state: short, page: number }),
  Schema.Struct({ action: Schema.Literal("jobs"), id }),
  Schema.Struct({ action: Schema.Literal("log"), id }),
  Schema.Struct({ action: Schema.Literal("rerun"), id, sha, attempt: number }),
  Schema.Struct({
    action: Schema.Literal("publish"),
    title: short,
    body,
    head: short,
    base: short,
    draft: Schema.Boolean,
  }),
  Schema.Struct({ action: Schema.Literal("update"), ...revision, title: short, body }),
  Schema.Struct({ action: Schema.Literals(["ready", "stop", "restore", "merge"]), ...revision }),
  Schema.Struct({
    action: Schema.Literal("review"),
    ...revision,
    event: Schema.Literals(["COMMENT", "APPROVE", "REQUEST_CHANGES"]),
    body,
  }),
  Schema.Struct({ action: Schema.Literal("reply"), ...revision, id, body }),
  Schema.Struct({
    action: Schema.Literal("line"),
    ...revision,
    file: Schema.String,
    line: number,
    side: Schema.Literals(["LEFT", "RIGHT"]),
    body,
  }),
  Schema.Struct({ action: Schema.Literal("create"), title: short, body }),
  Schema.Struct({ action: Schema.Literal("edit"), number, title: short, body }),
  Schema.Struct({ action: Schema.Literal("comment"), number, body }),
  Schema.Struct({ action: Schema.Literals(["close", "reopen"]), number }),
])

/** Account-scoped operations available from the repository browser. */
export const repositoryInput = Schema.Struct({
  login: Schema.String.check(Schema.isPattern(/^[\w-]{1,100}$/)),
  name,
  request,
})

/** A repository page, discussion, change set or confirmed issue number. */
export const repositoryOutput = Schema.Union([
  Schema.Struct({ status: Schema.Literals(["expired", "limited", "failed", "denied", "stale"]) }),
  Schema.Struct({
    status: Schema.Literal("runs"),
    more: Schema.Boolean,
    items: Schema.Array(workflow),
  }),
  Schema.Struct({
    status: Schema.Literal("jobs"),
    run: workflow,
    write: Schema.Boolean,
    items: Schema.Array(
      Schema.Struct({
        ...check,
        ...timing,
        runner_name: Schema.optional(Schema.NullOr(Schema.String)),
        labels: Schema.optional(Schema.Array(Schema.String)),
        steps: Schema.Array(
          Schema.Struct({
            ...timing,
            number: Schema.optional(number),
            name: Schema.String,
            status: Schema.String,
            conclusion: Schema.NullOr(Schema.String),
          }),
        ),
      }),
    ),
  }),
  Schema.Struct({ status: Schema.Literal("log"), text: Schema.String }),
  Schema.Struct({ status: Schema.Literal("queued") }),
  Schema.Struct({ status: Schema.Literal("saved"), number }),
  Schema.Struct({ status: Schema.Literal("list"), items: Schema.Array(Schema.Struct(item)), cursor: Schema.String }),
  Schema.Struct({
    status: Schema.Literal("detail"),
    ...item,
    body: Schema.String,
    viewerCanUpdate: Schema.Boolean,
    viewerCanClose: Schema.optional(Schema.Boolean),
    viewerCanReopen: Schema.optional(Schema.Boolean),
    viewerCanComment: Schema.Boolean,
    comments: Schema.Array(comment),
    related: Schema.Array(reference),
    partial: Schema.Boolean,
    change: Schema.optional(
      Schema.Struct({
        head: Schema.String,
        sha,
        write: Schema.Boolean,
        base: Schema.String,
        additions: Schema.Number,
        deletions: Schema.Number,
        files: Schema.Number,
        reviews: Schema.Array(
          Schema.Struct({
            ...comment.fields,
            state: Schema.String,
            notes: Schema.Array(
              Schema.Struct({
                id: Schema.String,
                root: Schema.String,
                path: Schema.String,
                line: Schema.NullOr(Schema.Number),
                body: Schema.String,
                url: Schema.String,
                author: actor,
              }),
            ),
          }),
        ),
        checks: Schema.Array(Schema.String),
        checkLinks: Schema.optional(Schema.Array(Schema.NullOr(Schema.String))),
      }),
    ),
  }),
  Schema.Struct({
    status: Schema.Literal("diff"),
    files: Schema.Array(
      Schema.Struct({
        file: Schema.String,
        patch: Schema.String,
        additions: Schema.Number,
        deletions: Schema.Number,
        status: Schema.Literals(["added", "deleted", "modified"]),
      }),
    ),
  }),
])

/** Request validated at the desktop IPC boundary. */
export type RepositoryInput = typeof repositoryInput.Type
/** Only normalized, displayable fields cross into the window. */

export type RepositoryOutput = typeof repositoryOutput.Type
