/** Direct release assets return an attachment rather than a document for a browser tab. */
export function isGitHubReleaseDownload(href: string) {
  const url = URL.parse(href)

  if (!url || url.username || url.password) return false

  if (url.origin !== "https://github.com" && url.origin !== "https://www.github.com") return false

  return /^\/[^/]+\/[^/]+\/releases\/download\/[^/]+\/[^/]+$/.test(url.pathname)
}
