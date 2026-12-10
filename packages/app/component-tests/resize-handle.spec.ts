import { expect, test } from "../../lab/playwright/test"

test("overlapping resize handles share the body lock until the last release", async ({ mount, page }) => {
  const root = await mount("components-resize-handle--concurrent")
  const horizontal = root.locator('[data-component="resize-handle"][data-direction="horizontal"]')
  const vertical = root.locator('[data-component="resize-handle"][data-direction="vertical"]')
  const original = { userSelect: "text", overflow: "auto", cursor: "crosshair" }
  await page.evaluate((styles) => {
    Object.assign(document.body.style, styles)
  }, original)

  const styles = () =>
    page.evaluate(() => {
      const { userSelect, overflow, cursor } = document.body.style

      return { userSelect, overflow, cursor }
    })

  const pressBoth = async () => {
    await horizontal.dispatchEvent("pointerdown", { pointerId: 1, pointerType: "touch" })
    await vertical.dispatchEvent("pointerdown", { pointerId: 2, pointerType: "touch" })
  }

  await pressBoth()
  await horizontal.dispatchEvent("pointerup", { pointerId: 1 })
  expect(await styles()).toEqual({ userSelect: "none", overflow: "hidden", cursor: "row-resize" })
  await vertical.dispatchEvent("pointerup", { pointerId: 2 })
  expect(await styles()).toEqual(original)

  await pressBoth()
  await root.getByRole("button", { name: "Unmount vertical handle" }).press("Enter")
  expect(await styles()).toEqual({ userSelect: "none", overflow: "hidden", cursor: "col-resize" })
  await horizontal.dispatchEvent("pointercancel", { pointerId: 1 })
  expect(await styles()).toEqual(original)
})
