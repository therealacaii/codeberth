import { expect, test } from "bun:test"
import { transitionResume, type ResumeState } from "./resume-machine"

test("claims one request at a time and ignores a late result from an earlier attempt", () => {
  const initial: ResumeState = { type: "idle" }
  const first = { sessionID: "ses_one", failureID: "msg_failure" }
  const started = transitionResume(initial, { type: "request", target: first })
  const retry = { ...first }

  expect(started).toEqual({ type: "pending", target: first })
  expect(transitionResume(started, { type: "request", target: retry })).toBe(started)

  const finished = transitionResume(started, { type: "settled", target: first })
  const restarted = transitionResume(finished, { type: "request", target: retry })

  expect(finished).toEqual(initial)
  expect(transitionResume(restarted, { type: "settled", target: first })).toBe(restarted)
  expect(transitionResume(restarted, { type: "settled", target: retry })).toEqual(initial)
})
