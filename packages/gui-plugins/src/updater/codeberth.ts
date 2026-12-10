import { Schema, SemVer } from "effect"

const repository = "therealacaii/codeberth"

const release = Schema.Struct({
  tag_name: Schema.String,
  assets: Schema.Array(Schema.Struct({ name: Schema.String, state: Schema.String })),
})

export async function checkCodeberth(version: string, signal: AbortSignal, request = fetch) {
  const response = await request(`https://api.github.com/repos/${repository}/releases/latest`, { signal })

  // GitHub returns 404 until the first release is published.
  if (response.status === 404) return

  if (!response.ok) throw new Error(`GitHub: HTTP ${response.status}`)

  const latest = Schema.decodeUnknownSync(release)(await response.json())
  const next = latest.tag_name.replace(/^v/, "")

  if (!SemVer.isGreaterThan(SemVer.parseUnsafe(next), SemVer.parseUnsafe(version))) return

  const filenameVersion = latest.tag_name.startsWith("v") ? next : next.replace("-codeberth.", "-")
  const name = `Codeberth-${filenameVersion}-arm64.dmg`

  if (!latest.assets.some((asset) => asset.state === "uploaded" && asset.name === name)) return

  return {
    mode: "external" as const,
    version: next,
    url: `https://github.com/${repository}/releases/download/${encodeURIComponent(latest.tag_name)}/${encodeURIComponent(name)}`,
  }
}
