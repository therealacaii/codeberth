import { expect, test } from "../../lab/playwright/test"

// A view moved to the side panel keeps running there while the timeline shows a placeholder, and comes back from it.
test("an MCP App view moves to the side panel and back", async ({ mount, page }) => {
  const root = await mount("app-mcp-app-side-panel--move-to-side-panel", { globals: { locale: "de" } })
  const timeline = root.locator('[data-slot="lab-timeline"]')
  const side = root.locator("aside")

  const move = timeline.getByRole("button", { name: "In die Sidebar verschieben", exact: true })

  await move.first().click()

  const moved = timeline.locator('[data-slot="mcp-app-moved"]')
  await expect(moved).toContainText("Die weather-App befindet sich in der Sidebar")
  await expect(side.frameLocator('[data-slot="mcp-app-frame"]').locator("#city")).toHaveText("Oslo")
  await expect(timeline.locator('[data-slot="mcp-app-frame"]')).toHaveCount(1)

  await move.click()
  await expect(side.frameLocator('[data-slot="mcp-app-frame"]').locator("#city")).toHaveText("Bergen")
  await moved.first().getByRole("button", { name: "Anzeigen", exact: true }).click()
  await expect(side.frameLocator('[data-slot="mcp-app-frame"]').locator("#city")).toHaveText("Oslo")

  await moved.first().getByRole("button", { name: "Zurückholen", exact: true }).click()
  await moved.getByRole("button", { name: "Zurückholen", exact: true }).click()

  await expect(moved).toHaveCount(0)
  await expect(side).toHaveCount(0)
  await expect(timeline.locator('[data-slot="mcp-app-frame"]')).toHaveCount(2)
  await expect(page.frameLocator('[data-slot="mcp-app-frame"] >> nth=0').locator("#city")).toHaveText("Oslo")
})
