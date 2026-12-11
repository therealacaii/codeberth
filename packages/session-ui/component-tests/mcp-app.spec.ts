import { expect, sourceURL, test } from "../../lab/playwright/test"

const mcpApp = sourceURL(new URL("../src/tools/mcp-app.ts", import.meta.url))

test("a Code Mode script shows the view of the MCP tool it called", async ({ mount }) => {
  const root = await mount("mcp-app--code-mode")
  const view = root.frameLocator('[data-slot="mcp-app-frame"]')

  await expect(view.locator("#city")).toHaveText("Oslo")
  await expect(view.locator("#temp")).toHaveText("2°")
})

test("the MCP App card localizes loading and a missing response, then retries", async ({ mount }) => {
  const root = await mount("mcp-app--retry-after-missing-html", { globals: { locale: "de" } })
  const loading = root.locator('[data-slot="mcp-app-status"] [data-component="text-shimmer"]')

  await expect(loading).toHaveAttribute("aria-label", "App wird geladen")
  await root.getByRole("button", { name: "Finish without HTML", exact: true }).click()

  const status = root.locator('[data-slot="mcp-app-status"]')

  await expect(status).toContainText("Die weather-App konnte nicht angezeigt werden")
  await expect(status).toContainText("Der Server hat kein HTML für diese App gesendet.")
  await status.getByRole("button", { name: "Erneut versuchen", exact: true }).click()
  await expect(root.locator('[data-slot="mcp-app-frame"]')).toHaveAttribute("title", "weather-App")
  await expect(root.frameLocator('[data-slot="mcp-app-frame"]').locator("#city")).toHaveText("Oslo")
})

// The document a view runs as the browser parses it: whatever the server's HTML starts with, the policy applies before
// any of its scripts, so a fetch to an origin the server didn't declare is refused.
test("an MCP App view's CSP applies before any of the server's markup", async ({ mount, page }) => {
  await page.route("https://example.com/**", (route) =>
    route.fulfill({ status: 200, body: "ok", headers: { "access-control-allow-origin": "*" } }),
  )
  await mount("mcp-app--weather")

  const probe = `<script>
document.addEventListener("securitypolicyviolation", (event) => parent.postMessage({ blocked: event.violatedDirective }, "*"))
fetch("https://example.com/probe").then(() => parent.postMessage({ blocked: false }, "*"), () => {})
</script>`

  const documents = {
    "a quoted > in its doctype": `<!DOCTYPE html PUBLIC "a>b" "c">${probe}<html><head></head></html>`,
    "a script before its head": `<!doctype html>${probe}<html><head></head></html>`,
    "a head in a comment": `<!-- <head> -->${probe}`,
    "no doctype": probe,
  }

  const results = await page.evaluate(
    async ({ mcpApp, documents }) => {
      const { policy, withPolicy } = await import(mcpApp)
      const csp = policy({ connectDomains: [], resourceDomains: [], frameDomains: [], baseUriDomains: [] })

      return Object.fromEntries(
        await Promise.all(
          Object.entries(documents).map(
            ([name, html]) =>
              new Promise<[string, unknown]>((resolve) => {
                const frame = document.createElement("iframe")
                frame.sandbox.add("allow-scripts")

                const listen = (event: MessageEvent) => {
                  if (event.source !== frame.contentWindow) return
                  window.removeEventListener("message", listen)
                  frame.remove()
                  resolve([name, event.data.blocked])
                }

                window.addEventListener("message", listen)
                frame.srcdoc = withPolicy(html, csp)
                document.body.append(frame)
              }),
          ),
        ),
      )
    },
    { mcpApp, documents },
  )

  expect(results).toEqual({
    "a quoted > in its doctype": "connect-src",
    "a script before its head": "connect-src",
    "a head in a comment": "connect-src",
    "no doctype": "connect-src",
  })
})
