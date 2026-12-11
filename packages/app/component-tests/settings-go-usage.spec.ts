import { expect, test } from "../../lab/playwright/test"

test("shows the Go allowance on the connected OpenCode Go row and opens every window", async ({ mount, page }) => {
  const component = await mount("app-dialog-settings--providers-go-usage")
  const meter = component.locator('[data-slot="go-meter-trigger"]')

  await expect(meter).toHaveText("62% used")
  await expect(meter).toHaveAttribute("data-state", "used")
  await expect(component.locator('.settings-provider-row:has([data-slot="go-meter-trigger"])')).toContainText(
    "OpenCode Go",
  )

  await meter.click()
  const menu = page.locator('[data-slot="go-meter-popover"]')
  await expect(menu).toContainText("5-hour")
  await expect(menu).toContainText("35% used")
  await expect(menu).toContainText("View all usage")
})

test("localizes Go limits and their reset time", async ({ mount, page }) => {
  const component = await mount("app-dialog-settings--providers-go-limited", { globals: { locale: "de" } })
  const meter = component.locator('[data-slot="go-meter-trigger"]')

  await expect(meter).toHaveAttribute("data-state", "limited")
  await expect(meter).toHaveAccessibleName(/^OpenCode Go-Nutzung: Wird um .+ zurückgesetzt$/)
  await meter.click()

  const menu = page.locator('[data-slot="go-meter-popover"]')

  await expect(menu.getByText("5 Stunden", { exact: true })).toBeVisible()
  await expect(menu.getByText("Wöchentlich", { exact: true })).toBeVisible()
  await expect(menu.getByText("Monatlich", { exact: true })).toBeVisible()
  await expect(menu.getByRole("menuitem", { name: "Gesamte Nutzung anzeigen", exact: true })).toBeVisible()
})

test("leaves the OpenCode Go row unchanged when the workspace reports no Go allowance", async ({ mount }) => {
  const component = await mount("app-dialog-settings--providers-go-no-allowance")

  await expect(component.locator(".settings-provider-row", { hasText: "OpenCode Go" }).first()).toBeVisible()
  await expect(component.locator('[data-slot="go-meter-trigger"]')).toHaveCount(0)
})
