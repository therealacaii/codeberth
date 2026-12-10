import { expect, sourceURL, test } from "../../lab/playwright/test"

const fixture = sourceURL(new URL("./session-header-fit.fixture.tsx", import.meta.url))

test("compact actions that update after render settle and expand when the pane grows", async ({ mount, page }) => {
  await mount("app-session-header-actions--review-toggle")
  await page.evaluate(async (url) => (await import(url)).mountHeaderFit(), fixture)
  const host = page.getByTestId("fit-fixture")
  const action = host.getByRole("button", { name: /^(C|Context)$/ })
  const ring = host.getByRole("button", { name: "Quota" }).locator("circle")

  const ringFits = () =>
    ring.evaluate((circle) => {
      const row = circle.closest(".session-header-layout")!.getBoundingClientRect()
      const bounds = circle.getBoundingClientRect()

      return (
        bounds.width === 24 &&
        bounds.height === 24 &&
        bounds.left >= row.left &&
        bounds.right <= row.right &&
        circle
          .closest("button")
          ?.contains(document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2))
      )
    })

  await expect(action).toHaveText("Context")
  expect(await ringFits()).toBe(true)
  await host.evaluate((element) => {
    element.style.width = "250px"
  })
  await expect(action).toHaveText("C")
  await host.evaluate(
    () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
  await expect(host).toHaveAttribute("data-updates", "2")
  expect(await ringFits()).toBe(true)
  await host.evaluate((element) => {
    element.style.width = "120px"
  })
  await expect(action).toHaveText("C")
  expect(await ringFits()).toBe(true)
  await host.evaluate((element) => {
    element.style.width = "400px"
  })
  await expect(action).toHaveText("Context")
  expect(await ringFits()).toBe(true)
})
