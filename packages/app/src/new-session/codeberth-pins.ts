// Each glyph cell is two pins across and down, matching the six-unit wordmark grid.
export const CODEBERTH_PIN_GRID = [
  ["....", "....", "...3", "....", "3...", "....", "....", ".3..", "3..."],
  ["3333", "3333", "3333", "3333", "3333", "3333", "3333", "3333", "3333"],
  ["3...", "3..3", "3..3", "3..3", "3..3", "3..3", "3..3", ".3..", "3..3"],
  ["3111", "3113", "3113", "3333", "3113", "3333", "3...", ".3..", "3..3"],
  ["3111", "3113", "3113", "3111", "3113", "3111", "3...", ".3..", "3..3"],
  ["3333", "3333", "3333", "3333", "3333", "3333", "3...", ".333", "3..3"],
  ["....", "....", "....", "....", "....", "....", "....", "....", "...."],
].flatMap((glyphs) => {
  const row = glyphs.map((glyph) => Array.from(glyph, (pin) => pin.repeat(2)).join("")).join("..")

  return [row, row]
})

let sparkle = ""

let tint = ""

CODEBERTH_PIN_GRID.forEach((row, y) => {
  Array.from(row).forEach((pin, x) => {
    if (pin !== "3" || (x + y * 2) % 5 === 0) return

    const tile = `M${x + 0.15} ${y + 0.15}h0.7v0.7h-0.7z`

    if ((x * 3 + y) % 7 < 2) sparkle += tile
    else tint += tile
  })
})

// Keep the squares stationary while a single light band slides behind them.
export const CODEBERTH_WAVE_COLUMNS = CODEBERTH_PIN_GRID[0].length

export const CODEBERTH_WAVE_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CODEBERTH_WAVE_COLUMNS} ${CODEBERTH_PIN_GRID.length}" preserveAspectRatio="none"><path fill-opacity=".7" d="${tint}"/><path d="${sparkle}"/></svg>`,
)}")`
