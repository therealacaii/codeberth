import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { closeSync, existsSync, openSync, writeSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

// Preserve the exact Panel Labels UI, helpers and unpacked modules. This patch is tied to the audited original archive.
const [originalApp, codeberthApp, outputApp] = process.argv.slice(2)
assert.equal(process.platform, "darwin")
assert(originalApp && codeberthApp && outputApp, "Usage: node patch-panel-labels-preview.mjs <original.app> <Codeberth.app> <output.app>")
assert(!existsSync(outputApp), "Output already exists")

const require = createRequire(import.meta.url)
const fromBuilder = createRequire(require.resolve("app-builder-lib"))
const asar = fromBuilder("@electron/asar")
const digest = (data) => createHash("sha256").update(data).digest("hex")
const plistBuddy = "/usr/libexec/PlistBuddy"
const integrityKey = "ElectronAsarIntegrity:Resources/app.asar:hash"
const originalResources = path.join(originalApp, "Contents/Resources")
const originalPlist = path.join(originalApp, "Contents/Info.plist")
const originalArchive = path.join(originalResources, "app.asar")
const asarHeader = asar.getRawHeader(originalArchive)
const headerHash = digest(asarHeader.headerString)
assert.equal(headerHash, "c609baa0298d1df47febd1f5be8aaf1e413ea2ffaa102720c1f93bdb00e1c9d6")
assert.equal(execFileSync(plistBuddy, ["-c", `Print ${integrityKey}`, originalPlist], { encoding: "utf8" }).trim(), headerHash)

const changes = [
  ["out/main/desktop-t0nLR4lA.js", [
    // Adopt a compatible existing owner; don't retry with an exact bundled version.
    ["function x_(e){if(e.mode!==`reconnect`&&!(e.channel===`beta`&&!e.isolated))return e.version}", "function x_(){}"],
    ["function S_(e,t){return e===void 0?t===`Background service failed to start`||t===`Timed out waiting for the background service to start`:!1}", "function S_(){return!1}"],
  ]],
  ["out/main/service-BGmqgcm0.js", [
    // An unresponsive shared owner still belongs to the other clients. Never evict it at launch.
    ["i.count>=3&&(o(`missing`),console.warn(`Background service is unresponsive; recovery cannot preserve persistent terminals`),await M(e.file??x()),await W(a.info,e,t),r.evict(a.info.pid),r.recruitNow(),i=void 0)", "i.count>=3&&(()=>{throw Error(`Background service is unresponsive`)})()"],
  ]],
]

const replacements = changes.map(([name, rules]) => {
  const entry = name.split("/").reduce((node, key) => node.files[key], asarHeader.header)
  const bytes = asar.extractFile(originalArchive, name)

  assert(!entry.unpacked)
  assert.equal(bytes.length, entry.size)
  assert.equal(digest(bytes), entry.integrity.hash)
  let patched = bytes.toString("utf8")

  for (const [before, after] of rules) {
    assert.equal(patched.split(before).length, 2, `Expected one match in ${name}`)
    patched = patched.replace(before, after)
  }

  // Keep the original file and header lengths so offsets of untouched files stay valid.
  const next = Buffer.from(patched)
  assert(next.length <= bytes.length)
  const fixed = Buffer.alloc(bytes.length, 0x20)
  next.copy(fixed)
  entry.integrity.hash = digest(fixed)
  entry.integrity.blocks = []

  for (let i = 0; i < fixed.length; i += entry.integrity.blockSize) {
    entry.integrity.blocks.push(digest(fixed.subarray(i, i + entry.integrity.blockSize)))
  }

  return { offset: 8 + asarHeader.headerSize + Number(entry.offset), bytes: fixed }
})

const patchedHeader = Buffer.from(JSON.stringify(asarHeader.header))
assert.equal(patchedHeader.length, Buffer.byteLength(asarHeader.headerString))
execFileSync("/usr/bin/ditto", [originalApp, outputApp])

const outputResources = path.join(outputApp, "Contents/Resources")
const fd = openSync(path.join(outputResources, "app.asar"), "r+")

try {
  // Two Pickle headers precede the JSON string at byte 16.
  assert.equal(writeSync(fd, patchedHeader, 0, patchedHeader.length, 16), patchedHeader.length)

  for (const replacement of replacements) {
    assert.equal(writeSync(fd, replacement.bytes, 0, replacement.bytes.length, replacement.offset), replacement.bytes.length)
  }
} finally {
  closeSync(fd)
}

execFileSync(plistBuddy, ["-c", `Set ${integrityKey} ${digest(patchedHeader)}`, path.join(outputApp, "Contents/Info.plist")])

for (const [name, mode] of [["opencode-cli", "755"], ["opencode-cli.version", "644"]]) {
  execFileSync("/usr/bin/install", ["-m", mode, path.join(codeberthApp, "Contents/Resources", name), path.join(outputResources, name)])
}

execFileSync("/usr/bin/codesign", ["--force", "--deep", "--sign", "-", outputApp], { stdio: "inherit" })
execFileSync("/usr/bin/codesign", ["--verify", "--deep", "--strict", outputApp], { stdio: "inherit" })