import type { Page } from "@playwright/test"

export function isMac(page: Page) {
  return page.evaluate(() => /Mac|iPhone|iPad|iPod/.test(navigator.platform))
}
