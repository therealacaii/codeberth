export function diffExcerpt(
  file: string,
  patch: string,
  range: { start: number; end: number; side?: string; endSide?: string },
  sha: string,
) {
  if (range.endSide && range.side && range.endSide !== range.side) return
  const left = (range.endSide ?? range.side) === "deletions"
  const start = Math.min(range.start, range.end)
  const line = Math.max(range.start, range.end)
  const lines: string[] = []
  let index = 0

  for (const row of patch.split("\n")) {
    const hunk = row.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/)

    if (hunk) {
      index = Number(hunk[left ? 1 : 2])
      continue
    }

    if (!index || !(row.startsWith(" ") || row.startsWith(left ? "-" : "+"))) continue

    if (index >= start && index <= line) lines.push(row)
    index++
  }

  if (lines.length !== line - start + 1) return
  const side = left ? "LEFT" : "RIGHT"

  return {
    file,
    line,
    side,
    text: `${file}:${start}${line !== start ? `-${line}` : ""} · ${side} · ${sha}\n${lines.join("\n")}`,
  } as const
}
