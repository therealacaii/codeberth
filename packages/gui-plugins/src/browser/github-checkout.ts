import { execFile } from "node:child_process"
import { promisify } from "node:util"

const exec = promisify(execFile)

export async function checkout(directory: string) {
  const git = (...args: string[]) =>
    exec("git", args, { cwd: directory, timeout: 5000, maxBuffer: 128_000 })
      .then((result) => result.stdout.trim())
      .catch(() => "")

  const [branch, sha, remotes] = await Promise.all([
    git("branch", "--show-current"),
    git("rev-parse", "--verify", "HEAD"),
    git("remote", "-v"),
  ])

  // Keep credentials, host aliases and non-GitHub remotes in the main process.
  const sources = remotes.split("\n").flatMap((line) => {
    const match =
      /^(\S+)\s+(?:https:\/\/(?:[^/\s]+@)?github\.com\/|(?:ssh:\/\/)?git@github\.com[:/])([\w.-]+\/[\w.-]+?)(?:\.git)?\s+\((fetch|push)\)$/i.exec(
        line,
      )

    return match ? [{ remote: match[1], name: match[2], type: match[3] }] : []
  })

  const repositories = [...new Set(sources.filter((source) => source.type === "fetch").map((source) => source.name))]

  const pushes = [
    ...new Set(
      sources.filter((source) => source.remote === "origin" && source.type === "push").map((source) => source.name),
    ),
  ]

  const origin = pushes.length === 1 ? pushes[0] : undefined
  const upstream = "anomalyco/opencode"
  const fork = "therealacaii/codeberth"

  // Codeberth development worktrees can share OpenCode's origin. Only recognize
  // the fork when the checked-out revision actually ships the Codeberth updater.
  const codeberth =
    origin?.toLowerCase() === upstream &&
    (await git("show", "HEAD:packages/gui-plugins/src/updater/codeberth.ts")).includes(`"${fork}"`)

  const preferred = codeberth ? fork : origin

  return { branch, sha, repositories: [...new Set([...repositories, ...pushes])], ...(preferred && { preferred }) }
}
