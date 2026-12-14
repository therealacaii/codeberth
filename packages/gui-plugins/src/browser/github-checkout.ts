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
  const repositories = remotes.split("\n").flatMap((line) => {
    const match =
      /^\S+\s+(?:https:\/\/(?:[^/\s]+@)?github\.com\/|(?:ssh:\/\/)?git@github\.com[:/])([\w.-]+\/[\w.-]+?)(?:\.git)?\s+\(fetch\)$/i.exec(
        line,
      )

    return match ? [match[1]] : []
  })

  return { branch, sha, repositories: [...new Set(repositories)] }
}
