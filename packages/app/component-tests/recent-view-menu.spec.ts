import { expect, test } from "../../lab/playwright/test"

test("localizes recent-session grouping and sorting controls", async ({ mount, page }) => {
  const component = await mount("recent-view-menu--default", { globals: { locale: "ar", direction: "rtl" } })
  await component.locator('[data-slot="recent-view-trigger"]').click()

  const menu = page.getByRole("menu")
  await expect(menu.getByText("التجميع حسب", { exact: true })).toBeVisible()
  await expect(menu.getByText("الترتيب حسب", { exact: true })).toBeVisible()
  await menu.getByRole("menuitem", { name: /التجميع حسب/ }).press("ArrowLeft")
  await page.getByRole("menuitemradio", { name: "التاريخ", exact: true }).click()

  await page.keyboard.press("Escape")
  await expect(page.getByRole("menu")).toHaveCount(0)
  await component.locator('[data-slot="recent-view-trigger"]').click()
  await expect(page.getByRole("menuitem", { name: /التجميع حسب.*التاريخ/ })).toBeVisible()
})
