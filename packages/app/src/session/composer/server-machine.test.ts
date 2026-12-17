import { expect, test } from "bun:test"
import { restartable, transitionServers, type ServerState } from "./server-machine"

test("a server changing ports replaces the old row and a stale action cannot restart it", () => {
  const item = { id: "one", callID: "first", command: "npm run dev", cwd: "/atlas", url: "http://localhost:3000" }
  const other = { ...item, id: "two", callID: "second", url: "http://localhost:4000" }
  const initial: ServerState = { type: "ready", items: [item, other] }
  const busy = transitionServers(initial, { type: "manage", item })
  expect(transitionServers(busy, { type: "manage", item: other })).toBe(busy)
  expect(transitionServers(busy, { type: "settled", item: other })).toBe(busy)
  const next = { ...item, id: "three", url: "http://localhost:3001" }
  const scan = transitionServers(busy, { type: "scan", found: [other, next, next] })
  const ready = transitionServers(scan, { type: "settled", item })
  expect(ready.items).toEqual([other, next])
  expect(transitionServers(ready, { type: "scan", found: [{ ...other }, { ...next }] })).toBe(ready)
  const stopped = transitionServers(ready, { type: "scan", found: [other] })
  expect(stopped.items).toEqual([other])
  expect(transitionServers(stopped, { type: "scan", found: [] }).items).toEqual([])
  expect(transitionServers(ready, { type: "manage", item })).toBe(ready)
  const disposed = transitionServers(ready, { type: "disposed" })
  expect(transitionServers(disposed, { type: "scan", found: [next] })).toBe(disposed)
})

test("restart is limited to direct development commands", () => {
  expect(restartable("/usr/bin/python3 -m http.server 8000")).toBe(true)
  expect(restartable("npm run dev -- --port 8000")).toBe(true)
  expect(restartable("npm run dev && npm run migrate")).toBe(false)
  expect(restartable("echo http://localhost:8000")).toBe(false)
})
