import { onCleanup, onMount } from "solid-js"
import { render } from "solid-js/web"
import { createSessionHeaderFit } from "../src/session/header/fit"
import "../src/session/session-identity-header.css"

export function mountHeaderFit() {
  const host = document.createElement("div")
  host.style.cssText = "position:fixed;top:20px;left:20px;width:400px;z-index:1000"
  host.dataset.testid = "fit-fixture"
  document.body.append(host)

  render(() => {
    const fit = createSessionHeaderFit()
    let action!: HTMLButtonElement
    onMount(() => {
      let updates = 0

      const update = () => {
        host.dataset.updates = String(++updates)
        // Stop the pre-fix cycle before it starves the browser.

        if (updates > 10) return observer.disconnect()
        const compact = action.hasAttribute("data-compact")
        action.style.width = compact ? "28px" : "120px"
        action.textContent = compact ? "C" : "Context"
      }

      const observer = new MutationObserver(update)
      observer.observe(action, { attributes: true, attributeFilter: ["data-compact"] })
      update()
      onCleanup(() => observer.disconnect())
    })

    return (
      <div class="session-header-layout" ref={fit.ref} data-location-collapse={fit.collapse}>
        <div class="session-header-location">
          <div data-slot="session-location-trigger" style={{ display: "flex", gap: "0px", width: "40px" }}>
            <span class="session-location-label" data-slot="session-location-project" />
          </div>
        </div>
        <div class="session-header-title">
          <span class="session-header-title-measure">
            <span style={{ width: "120px" }}>Title</span>
          </span>
          <h1>Title</h1>
        </div>
        <div class="session-header-actions">
          <button type="button" aria-label="Quota">
            <svg width="28" height="28" viewBox="0 0 28 28">
              <circle cx="14" cy="14" r="12" fill="none" stroke="currentColor" />
            </svg>
          </button>
          <button ref={action} data-compact={fit.compact ? "" : undefined} />
        </div>
      </div>
    )
  }, host)
}
