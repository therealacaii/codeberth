import { expect, test } from "bun:test"
import { isGitHubReleaseDownload } from "./github-release"

test.each([
  ["https://github.com/owner/repo/releases/download/v2.6.1/Flow-2.6.1.dmg", true],
  ["https://www.github.com/owner/repo/releases/download/test%2Ftag/Release%20Notes.pdf?download=1", true],
  ["https://github.com/owner/repo/releases/tag/v2.6.1", false],
  ["https://github.com/owner/repo/actions/runs/123", false],
  ["https://github.com/owner/repo/releases/download/v2.6.1/", false],
  ["https://github.com.example.com/owner/repo/releases/download/tag/file", false],
  ["https://user@github.com/owner/repo/releases/download/tag/file", false],
])("routes only direct GitHub release downloads outside the pane: %s", (href, download) => {
  expect(isGitHubReleaseDownload(href)).toBe(download)
})
