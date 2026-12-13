import { expect, test } from "bun:test"
import { transitionReset, type ResetEvent } from "./reset-machine"

test("a double click, a late preview and a timeout cannot send the same reset again", () => {
  const waiting = transitionReset({ type: "idle" }, { type: "review" })

  const review = {
    type: "received",
    attempt: 1,
    data: { status: "ready", confirmation: "one", history: [] },
  } satisfies ResetEvent

  const ready = transitionReset(waiting, review)

  for (const state of [waiting, ready]) {
    const switched = transitionReset(state, { type: "switched" })
    expect(switched).toEqual({ type: "switched" })
    expect(transitionReset(switched, review)).toBe(switched)
    expect(transitionReset(switched, { type: "confirm" })).toBe(switched)
  }

  const sending = transitionReset(ready, { type: "confirm" })
  expect(sending).toMatchObject({ type: "waiting", action: "confirm", confirmation: "one" })
  expect(transitionReset(sending, { type: "confirm" })).toBe(sending)
  expect(transitionReset(sending, review)).toBe(sending)
  const unknown = transitionReset(sending, { type: "failed", attempt: 2 })
  expect(transitionReset(unknown, { type: "confirm" })).toBe(unknown)
  const checking = transitionReset(unknown, { type: "reconcile" })
  expect(checking).toMatchObject({ type: "waiting", action: "reconcile", attempt: 3 })
  const closed = transitionReset(checking, { type: "disposed" })
  expect(transitionReset(closed, { type: "failed", attempt: 3 })).toBe(closed)
})
