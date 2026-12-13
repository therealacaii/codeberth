import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { desktopQuota } from "./quota"

const bundle = { code: "const external = true", revision: "server", options: { enabled: true } }

test("a running service supplies quota options, the current app supplies the compatible GUI", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "quota-app-"))

  try {
    const file = path.join(root, "dist/gui-experimental.cjs")
    const code = "const localized = true"

    await Bun.write(file, code)
    const current = await desktopQuota(root, bundle)

    expect(current.code).toBe(code)
    expect(current.options).toEqual(bundle.options)
    expect(current.revision).not.toBe(bundle.revision)
    expect(await desktopQuota(root, current)).toBe(current)
    expect((await desktopQuota(root, { ...bundle, revision: "changed" })).revision).not.toBe(current.revision)

    await Bun.write(file, "const updated = true")
    expect((await desktopQuota(root, bundle)).revision).not.toBe(current.revision)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("a missing desktop entry never falls through to external executable code", async () => {
  await expect(desktopQuota("/missing", bundle)).rejects.toThrow()
})
