#!/usr/bin/env bun

import { createHash } from "node:crypto"
import { writeFile } from "node:fs/promises"

// Keep the published archive intact: it contains both entrypoints, assets, workers and LICENSE.
const url = "https://registry.npmjs.org/opencode-quota-gui/-/opencode-quota-gui-1.3.3.tgz"
const integrity = "uhekj4xZF+/wUA3qFN6cthKZWjPQ9X8Df7g0pqKBgrxuHyCZspcTylkyUjIBYUJcRg1CKWh743Qb7/8BA98Opg=="
const output = process.argv[2]
if (!output || process.argv.length !== 3) throw new Error("Usage: bun script/fetch-quota-gui.ts <new-output-file>")

const response = await fetch(url)
if (!response.ok) throw new Error(`Failed to fetch quota GUI: HTTP ${response.status}`)
const archive = Buffer.from(await response.arrayBuffer())
if (createHash("sha512").update(archive).digest("base64") !== integrity) throw new Error("Quota GUI integrity mismatch")

// Do not overwrite an existing build artifact or user file.
await writeFile(output, archive, { flag: "wx" })
