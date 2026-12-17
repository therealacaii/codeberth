import { useDialog } from "@opencode/ui/context/dialog"
import { useI18n } from "@opencode/ui/context/i18n"
import { ImagePreview } from "@opencode/ui/image-preview"

// Marks an element that opens a preview: the image itself, or a tile that holds one.
const ITEM = "data-image-preview-item"

type PreviewItem = { src: string; alt?: string; origin: HTMLElement }

/**
 * Opens the preview for `item.origin`, a previewable image or a tile holding one. The arrow keys step through the other
 * images of the same agent reply, in the order the page shows them.
 */
export function showImagePreview(dialog: ReturnType<typeof useDialog>, item: PreviewItem) {
  const origins = replyItems(item.origin)
  dialog.show(() => <ImagePreview {...item} origins={origins} />)
}

// The previewable images of the agent reply holding `origin`: every assistant row of its turn. A user's own message
// stands alone.
function replyItems(origin: HTMLElement) {
  const row = origin.closest<HTMLElement>("[data-timeline-row][data-message-id]")
  const turn = row?.dataset.messageId

  if (!row || !turn || row.dataset.timelineRow === "UserMessage") return
  const rows = `[data-timeline-row][data-message-id="${CSS.escape(turn)}"]:not([data-timeline-row="UserMessage"])`

  return [...origin.ownerDocument.querySelectorAll<HTMLElement>(`${rows} [${ITEM}]`)]
}

export function createImagePreview() {
  const dialog = useDialog()
  const i18n = useI18n()

  const open = (event: MouseEvent | KeyboardEvent) => {
    const image = event.currentTarget

    if (!(image instanceof HTMLImageElement)) return
    const src = image.currentSrc || image.getAttribute("src")

    if (!src) return
    const alt = image.alt || i18n.t("ui.imagePreview.alt")
    event.preventDefault()
    event.stopPropagation()
    showImagePreview(dialog, { src, alt, origin: image })
  }

  return (root: HTMLElement) => {
    root.querySelectorAll<HTMLImageElement>("img:not([data-markdown-favicon])").forEach((image) => {
      image.setAttribute("role", "button")
      image.setAttribute("aria-haspopup", "dialog")
      image.setAttribute("aria-label", image.alt || i18n.t("ui.imagePreview.alt"))
      image.setAttribute(ITEM, "")
      image.tabIndex = 0
      image.onclick = open
      image.onkeydown = (event) => {
        if (event.key !== "Enter" && event.key !== " ") return
        open(event)
      }
    })
  }
}
