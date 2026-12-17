import { expect, test } from "bun:test"
import { transition } from "./work-machine"

test("a late GitHub result cannot finish a retry or reopen a disposed editor", () => {
  const first = Symbol()
  const second = Symbol()
  const running = transition({ status: "ready" }, { type: "start", id: first })
  expect(transition(running, { type: "start", id: second })).toBe(running)
  const failed = transition(running, { type: "fail", id: first })
  expect(failed.status).toBe("failed")
  const retry = transition(failed, { type: "start", id: second })
  expect(transition(retry, { type: "done", id: first })).toBe(retry)
  expect(transition(retry, { type: "fail", id: first })).toBe(retry)
  expect(transition(retry, { type: "done", id: second }).status).toBe("ready")
  const closed = transition(retry, { type: "dispose" })
  expect(transition(closed, { type: "done", id: second })).toBe(closed)
  expect(transition(closed, { type: "start", id: first })).toBe(closed)
})
