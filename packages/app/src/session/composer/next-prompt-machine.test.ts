import { expect, test } from "bun:test"
import { INITIAL_NEXT_PROMPT, transitionNextPrompt } from "./next-prompt-machine"

test("a reply from the previous session cannot become the current suggestion", () => {
  const first = Symbol()
  const second = Symbol()

  const loading = transitionNextPrompt(INITIAL_NEXT_PROMPT, {
    type: "sync",
    key: "session-a",
    eligible: true,
    attempt: first,
  })

  const current = transitionNextPrompt(loading, { type: "sync", key: "session-b", eligible: true, attempt: second })

  expect(transitionNextPrompt(current, { type: "settled", attempt: first, text: "Old suggestion" })).toBe(current)
  expect(transitionNextPrompt(current, { type: "settled", attempt: second, text: "New suggestion" })).toEqual({
    type: "offered",
    key: "session-b",
    text: "New suggestion",
  })
})

test("a failed request or edited draft consumes the attempt for that answer", () => {
  const key = "session-a"
  const attempt = Symbol()
  const loading = transitionNextPrompt(INITIAL_NEXT_PROMPT, { type: "sync", key, eligible: true, attempt })
  const failed = transitionNextPrompt(loading, { type: "settled", attempt, text: undefined })
  const edited = transitionNextPrompt(loading, { type: "sync", key, eligible: false, attempt })

  expect(failed).toEqual({ type: "dismissed", key })
  expect(edited).toEqual(failed)
  expect(transitionNextPrompt(edited, { type: "settled", attempt, text: "Late suggestion" })).toBe(edited)
  expect(transitionNextPrompt(failed, { type: "sync", key, eligible: true, attempt: Symbol() })).toBe(failed)
  expect(transitionNextPrompt(loading, { type: "disposed" })).toBe(INITIAL_NEXT_PROMPT)
})
