import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdir, mkdtemp, readFile, rename, rm } from "node:fs/promises"
import path from "node:path"
import { promisify } from "node:util"

const exec = promisify(execFile)

const archiveURL = "https://github.com/meta/idb/releases/download/v1.8.0/idb-companion.macos-arm64.tar.gz"

const digest = "0c6712efea15926e163160bce2295c02a01dd26b2e488089536e2f18028c4c3a"

export async function installTools(destination: string, developer: string, signal: AbortSignal) {
  const parent = path.dirname(destination)
  await mkdir(parent, { recursive: true })
  const stage = await mkdtemp(path.join(parent, "install-"))
  const archive = path.join(stage, "companion.tar.gz")
  const options = { signal, timeout: 600_000, env: { ...process.env, DEVELOPER_DIR: developer } }

  try {
    await exec(
      "/usr/bin/curl",
      ["--fail", "--silent", "--show-error", "--location", "--proto", "=https", "--output", archive, archiveURL],
      options,
    )

    if (
      createHash("sha256")
        .update(await readFile(archive))
        .digest("hex") !== digest
    )
      throw new Error("Unexpected IDB archive checksum")
    await exec("/usr/bin/tar", ["-xzf", archive, "-C", stage], options)
    await rm(archive)
    const venv = path.join(stage, "venv")
    await exec(path.join(developer, "usr/bin/python3"), ["-m", "venv", venv], options)
    const python = path.join(venv, "bin/python")
    await exec(python, ["-m", "pip", "--isolated", "install", "--disable-pip-version-check", "fb-idb==1.1.7"], options)
    await exec(python, ["-c", "from idb.grpc.client import Client"], options)
    await rename(stage, destination)
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}
