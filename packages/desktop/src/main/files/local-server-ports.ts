import { execFile } from "node:child_process"
import { promisify } from "node:util"

const run = promisify(execFile)

// A launcher (npm, bun, etc.) often owns a child that actually listens. Never infer ownership from a URL in stdout.
export async function localServerPorts(pid: number) {
  if (process.platform !== "darwin" || pid <= 1) return []
  const tree = await run("/bin/ps", ["-axww", "-o", "pid=,ppid=,comm="], { timeout: 2000 })
  const children = new Map<number, number[]>()
  const internal = new Set<number>()
  tree.stdout
    .trim()
    .split("\n")
    .forEach((line) => {
      const match = /^\s*(\d+)\s+(\d+)\s+(.+)$/.exec(line)

      if (!match) return
      const child = Number(match[1])
      const parent = Number(match[2])

      // Benchmarks launch private fixture servers alongside browser debugging ports.
      if (/(?:^|\/)(?:strobe|Google Chrome(?: for Testing)?|Chromium|chrome-headless-shell|Electron)$/.test(match[3])) {
        internal.add(child)

        return
      }

      children.set(parent, [...(children.get(parent) ?? []), child])
    })

  if (internal.has(pid)) return []
  const pids = new Set([pid])
  pids.forEach((parent) => children.get(parent)?.forEach((child) => pids.add(child)))

  // lsof exits 1 with valid rows if another PID (e.g. ps itself) has already exited.
  const args = ["-nP", "-a", "-p", [...pids].join(","), "-iTCP", "-sTCP:LISTEN", "-Fn"]

  const output = await new Promise<string>((resolve, reject) => {
    execFile("/usr/sbin/lsof", args, { timeout: 2000 }, (error, stdout) => {
      if (error && error.code !== 1) return reject(error)
      resolve(stdout)
    })
  })

  return output.split("\n").flatMap((line) => {
    const match = /^n(\*|127\.0\.0\.1|\[::1\]):(\d+)$/.exec(line)

    return match ? [{ host: match[1] === "*" ? "127.0.0.1" : match[1], port: Number(match[2]) }] : []
  })
}
