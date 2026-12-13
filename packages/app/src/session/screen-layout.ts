import { batch, createMemo, createSignal, type Accessor } from "solid-js"
import { createStore } from "solid-js/store"
import { createResizeObserver } from "@solid-primitives/resize-observer"
import { createSizing } from "./helpers"
import type { SessionModel } from "./model"
import type { RegionEntry } from "@/runtime/plugin/panels"
import { panelKey } from "@/runtime/plugin/panel-keys"
import {
  clampSessionPanelWidth,
  fitsSidePane,
  SIDE_PANE_WIDTH_MIN,
  sessionPanelWidthCss,
  sessionPanelWidthMax,
  sidePanelWidthCss,
} from "./session-panel-width"

/** Side region widths of panels that size themselves, by `${plugin}:${panel id}`. */
export type PanelWidths = { get(panel: string): number | undefined; set(panel: string, width: number): void }

/**
 * wide asks for the wider session minimum. panel is the tab the side pane shows: while its panel has a width of its
 * own (stored in widths, else `Panel.width`), that width sizes the side region and a drag stores it there.
 */
export function createSessionScreenLayout(
  session: SessionModel,
  input: { wide: Accessor<boolean>; panel: Accessor<RegionEntry | undefined>; widths: PanelWidths },
) {
  const size = createSizing()
  const view = session.layout.view
  const tabsOpen = createMemo(() => session.isDesktop() && view().side.opened() && !!session.identity.params.id)

  const sized = createMemo(() => {
    const entry = input.panel()

    if (!entry) return
    const key = panelKey(entry.plugin, entry.provider.id)

    const width =
      input.widths.get(key) ?? (entry.provider.width === "narrow" ? SIDE_PANE_WIDTH_MIN : entry.provider.width)

    if (width === undefined) return

    return { width, resize: (next: number) => input.widths.set(key, next) }
  })

  const [rowSize, setRowSize] = createStore<{ width?: number; height?: number }>({})
  let row: HTMLDivElement | undefined
  createResizeObserver(
    () => row,
    ({ width, height }) => setRowSize({ width, height }),
  )

  const stacked = createMemo(() => rowSize.width !== undefined && !fitsSidePane(rowSize.width))

  const stackedHeight = createMemo(() => {
    if (!stacked() || rowSize.height === undefined) return

    const available = Math.round(rowSize.height) - 8

    if (available < 3) return

    // Keep room for the composer and review toolbar, while still allowing a split in short windows.
    const compactMinimum = Math.floor(available * 0.4)
    const min = Math.min(180, compactMinimum)
    const max = available - Math.min(240, compactMinimum)
    const height = Math.min(max, Math.max(min, Math.round(available * view().side.stackedRatio())))

    return { available, min, max, height }
  })

  const available = createMemo<number | undefined>(() => {
    const width = rowSize.width

    if (width === undefined) return undefined

    return width - 8
  })

  const splitSide = createMemo(() => tabsOpen() && input.wide())
  const [preview, setPreview] = createSignal<number>()

  const resizedWidth = createMemo(() => {
    const drag = preview()

    if (drag !== undefined) return drag
    const current = sized()
    const width = available()

    if (current && width !== undefined)
      return clampSessionPanelWidth({
        width: width - Math.max(SIDE_PANE_WIDTH_MIN, current.width),
        available: width,
        split: splitSide(),
        resized: true,
      })

    return clampSessionPanelWidth({
      width: view().session.width(),
      available: width,
      split: splitSide(),
      resized: view().session.resized(),
    })
  })

  const panelWidth = createMemo(() => {
    if (!tabsOpen() || stacked()) return "100%"
    const drag = preview()

    if (drag !== undefined) return `${drag}px`
    const current = sized()

    if (current) return sidePanelWidthCss(current.width)

    return sessionPanelWidthCss({
      width: view().session.width(),
      split: splitSide(),
      resized: view().session.resized(),
    })
  })

  const panelMax = createMemo(() => {
    const width = available()

    if (width === undefined) return 1000

    return sessionPanelWidthMax({ available: width, split: splitSide(), resized: true })
  })

  // The side panel's open width, kept through a close as the far end of its travel.
  const sideWidth = createMemo<number | undefined>((previous) => {
    const width = available()

    if (tabsOpen() && width !== undefined) return stacked() ? rowSize.width : Math.max(0, width - resizedWidth())

    return previous
  })

  const sideContentWidth = createMemo<string>((previous) => {
    const width = sideWidth()

    return width === undefined ? previous : `${width}px`
  }, "100%")

  return {
    centered: createMemo(() => session.isDesktop()),
    panel: {
      max: panelMax,
      ref: (element: HTMLDivElement) => {
        row = element
      },
      resizable: () => tabsOpen() && !stacked(),
      resizedWidth,
      width: panelWidth,
      /** A drag to this chat panel width: the shown panel keeps the side width it leaves, else the conversation does. */
      resize: setPreview,
      finish() {
        const width = preview()

        if (width === undefined) return
        const current = sized()
        const space = available()

        batch(() => {
          setPreview(undefined)

          if (current && space !== undefined) return current.resize(space - width)
          view().session.resize(width)
        })
      },
    },
    side: {
      stacked,
      stackedHeight,
      resizeStacked(height: number) {
        const bounds = stackedHeight()

        if (bounds) view().side.resizeStacked(Math.min(bounds.max, Math.max(bounds.min, height)) / bounds.available)
      },
      contentWidth: sideContentWidth,
      width: sideWidth,
      open: tabsOpen,
      tabs: { open: tabsOpen },
    },
    size,
  }
}

export type SessionScreenLayout = ReturnType<typeof createSessionScreenLayout>
