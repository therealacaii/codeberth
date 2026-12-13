import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import path from "node:path"
import type { PluginGuiBundle } from "@opencode/client"

// The service owns the RPC implementation and its options. Only the installed
// app owns the UI, including when a shared service runs a local checkout.
export async function desktopQuota(root: string, bundle: PluginGuiBundle): Promise<PluginGuiBundle> {
  const code = await readFile(path.join(root, "dist/gui-experimental.cjs"), "utf8")

  if (code === bundle.code) return bundle

  // The server revision also tracks plugin options and server-side changes.
  const revision = createHash("sha256").update(bundle.revision).update(code).digest("hex")

  return { ...bundle, revision, code }
}
