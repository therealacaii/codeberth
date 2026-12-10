import { execFile } from "node:child_process"
import { mkdtemp, readdir, rm } from "node:fs/promises"
import path from "node:path"
import { promisify } from "node:util"
import { Schema } from "effect"

const exec = promisify(execFile)

const decodeRuntimes = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      runtimes: Schema.Array(
        Schema.Struct({
          identifier: Schema.String,
          name: Schema.String,
          version: Schema.String,
          isAvailable: Schema.Boolean,
          supportedDeviceTypes: Schema.optional(
            Schema.Array(Schema.Struct({ identifier: Schema.String, name: Schema.String, productFamily: Schema.String })),
          ),
        }),
      ),
    }),
  ),
)

const decodeDevices = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({ devices: Schema.Record(Schema.String, Schema.Array(Schema.Struct({ isAvailable: Schema.Boolean }))) }),
  ),
)

export async function downloadRuntime(input: {
  developer: string
  deviceSet: string
  scratch: string
  version?: string
  signal: AbortSignal
  installing: () => void
}) {
  const options = { signal: input.signal, maxBuffer: 8 * 1024 * 1024 }
  const xcodebuild = path.join(input.developer, "usr/bin/xcodebuild")
  const simctl = path.join(input.developer, "usr/bin/simctl")
  const sim = (args: string[]) => exec(simctl, ["--set", input.deviceSet, ...args], options)

  const runtimes = async () => {
    const result = await sim(["list", "runtimes", "--json"])

    return decodeRuntimes(result.stdout).runtimes.filter(
      (runtime) => runtime.identifier.startsWith("com.apple.CoreSimulator.SimRuntime.iOS-") && runtime.isAvailable,
    )
  }

  const before = await runtimes()
  const requested = input.version
  const matchesVersion = (version: string) => !requested || version === requested || version.startsWith(`${requested}.`)

  const install = async () => {
    const folder = await mkdtemp(path.join(input.scratch, "runtime-"))

    try {
      await exec(
        xcodebuild,
        ["-downloadPlatform", "iOS", "-exportPath", folder, ...(requested ? ["-buildVersion", requested] : [])],
        options,
      )
      const [image, extra] = (await readdir(folder)).filter((file) => file.endsWith(".dmg"))

      if (!image || extra) throw new Error("Expected one Xcode simulator runtime image")

      input.signal.throwIfAborted()
      input.installing()
      await exec(xcodebuild, ["-importPlatform", path.join(folder, image)], options)
    } finally {
      await rm(folder, { recursive: true, force: true })
    }

    const installed = (await runtimes())
      .filter((runtime) => matchesVersion(runtime.version))
      .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))

    return installed.find((runtime) => !before.some((old) => old.identifier === runtime.identifier)) ?? installed[0]
  }

  const existing = requested ? before.find((runtime) => matchesVersion(runtime.version)) : undefined
  const runtime = existing ?? (await install())

  if (!runtime) throw new Error("The installed iOS simulator runtime is unavailable")

  input.signal.throwIfAborted()
  input.installing()
  const devices = await sim(["list", "devices", "--json"])

  if (!decodeDevices(devices.stdout).devices[runtime.identifier]?.some((device) => device.isAvailable)) {
    const model = runtime.supportedDeviceTypes?.find((device) => device.productFamily === "iPhone")

    if (!model) throw new Error("No compatible iPhone model for the installed iOS version")

    await sim(["create", model.name, model.identifier, runtime.identifier])
  }

  return runtime.name
}
