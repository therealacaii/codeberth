import { expect, test } from "bun:test"
import type { SessionMessageAssistant } from "@opencode/client/promise"
import { resultChecks } from "./result-checks"

const answer: SessionMessageAssistant = {
  id: "msg_done",
  type: "assistant",
  agent: "build",
  model: { providerID: "test", id: "test" },
  time: { created: 1, completed: 2 },
  content: [{ type: "text", text: "Done" }],
}

test("nested edits invalidate earlier checks and a later successful retry supersedes the failure", () => {
  const shell = (command: string, exit: number) => ({
    tool: "shell",
    status: "completed",
    input: { command },
    metadata: { exit },
  })

  const result = resultChecks([
    {
      ...answer,
      id: "msg_tools",
      content: [
        {
          type: "tool",
          id: "call_1",
          name: "execute",
          time: { created: 1, completed: 2 },
          state: {
            status: "completed",
            input: {},
            content: [{ type: "text", text: "Done" }],
            metadata: {
              toolCalls: [
                shell("bun typecheck", 0),
                { tool: "write", input: { path: "index.ts" }, status: "completed" },
                shell("bun test", 1),
                shell("bun test", 0),
                shell("bun lint | head", 0),
              ],
            },
          },
        },
      ],
    },
    answer,
  ])

  expect(result?.outdated).toEqual(["types"])
  expect(result?.recorded.map((check) => [check.kind, check.status])).toEqual([
    ["test", "passed"],
    ["lint", "unknown"],
  ])
})
