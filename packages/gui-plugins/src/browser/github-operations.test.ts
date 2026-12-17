import { expect, test } from "bun:test"
import { operations } from "./github-operations"

const sha = "a".repeat(40)

test("a retargeted or updated PR cannot be merged with an earlier confirmation", async () => {
  for (const [ref, commit] of [
    ["dev", sha],
    ["main", "b".repeat(40)],
  ]) {
    const calls: string[][] = []

    const response = await operations(
      "repos/atlas/books",
      { action: "merge", number: 7, base: "main", sha },
      async (args) => {
        calls.push(args)

        return JSON.stringify({ node_id: "P", head: { sha: commit }, base: { ref } })
      },
    )

    expect(response.status).toBe("stale")
    expect(calls).toEqual([["repos/atlas/books/pulls/7"]])
  }
})

test("another run attempt invalidates a rerun even on the same SHA", async () => {
  const calls: string[][] = []

  const response = await operations(
    "repos/atlas/books",
    { action: "rerun", id: 6000000001, attempt: 1, sha },
    async (args) => {
      calls.push(args)

      return args[1] === "--jq" ? "true" : JSON.stringify({ head_sha: sha, run_attempt: 2, conclusion: "failure" })
    },
  )

  expect(response.status).toBe("stale")
  expect(calls).toHaveLength(2)
})
