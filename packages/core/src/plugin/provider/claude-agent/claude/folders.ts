import os from "node:os"
import path from "node:path"

export function configDirs(value: unknown) {
  const dirs: string[] = []
  for (const item of Array.isArray(value) ? value : [value]) {
    if (typeof item !== "string") continue
    // Claude Code does not expand ~. Keep transcript lookups and CLI selection on the same path.
    const dir = item.startsWith("~/") ? path.join(os.homedir(), item.slice(2)) : item
    dirs.push(path.resolve(dir))
  }
  return dirs
}
