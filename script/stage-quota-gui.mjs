#!/usr/bin/env node

import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { spawnSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { localizeQuota } from "./quota-gui-staging/localize.mjs"

// Standalone staging only: never enable a plugin or modify a user's installation.
if (process.argv.length !== 3) throw new Error("Usage: node script/stage-quota-gui.mjs <new-staging-directory>")
const output = path.resolve(process.argv[2])
const source = path.join(path.dirname(fileURLToPath(import.meta.url)), "quota-gui-staging")
await mkdir(output)
await copyFile(path.join(source, "package.json"), path.join(output, "package.json"))
await copyFile(path.join(source, "package-lock.json"), path.join(output, "package-lock.json"))

// Do not inherit npm configuration, cache, or credentials from the build machine.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !/^npm_config_/i.test(key) && !["HOME", "NODE_OPTIONS"].includes(key)),
)
env.HOME = output
env.npm_config_userconfig = path.join(output, ".npmrc-user")
env.npm_config_globalconfig = path.join(output, ".npmrc-global")
env.npm_config_cache = path.join(output, ".npm-cache")
const install = spawnSync("npm", ["ci", "--ignore-scripts", "--legacy-peer-deps", "--no-audit", "--no-fund"], {
  cwd: output,
  env,
  stdio: "inherit",
})
if (install.error) throw install.error
if (install.status !== 0) throw new Error(`npm ci failed: ${install.status}`)

// Preserve each package's actual license/notice files, not just SPDX identifiers.
const lock = JSON.parse(await readFile(path.join(output, "package-lock.json"), "utf8"))
const notices = []
const missing = []
for (const [location, info] of Object.entries(lock.packages)) {
  if (!location) continue
  const files = (await readdir(path.join(output, location))).filter((name) =>
    /^(license|licence|notice|copying)([-.]|$)/i.test(name),
  )
  // This published version includes its full MIT license and copyright notice in README.md.
  if (location === "node_modules/data-uri-to-buffer" && info.version === "4.0.1") {
    const readme = await readFile(path.join(output, location, "README.md"), "utf8")
    if (
      readme.includes("Permission is hereby granted, free of charge") &&
      readme.includes("THE SOFTWARE IS PROVIDED 'AS IS'")
    ) {
      files.push("README.md")
    }
  }
  if (!files.length) {
    missing.push(`${location}@${info.version} (${info.license})`)
    continue
  }
  notices.push(
    `${location}@${info.version} (${info.license})\n${files.map((file) => `  ${location}/${file}`).join("\n")}`,
  )
}
if (missing.length) throw new Error(`Missing license/notice for ${missing.length} packages:\n${missing.join("\n")}`)
// Quota GUI 1.3.3 uses the OpenAI plan only as a fallback display name.
// Keep it on its own account card even when the user has named the connection.
const provider = path.join(output, "node_modules/opencode-quota-gui/dist/providers/openai.js")
const code = await readFile(provider, "utf8")
const label = 'label: nameByRow.get(row) ?? "OpenAI",'
if (code.split(label).length !== 2 || !code.includes("const resultByRow = new Map(")) {
  throw new Error("Unexpected Quota GUI OpenAI account mapping")
}
await writeFile(
  provider,
  code.replace(
    label,
    `${label}
            planLabel: resultByRow.get(row)?.success
                ? resultByRow.get(row).label.match(/^OpenAI \\((.+)\\)$/)?.[1]
                : undefined,`,
  ),
)
// A null Console status has no Go access, just like { access: null }.
// Leave other non-object payloads on the contract-error path.
const go = path.join(output, "node_modules/opencode-quota-gui/dist/lib/opencode-go.js")
const status = await readFile(go, "utf8")
const root = `const root = asRecord(payload);
                if (!root)
                    return contractError("console root must be an object");`
if (status.split(root).length !== 2) throw new Error("Unexpected Quota GUI Go status parser")
await writeFile(go, status.replace(root, root.replace("asRecord(payload)", "asRecord(payload ?? {})")))

// A failed poll must clear the old cards. RPC cannot encode an explicit
// undefined temporal field, and the previous schedule no longer applies.
const sources = path.join(output, "node_modules/opencode-quota-gui/dist/gui/sources.js")
const dashboard = await readFile(sources, "utf8")
const fallback = `...lastQuotaSnapshot,
                    generatedAtMs: nowMs,
                    stale: true,
                    temporal: undefined,`
if (dashboard.split(fallback).length !== 2) throw new Error("Unexpected Quota GUI failure snapshot")
await writeFile(
  sources,
  dashboard.replace(
    fallback,
    `timeZone: lastQuotaSnapshot.timeZone,
                    generatedAtMs: nowMs,
                    stale: true,`,
  ),
)
await localizeQuota(path.join(output, "node_modules/opencode-quota-gui/dist/gui-experimental.cjs"))
await writeFile(path.join(output, "THIRD-PARTY-NOTICES.txt"), `${notices.join("\n\n")}\n`)
await rm(path.join(output, ".npm-cache"), { recursive: true, force: true })
console.log(`Staged quota GUI and notices in ${output}`)
