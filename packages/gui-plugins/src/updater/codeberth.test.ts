import { expect, test } from "bun:test"
import { checkCodeberth } from "./codeberth"

test.each([
  { name: "no release", status: 404, version: "2.0.0", assets: [], available: false },
  { name: "current release", status: 200, version: "1.0.0", assets: ["Codeberth-1.0.0-arm64.dmg"], available: false },
  { name: "wrong architecture", status: 200, version: "2.0.0", assets: ["Codeberth-2.0.0-x64.dmg"], available: false },
  { name: "Apple Silicon image", status: 200, version: "2.0.0", assets: ["Codeberth-2.0.0-arm64.dmg"], available: true },
])("Codeberth release: $name", async (row) => {
  const result = await checkCodeberth(
    "1.0.0",
    new AbortController().signal,
    Object.assign(
      async () =>
        row.status === 404
          ? new Response(null, { status: 404 })
          : Response.json({
              tag_name: `v${row.version}`,
              assets: row.assets.map((name) => ({ name, state: "uploaded" })),
            }),
      { preconnect: fetch.preconnect },
    ),
  )

  expect(result).toEqual(
    row.available
      ? {
          mode: "external",
          version: "2.0.0",
          url: "https://github.com/therealacaii/codeberth/releases/download/v2.0.0/Codeberth-2.0.0-arm64.dmg",
        }
      : undefined,
  )
})

test("Codeberth propagates network errors instead of offering a release", async () => {
  await expect(
    checkCodeberth(
      "1.0.0",
      new AbortController().signal,
      Object.assign(async () => {
        throw new TypeError("offline")
      }, { preconnect: fetch.preconnect }),
    ),
  ).rejects.toThrow("offline")
})
