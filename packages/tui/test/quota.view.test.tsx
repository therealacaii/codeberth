import { expect, test } from "bun:test"
import { createAppFixture } from "./fixture/app"
import { tmpdir } from "./fixture/fixture"
import { directory, json } from "./fixture/tui-client"
import { quotaLabels } from "../src/feature-plugins/system/quota"

test("quota cancels only the originating chat, handles failed writes and gates unknown contracts", async () => {
  await using state = await tmpdir()
  const location = { directory, project: { id: "proj_test", directory, canonical: directory } }
  const session = {
    id: "ses_test",
    title: "Catalog search",
    projectID: "proj_test",
    location: { directory },
    cost: 0,
    tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
    time: { created: 0, updated: 0 },
  }
  const changes: unknown[] = []
  let contractVersion = 1
  await using setup = await createAppFixture({
    width: 44,
    height: 24,
    state: state.path,
    args: { sessionID: session.id },
    config: { animations: false, tabs: { mode: "off" } },
    async fetch(url, request) {
      if (url.pathname === "/api/session") return json({ data: [session], cursor: {} })
      if (url.pathname === `/api/session/${session.id}`) return json({ data: session })
      if (url.pathname === `/api/session/${session.id}/message`)
        return json({
          data: [{ id: "msg_search", type: "user", text: session.title, time: { created: 1 } }],
          cursor: {},
        })
      if (url.pathname === `/api/session/${session.id}/inbox`) return json({ data: [] })
      if (url.pathname === "/api/experimental/flag") return json({ location, data: { native_usage: true } })
      if (url.pathname === "/api/experimental/usage/recovery") {
        changes.push(await request.json())
        return json({ location, data: changes.length !== 1 })
      }
      if (url.pathname !== "/api/experimental/usage/snapshot") return
      return json({
        location,
        data: {
          contractVersion,
          observedAt: 100,
          activity: [],
          pools: [],
          recovery: {
            resume: changes.length < 3,
            wait: changes.length < 4,
            pending: [
              { sessionID: "ses_other", id: "another" },
              ...(changes.length < 2 ? [{ sessionID: session.id, id: "original", resumeAt: 120100 }] : []),
            ],
          },
        },
      })
    },
  })
  const contains = (frame: string, label: string) => frame.replace(/\s/g, "").includes(label.replace(/\s/g, ""))
  await setup.ready
  await setup.waitForFrame((frame) => frame.includes(session.title))
  await setup.mockInput.typeText("/quota")
  await setup.waitForFrame((frame) => contains(frame, quotaLabels.title))
  setup.mockInput.pressEnter()
  await setup.waitForFrame((frame) => contains(frame, quotaLabels.cancelResume))
  expect(contains(setup.captureCharFrame(), quotaLabels.resumeTime)).toBe(true)
  setup.mockInput.pressKey("x")
  await setup.waitForFrame((frame) => contains(frame, quotaLabels.privacyError))
  setup.mockInput.pressKey("x")
  await setup.waitForFrame((frame) => !contains(frame, quotaLabels.cancelResume))
  setup.resize(110, 30)
  setup.mockInput.pressKey("x")
  setup.mockInput.pressKey("s")
  await setup.waitForFrame((frame) => contains(frame, `[x] ${quotaLabels.resumeOnReset}`))
  setup.mockInput.pressKey("a")
  await setup.waitForFrame((frame) => contains(frame, `[ ] ${quotaLabels.resumeOnReset}`))
  setup.mockInput.pressKey("w")
  await setup.waitForFrame((frame) => contains(frame, `[ ] ${quotaLabels.waitForReset}`))
  contractVersion = 99
  setup.mockInput.pressKey("r")
  await setup.waitForFrame((frame) => contains(frame, quotaLabels.versionMismatch))
  expect(contains(setup.captureCharFrame(), quotaLabels.recoverySettings)).toBe(false)
  setup.mockInput.pressKey("a")
  setup.mockInput.pressEscape()
  await setup.waitForFrame((frame) => frame.includes(session.title))
  expect(changes).toEqual([
    { change: { cancel: "original", sessionID: session.id } },
    { change: { cancel: "original", sessionID: session.id } },
    { change: { resume: false } },
    { change: { wait: false } },
  ])
})

test("quota route handles an older server, re-reads on demand and adapts to a resize", async () => {
  await using state = await tmpdir()
  const location = { directory, project: { id: "proj_test", directory, canonical: directory } }
  let requests = 0
  await using setup = await createAppFixture({
    width: 44,
    height: 24,
    state: state.path,
    config: { animations: false, tabs: { mode: "off" } },
    fetch(url) {
      if (url.pathname === "/api/experimental/flag") return json({ location, data: { native_usage: true } })
      if (url.pathname !== "/api/experimental/usage/snapshot") return
      if (++requests === 1) return new Response(null, { status: 404 })
      return json({
        location,
        data: {
          observedAt: 100,
          activity: [
            {
              connection: {
                id: "private-id",
                providerID: "atlas",
                integrationID: "atlas",
                name: "Atlas API",
                method: "key",
                active: true,
                needsAuth: false,
              },
              requests: [],
              measurements: [
                {
                  resource: "quota",
                  scope: { id: "private-id", type: "connection" },
                  source: "official",
                  window: { type: "rolling", durationMs: 18000000 },
                  state: "known",
                  unit: "percent",
                  remaining: 72,
                  observedAt: 100,
                  resetsAt: 18000100,
                },
              ],
            },
          ],
          pools: [],
        },
      })
    },
  })
  await setup.ready
  await setup.waitForFrame((frame) => frame.includes("commands"))
  await setup.mockInput.typeText("/quota")
  await setup.waitForFrame((frame) => frame.includes(quotaLabels.title))
  setup.mockInput.pressEnter()
  const compact = (value: string) => value.replace(/\s/g, "")
  await setup.waitForFrame((frame) => compact(frame).includes(compact(quotaLabels.unavailable)))
  expect(requests).toBe(1)
  setup.mockInput.pressKey("r")
  const percent = compact((0.72).toLocaleString(undefined, { style: "percent" }))
  await setup.waitForFrame((frame) => frame.includes("Atlas API") && compact(frame).includes(percent))
  expect(setup.captureCharFrame()).not.toContain("private-id")
  setup.resize(110, 32)
  await setup.waitForFrame((frame) =>
    frame.split("\n").some((line) => line.includes("Atlas API") && compact(line).includes(percent)),
  )
  expect(setup.captureCharFrame()).toContain(quotaLabels.reset)
  setup.mockInput.pressEscape()
  await setup.waitForFrame((frame) => frame.includes("commands") && !frame.includes("Atlas API"))
  expect(requests).toBe(2)
})
