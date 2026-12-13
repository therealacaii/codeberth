import { expect, test } from "bun:test"
import { transition } from "./strategies-machine"

test("a lost settings write is read back, never repeated or applied to another scope", () => {
  const load = transition({ type: "idle" }, { type: "load", scope: "session" })

  const ready = transition(load, {
    type: "result",
    attempt: 1,
    rows: [{ strategy: "autoReset", enabled: true, inherited: true }],
  })

  const saving = transition(ready, { type: "change", change: { strategy: "autoReset", enabled: false } })
  expect(transition(saving, { type: "load", scope: "global" })).toBe(saving)
  expect(transition(saving, { type: "result", attempt: 1, rows: [] })).toBe(saving)
  const failed = transition(saving, { type: "result", attempt: 2, rows: null })
  const reload = transition(failed, { type: "load", scope: "session" })
  expect(reload).toEqual({ type: "loading", scope: "session", attempt: 3 })
  const closed = transition(reload, { type: "disposed" })
  expect(transition(closed, { type: "result", attempt: 3, rows: [] })).toBe(closed)
})
