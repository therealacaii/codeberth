import { expect, test } from "bun:test"
import { diffExcerpt } from "./diff-excerpt"

const patch = "--- a/x\n+++ b/x\n@@ -8,2 +8,3 @@\n context\n-old\n+new\n+extra\n@@ -70 +71 @@\n-later\n+other\n"

test("a backwards selection includes only the selected side and source range", () => {
  const excerpt = diffExcerpt("x", patch, { start: 10, end: 9, side: "additions" }, "abc")
  expect(excerpt?.text).toBe("x:9-10 · RIGHT · abc\n+new\n+extra")
  expect(diffExcerpt("x", patch, { start: 70, end: 70, side: "deletions" }, "abc")?.text).toBe(
    "x:70 · LEFT · abc\n-later",
  )
})

test("avoid posting on an ambiguous side or across an omitted hunk", () => {
  expect(diffExcerpt("x", patch, { start: 9, end: 9, side: "deletions", endSide: "additions" }, "abc")).toBeUndefined()
  expect(diffExcerpt("x", patch, { start: 9, end: 71 }, "abc")).toBeUndefined()
})
