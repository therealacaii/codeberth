import { expect, test, type Page } from "@playwright/test"
import type { OpenCodeEvent } from "@opencode/client/promise"
import { NO_PROVIDER, REMOTE_SERVER, SERVER, holdRoute, project, seed, session, sessionHref, tabKey } from "../utils/app"
import { mockServers } from "../utils/mock-server"
import { mockWorkspace } from "../utils/workspace"
import { readSessionDraftText } from "../utils/drafts"
import { expectSessionTitle } from "../utils/waits"

const a = { id: "ses_nav_a", title: "Nav A session" }

const b = { id: "ses_nav_b", title: "Nav B session" }

const c = { id: "ses_nav_c", title: "Nav C session" }

// Newest first: A, then B, then C.
const dated = [
  { ...a, created: Date.UTC(2026, 0, 3) },
  { ...b, created: Date.UTC(2026, 0, 2) },
  { ...c, created: Date.UTC(2026, 0, 1) },
]

// The fixtures' sessions are older than the default Last 7 days, so these show every session.
const sessionsMode = (
  navigation: {
    rowActions?: string[]
    archived?: boolean
    rowDetails?: string
    groupBy?: string
    show?: string
    subagents?: boolean
    tabPosition?: "top" | "side"
  } = {},
) => ({
  settings: {
    appearance: { tabLayout: "vertical" },
    navigation: { enabled: true, seeded: true, mode: "sessions", show: "all", ...navigation },
  },
})

async function openSettings(page: Page, tab: string) {
  const mac = await page.evaluate(() => /(Mac|iPod|iPhone|iPad)/.test(navigator.platform))
  await page.keyboard.press(mac ? "Meta+," : "Control+,")
  const settings = page.getByTestId("settings-screen")
  await expect(settings).toBeVisible()
  await settings.getByRole("tab", { name: tab, exact: true }).click()

  return settings
}

async function setNewNavigation(page: Page, on: boolean) {
  const settings = await openSettings(page, "Experimental")
  const toggle = settings.getByRole("switch", { name: "New navigation", exact: true })
  await toggle.locator("..").locator('[data-slot="switch-control"]').click()
  await expect(toggle).toBeChecked({ checked: on })
  await settings.getByRole("button", { name: "Back to app", exact: true }).click()
  await expect(settings).toBeHidden()
}

test("enabling New navigation seeds the sessions list from Customize, and disabling restores it", async ({ page }) => {
  await mockWorkspace(page, {
    name: "NavCustomize",
    // Recent, so the seeded Last 7 days shows them.
    sessions: [
      { ...a, created: Date.now() - 60_000 },
      { ...b, created: Date.now() - 120_000 },
    ],
    seed: { settings: { appearance: { tabLayout: "vertical" }, general: { sidebarOrganize: "customize" } } },
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)
  const list = page.locator('[data-component="navigation-list"]')
  const viewOptions = page.getByRole("button", { name: "View options", exact: true })
  await expect(viewOptions).toBeVisible()

  await setNewNavigation(page, true)
  // Customize groups by project, so the list opens grouped by project.
  await expect(list).toBeVisible()
  await expect(list.locator('[data-section^="project:"]').getByText(b.title, { exact: true })).toBeVisible()
  await expect(list.getByRole("button", { name: "List options", exact: true })).toBeVisible()
  await expect(viewOptions).toHaveCount(0)

  // While on, the experiments it replaces are hidden; their stored values stay.
  const settings = await openSettings(page, "Experimental")
  await expect(settings.getByText("Organize vertical sidebar", { exact: true })).toHaveCount(0)
  const toggle = settings.getByRole("switch", { name: "New navigation", exact: true })
  await toggle.locator("..").locator('[data-slot="switch-control"]').click()
  await expect(toggle).not.toBeChecked()
  await expect(settings.locator('[data-action="settings-sidebar-organize"]')).toHaveText(/Customize/)
  await settings.getByRole("button", { name: "Back to app", exact: true }).click()
  await expect(list).toHaveCount(0)
  await expect(viewOptions).toBeVisible()
})

test("enabling New navigation from top tabs seeds top tabs", async ({ page }) => {
  await mockWorkspace(page, { name: "NavTop", sessions: [a, b] })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)
  const titlebar = page.locator('[data-slot="titlebar-v2"]')
  await expect(titlebar.locator("[data-titlebar-tab-title]")).toHaveText([a.title, b.title])

  await setNewNavigation(page, true)
  const tabs = titlebar.locator('[data-component="navigation-tabs"][data-position="top"]')
  await expect(tabs).toBeVisible()
  await expect(tabs.locator("[data-titlebar-tab-title]")).toHaveText([a.title, b.title])
  await expect(page.locator('[data-component="navigation-list"]')).toHaveCount(0)

  const settings = await openSettings(page, "Preferences")
  const mode = settings.locator('[data-action="settings-navigation-mode"]')
  await expect(mode.getByRole("radio", { name: "Tabs", exact: true })).toBeChecked()
  await expect(settings.locator('[data-action="settings-navigation-show"]')).toHaveCount(0)
  await expect(settings.locator('[data-action="settings-navigation-tab-position"]')).toHaveText(/Top/)
})

test("the German status grouping explains the pending decision and the session's approval request", async ({ page }) => {
  await mockWorkspace(page, {
    name: "NavStatus",
    sessions: [
      { ...a, created: Date.UTC(2026, 0, 2) },
      { ...b, created: Date.UTC(2026, 0, 1) },
    ],
    sessionPermissions: {
      [b.id]: [{ id: "permission-nav-b", sessionID: b.id, action: "shell", resources: ["ls"], metadata: {}, save: [] }],
    },
    seed: { ...sessionsMode({ groupBy: "status", rowDetails: "detailed" }), locale: "de" },
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)
  const list = page.locator('[data-component="navigation-list"]')
  const sections = list.locator("[data-section]")
  const attention = list.locator('[data-section="status:attention"]')
  const heading = attention.getByText("Aufmerksamkeit erforderlich", { exact: true })

  await expect(heading).toBeVisible()
  await expect(attention.locator('[data-slot="navigation-row"]')).toHaveCount(1)
  await expect(attention.getByRole("button", { name: /^Genehmigung erforderlich Nav B session/ })).toBeVisible()
  await expect(sections.first()).toHaveAttribute("data-section", "status:attention")
  await expect(list.locator('[data-section="status:recent"]').getByText(a.title, { exact: true })).toBeVisible()

  await heading.click()
  await expect(attention.getByTitle("Entscheidung erforderlich", { exact: true })).toBeVisible()
  await heading.click()
  await expect(attention.getByText(b.title, { exact: true })).toBeVisible()

  const filter = list.getByRole("button", { name: "Antwort erforderlich", exact: true })
  await filter.click()
  await expect(filter).toHaveAttribute("aria-pressed", "true")
  await expect(attention.getByText(b.title, { exact: true })).toBeVisible()
  await expect(list.getByText(a.title, { exact: true })).toHaveCount(0)
  await filter.click()
  await expect(list.getByText(a.title, { exact: true })).toBeVisible()
})

test("the German session list explains how to start when it is empty", async ({ page }) => {
  await mockWorkspace(page, {
    name: "Empty Navigation",
    sessions: [],
    seed: { ...sessionsMode(), locale: "de" },
  })
  await page.goto("/")

  const list = page.locator('[data-component="navigation-list"]')
  await expect(list.getByText("Noch keine Sitzungen", { exact: true })).toBeVisible()
  await expect(
    list.getByText("Wenn Sie eine neue Sitzung starten, erscheint sie hier.", { exact: true }),
  ).toBeVisible()
})

test("the German reply filter shows a localized empty state and restores the session list", async ({ page }) => {
  await mockWorkspace(page, {
    name: "Navigation Replies",
    sessions: [a],
    seed: { ...sessionsMode(), locale: "de" },
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)

  const list = page.locator('[data-component="navigation-list"]')
  const filter = list.getByRole("button", { name: "Antwort erforderlich", exact: true })
  const empty = list.getByText("Keine Sitzung wartet auf eine Antwort.", { exact: true })

  await expect(list.getByText(a.title, { exact: true })).toBeVisible()
  await filter.click()
  await expect(filter).toHaveAttribute("aria-pressed", "true")
  await expect(empty).toBeVisible()
  await filter.click()
  await expect(filter).toHaveAttribute("aria-pressed", "false")
  await expect(empty).toHaveCount(0)
  await expect(list.getByText(a.title, { exact: true })).toBeVisible()
})

test("a collapsed project announces when a session needs a decision", async ({ page }) => {
  await mockWorkspace(page, {
    name: "NavCollapsedDecision",
    sessions: dated,
    sessionPermissions: {
      [b.id]: [{ id: "permission-nav-collapsed", sessionID: b.id, action: "shell", resources: ["ls"], metadata: {}, save: [] }],
    },
    seed: { ...sessionsMode({ groupBy: "project" }), locale: "ru" },
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)

  const project = page.locator("[data-project-section]").filter({ has: page.getByText("NavCollapsedDecision", { exact: true }) })
  await expect(project.getByText(b.title, { exact: true })).toBeVisible()
  const toggle = project.locator('[data-slot="navigation-section-toggle"]')
  const actions = project.locator('[data-slot="navigation-header-actions"]')
  const options = actions.getByRole("button", { name: "Действия с проектом" })
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await expect(toggle).toHaveAccessibleName(/Нужно решение/)
  await expect(toggle.locator('[data-slot="navigation-section-mark"]')).toBeVisible()
  await expect(project.getByText(b.title, { exact: true })).toHaveCount(0)
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-expanded", "true")
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await expect(actions).toHaveCSS("opacity", "1")
  await page.mouse.move(800, 100)
  await expect(actions).toHaveCSS("opacity", "0")
  await page.keyboard.press("Tab")
  await expect(actions.getByRole("button", { name: "Создать папку чатов" })).toBeFocused()
  await expect(actions).toHaveCSS("opacity", "1")
  await page.keyboard.press("Tab")
  await expect(actions.getByRole("button", { name: "Создать чат в корне проекта" })).toBeFocused()
  await page.keyboard.press("Tab")
  await expect(options).toBeFocused()
  await options.press("Enter")
  await expect(page.getByRole("menu")).toBeVisible()
})

test("collapsing a project resets Show more only for that project", async ({ page }) => {
  const alpha = { id: "proj_limit_alpha", directory: "C:/OpenCode/LimitAlpha", name: "Limit Alpha" }
  const beta = { id: "proj_limit_beta", directory: "C:/OpenCode/LimitBeta", name: "Limit Beta" }


  const sessions = [alpha, beta].flatMap((item) =>
    Array.from({ length: 8 }, (_, index) => ({
      id: `ses_${item.id}_${index}`,
      title: `${item.name} session ${index}`,
      directory: item.directory,
      projectID: item.id,
      created: Date.UTC(2026, 0, index + 1),
    })),
  )

  await mockWorkspace(page, {
    name: alpha.name,
    project: alpha,
    projects: [project(alpha), project(beta)],
    sessions,
    seed: {
      ...sessionsMode({ groupBy: "project", show: "5" }),
      usedProjects: { local: [alpha.id, beta.id] },
      locale: "ru",
    },
  })
  await page.goto(sessionHref("ses_proj_limit_alpha_7"))

  const section = (name: string) =>
    page.locator("[data-project-section]").filter({ has: page.getByText(name, { exact: true }) })


  const rows = (name: string) => section(name).locator('[data-slot="navigation-row"]')
  const more = (name: string) => section(name).getByRole("button", { name: "Показать ещё", exact: true })
  const older = (name: string) => section(name).getByText(`${name} session 0`, { exact: true })
  const toggle = section(alpha.name).locator('[data-slot="navigation-section-toggle"]')

  for (const name of [alpha.name, beta.name]) {
    await expect(rows(name)).toHaveCount(5)
    await expect(older(name)).toHaveCount(0)
    await more(name).click()
    await expect(rows(name)).toHaveCount(8)
    await expect(older(name)).toBeVisible()
  }

  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await expect(older(alpha.name)).toHaveCount(0)
  await expect(rows(beta.name)).toHaveCount(8)
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-expanded", "true")
  await expect(rows(alpha.name)).toHaveCount(5)
  await expect(older(alpha.name)).toHaveCount(0)
  await expect(more(alpha.name)).toBeVisible()
  await expect(rows(beta.name)).toHaveCount(8)
  await expect(older(beta.name)).toBeVisible()
  await expect(more(beta.name)).toHaveCount(0)
})

test("Detailed rows show the branch of a folder whose sessions were never opened", async ({ page }) => {
  const other = { id: "ses_nav_other", title: "Nav other folder", directory: "C:/OpenCode/NavOther" }

  await mockWorkspace(page, {
    name: "NavBranches",
    sessions: [
      { ...a, created: Date.UTC(2026, 0, 2) },
      { ...other, created: Date.UTC(2026, 0, 1) },
    ],
    vcs: (directory) =>
      directory.endsWith("NavOther")
        ? { current: "other-branch", default: "main" }
        : { current: "main", default: "main" },
    seed: sessionsMode({ rowDetails: "detailed" }),
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)
  const row = page.locator('[data-component="navigation-list"] [data-slot="navigation-row"]', { hasText: other.title })
  await expect(row.getByText("other-branch", { exact: true })).toBeVisible()
})

test("Group by Server with one server shows a flat list and drops Server from Group by", async ({ page }) => {
  await mockWorkspace(page, {
    name: "NavOneServer",
    sessions: dated,
    seed: sessionsMode({ groupBy: "server" }),
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)
  const list = page.locator('[data-component="navigation-list"]')
  await expect(list.locator('[data-slot="navigation-row"]')).toHaveCount(3)
  await expect(list.locator('[data-section^="server:"]')).toHaveCount(0)
  await expect(list.locator('[data-slot="navigation-section-header"]')).toHaveCount(0)

  await list.locator('[data-action="navigation-view"]').click()
  const groupBy = page.locator('[data-action="navigation-view-groupBy"]')
  await expect(groupBy).toContainText("Don't group")
  await groupBy.click()
  await expect(page.getByRole("menuitemradio", { name: "Project", exact: true })).toBeVisible()
  await expect(page.getByRole("menuitemradio", { name: "Server", exact: true })).toHaveCount(0)
})

test("the German grouping menu changes how sessions from two servers are listed", async ({ page }) => {
  const local = { ...a, directory: "C:/OpenCode/GroupLocal", projectID: "proj_group_local" }
  const remote = { ...b, directory: "/srv/group-remote", projectID: "proj_group_remote" }
  const secondLocal = { ...c, directory: "C:/OpenCode/GroupOther", projectID: "proj_group_other" }
  const localProject = project({ id: local.projectID, directory: local.directory, name: "Local project" })

  await mockServers(page, {
    [SERVER]: {
      directory: local.directory,
      project: localProject,
      projects: [
        localProject,
        project({ id: secondLocal.projectID, directory: secondLocal.directory, name: "Other project" }),
      ],
      provider: NO_PROVIDER,
      sessions: [session(local), session(secondLocal)],
    },
    [REMOTE_SERVER]: {
      directory: remote.directory,
      project: project({ id: remote.projectID, directory: remote.directory, name: "Remote project" }),
      provider: NO_PROVIDER,
      sessions: [session(remote)],
    },
  })

  await seed(page, { ...sessionsMode({ groupBy: "none" }), locale: "de", servers: [REMOTE_SERVER] })
  await page.goto(sessionHref(local.id))
  const list = page.locator('[data-component="navigation-list"]')
  const inSection = (section: string, title: string) => list.locator(section).getByText(title, { exact: true })

  await expect(inSection('[data-section="main"]', local.title)).toBeVisible()
  await expect(inSection('[data-section="main"]', remote.title)).toBeVisible()
  await list.getByRole("button", { name: "Listenoptionen", exact: true }).click()
  await page
    .getByRole("menuitem")
    .filter({ has: page.getByText("Gruppieren nach", { exact: true }) })
    .press("ArrowRight")

  for (const [label, section, groups] of [
    ["Status", '[data-section="status:recent"]', 1],
    ["Projekt", '[data-section^="project:"]', 3],
    ["Server", '[data-section^="server:"]', 2],
    ["Nicht gruppieren", '[data-section="main"]', 1],
  ] as const) {
    const option = page.getByRole("menuitemradio", { name: label, exact: true })
    await option.click()
    await expect(option).toHaveAttribute("aria-checked", "true")
    await expect(list.locator(section)).toHaveCount(groups)
    await expect(inSection(section, local.title)).toBeVisible()
    await expect(inSection(section, remote.title)).toBeVisible()
    await expect(inSection(section, secondLocal.title)).toBeVisible()

    const localGroup = list.locator(section).filter({ has: page.getByText(local.title, { exact: true }) })

    await expect(localGroup.getByText(secondLocal.title, { exact: true })).toHaveCount(groups === 3 ? 0 : 1)
    await expect(localGroup.getByText(remote.title, { exact: true })).toHaveCount(groups === 1 ? 1 : 0)
    await expect(list.locator('[data-slot="navigation-row"]')).toHaveCount(3)
  }
})

test("the German row actions archive and restore the session and announce both changes", async ({ page }) => {
  await mockWorkspace(page, {
    name: "NavArchive",
    sessions: dated,
    seed: { ...sessionsMode({ rowActions: ["archive"], archived: true }), locale: "de" },
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)
  const list = page.locator('[data-component="navigation-list"]')
  const row = (title: string) => list.locator('[data-slot="navigation-row"]').filter({ hasText: title })
  const announcer = page.locator('[data-slot="navigation-announcer"]')

  await expect(row(a.title)).toHaveAttribute("data-selected", "")

  await row(a.title).hover()
  await row(a.title).getByRole("button", { name: "Archivieren", exact: true }).click()
  await expectSessionTitle(page, b.title)
  await expect(row(b.title)).toHaveAttribute("data-selected", "")
  const archived = list.locator('[data-section="archived"]')

  await expect(archived.getByText(a.title, { exact: true })).toBeVisible()
  await expect(row(a.title)).toHaveAttribute("data-archived", "")
  await expect(announcer).toHaveText(`Sitzung „${a.title}“ archiviert.`)

  await row(a.title).hover()
  await row(a.title).getByRole("button", { name: "Wiederherstellen", exact: true }).click()
  await expect(announcer).toHaveText(`Sitzung „${a.title}“ wiederhergestellt.`)
  await expect(archived.getByText(a.title, { exact: true })).toHaveCount(0)
  await expect(row(a.title)).toBeVisible()
  await expect(row(b.title)).toHaveAttribute("data-selected", "")
})

test("Polish auto-archive moves only eligible sessions and announces each threshold using the matching plural", async ({
  page,
}) => {
  const day = 86_400_000
  const now = Date.now()

  const stale = [40, 40, 15, 15, 15, 15, 15].map((days, index) => ({
    id: `ses_nav_auto_archive_${index}`,
    title: `Auto-archive candidate ${index}`,
    created: now - days * day,
  }))

  await mockWorkspace(page, {
    name: "NavAutoArchive",
    sessions: [
      { ...a, created: now - 40 * day },
      { ...b, created: now - 40 * day },
      { ...c, created: now - day },
      ...stale,
    ],
    seed: { ...sessionsMode({ archived: true }), locale: "pl", tabs: [a.id, b.id] },
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)
  const list = page.locator('[data-component="navigation-list"]')
  const archived = list.locator('[data-section="archived"]')
  const announcer = page.locator('[data-slot="navigation-announcer"]')

  const selectThreshold = async (threshold: string) => {
    const settings = await openSettings(page, "Preferencje")
    const archive = settings.locator('[data-action="settings-navigation-auto-archive"]')
    await archive.click()
    await page.getByRole("option", { name: threshold, exact: true }).click()
    await expect(archive).toHaveText(threshold)
    await settings.getByRole("button", { name: "Wróć do aplikacji", exact: true }).click()
  }

  await expect(list.getByText(stale[0]!.title, { exact: true })).toBeVisible()
  await selectThreshold("Po 30 dniach")
  await expect(announcer).toHaveText("Automatycznie zarchiwizowano 2 sesje bez aktywności od 30 dni.")
  await expect(archived.locator('[data-slot="navigation-row"]')).toHaveCount(2)
  await expect(archived.getByText(stale[0]!.title, { exact: true })).toBeVisible()
  await expect(archived.getByText(stale[2]!.title, { exact: true })).toHaveCount(0)

  await selectThreshold("Po 7 dniach")
  await expect(announcer).toHaveText("Automatycznie zarchiwizowano 5 sesji bez aktywności od 7 dni.")
  await expect(archived.locator('[data-slot="navigation-row"]')).toHaveCount(stale.length)

  for (const candidate of stale) {
    await expect(archived.getByText(candidate.title, { exact: true })).toBeVisible()
  }

  for (const kept of [a, b, c]) {
    await expect(archived.getByText(kept.title, { exact: true })).toHaveCount(0)
    await expect(list.getByText(kept.title, { exact: true })).toBeVisible()
  }
})

test("Hide until reply removes the row and a reply keeps it in Working until read", async ({ page }) => {
  const workspace = await mockWorkspace(page, {
    name: "NavHide",
    sessions: dated,
    seed: sessionsMode({ rowActions: ["hideUntilReply"] }),
  })

  await page.goto(sessionHref(b.id))
  await expectSessionTitle(page, b.title)
  const list = page.locator('[data-component="navigation-list"]')
  const row = (title: string) => list.locator('[data-slot="navigation-row"]').filter({ hasText: title })
  await expect(row(b.title)).toHaveAttribute("data-selected", "")

  await row(b.title).hover()
  await row(b.title).getByRole("button", { name: "Hide until reply", exact: true }).click()
  await expect(row(b.title)).toHaveCount(0)
  await expectSessionTitle(page, c.title)
  await expect(row(c.title)).toHaveAttribute("data-selected", "")

  // The agent replies: the run ends after the hide, and the session reloads with its new idle time.
  const editor = page.locator('[data-component="composer-editor"]')
  await editor.fill("Draft in the active session")
  await expect(editor).toBeFocused()
  const replied = Date.now() + 60_000
  const session = workspace.sessions.find((item) => item.id === b.id)

  if (!session) throw new Error("missing session")
  Object.assign(session, { time: { ...session.time, updated: replied, idle: replied } })
  await workspace.push([
    {
      id: "evt_nav_hide_reply",
      created: replied,
      type: "session.execution.succeeded",
      location: { directory: workspace.directory },
      durable: { aggregateID: b.id, seq: 1, version: 1 },
      data: { sessionID: b.id },
    } satisfies Extract<OpenCodeEvent, { type: "session.execution.succeeded" }>,
  ])
  const shelf = list.locator('[data-slot="navigation-running-shelf"]')
  const unread = row(b.title).and(shelf.locator('[data-slot="navigation-row"]'))

  await expect(unread).toHaveAttribute("data-status", "unread")
  await expect(editor).toBeFocused()
  await expect(editor).toHaveText("Draft in the active session")
  await unread.getByText(b.title, { exact: true }).click()
  await expectSessionTitle(page, b.title)
  await expect(unread).toHaveCount(0)
  await expect(row(b.title)).toHaveAttribute("data-status", "idle")
})

test("a Custom row layout from the layout editor persists across reload", async ({ page }) => {
  await mockWorkspace(page, { name: "NavLayout", sessions: dated, seed: sessionsMode({ rowDetails: "detailed" }) })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)
  const list = page.locator('[data-component="navigation-list"]')
  const lines = list.locator('[data-slot="navigation-row"]').first().locator('[data-slot="navigation-row-lines"]')
  await expect(lines).toHaveAttribute("data-lines", "2")

  const settings = await openSettings(page, "Preferences")
  const details = settings.locator('[data-action="settings-navigation-row-details"]')
  const edit = settings.locator('[data-action="settings-navigation-edit-layout"]')
  const dialog = page.getByRole("dialog", { name: "Row layout" })
  const editor = dialog.locator('[data-component="navigation-layout-editor"]')
  await expect(edit).toHaveCount(0)

  // Cancelling the first Custom keeps Detailed.
  await details.click()
  await page.getByRole("option", { name: "Custom", exact: true }).click()
  await expect(editor).toBeVisible()
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(details).toHaveText(/Detailed/)
  await expect(edit).toHaveCount(0)

  await details.click()
  await page.getByRole("option", { name: "Custom", exact: true }).click()
  await expect(editor).toBeVisible()

  for (const item of ["Project name", "Branch", "Server"]) {
    await editor.getByRole("button", { name: `${item} options`, exact: true }).click()
    await page.getByRole("menuitem", { name: "Move to Hidden", exact: true }).click()
    await expect(editor.locator('[data-lane="hidden"]').getByText(item, { exact: true })).toBeVisible()
  }

  await expect(details).toHaveText(/Detailed/)
  await dialog.getByRole("button", { name: "Done", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(details).toHaveText(/Custom/)

  // Edit layout reopens the saved layout.
  await edit.click()
  await expect(editor.locator('[data-lane="hidden"]').getByText("Branch", { exact: true })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
  await settings.getByRole("button", { name: "Back to app", exact: true }).click()
  await expect(lines).toHaveAttribute("data-lines", "1")

  await page.reload()
  await expectSessionTitle(page, a.title)
  await expect(list).toHaveAttribute("data-details", "detailed")
  await expect(lines).toHaveAttribute("data-lines", "1")
  const reopened = await openSettings(page, "Preferences")
  await expect(reopened.locator('[data-action="settings-navigation-row-details"]')).toHaveText(/Custom/)
})

test("the German row layout editor announces moves, discards edits on cancel, and saves the custom layout", async ({
  page,
}) => {
  await mockWorkspace(page, {
    name: "NavDetailsMenu",
    sessions: dated,
    vcs: { current: "details-branch", default: "main" },
    seed: { ...sessionsMode({ rowDetails: "compact" }), locale: "de" },
  })
  await page.goto(sessionHref(a.id))
  const list = page.locator('[data-component="navigation-list"]')
  const row = list.locator('[data-slot="navigation-row"]').filter({ has: page.getByText(a.title, { exact: true }) })
  const branch = row.getByText("details-branch", { exact: true })
  const option = (name: string) => page.getByRole("menuitemradio", { name, exact: true })

  const dialog = page.getByRole("dialog", { name: "Zeilenlayout", exact: true })
  const hiddenBranch = dialog.locator('[data-lane="hidden"] [data-item="branch"]')
  const announcement = dialog.locator('[aria-live="polite"]')

  const hideBranch = async () => {
    await expect(dialog.locator('[data-slot="navigation-layout-preview"]')).toHaveAttribute("aria-label", "Vorschau")
    await dialog.locator('[data-item="branch"]').getByRole("button", { name: /Branch/ }).click()
    const hide = page.getByRole("menuitem", { name: /aus(?:ge)?blend/i })

    await hide.click()
    await expect(hiddenBranch).toBeVisible()
    await expect(announcement).toContainText(/Branch/)
    await expect(announcement).toContainText(/Ausgeblendet/i)
    await expect(announcement).not.toContainText("{{")
  }

  const openDetails = async () => {
    await list.getByRole("button", { name: "Listenoptionen", exact: true }).click()
    await page
      .getByRole("menuitem")
      .filter({ has: page.getByText("Zeilendetails", { exact: true }) })
      .press("ArrowRight")
  }

  await expect(row).toHaveAttribute("data-details", "compact")
  await openDetails()
  await expect(option("Kompakt")).toHaveAttribute("aria-checked", "true")
  await option("Detailliert").click()
  await expect(option("Detailliert")).toHaveAttribute("aria-checked", "true")
  await expect(row).toHaveAttribute("data-details", "detailed")
  await expect(branch).toBeVisible()
  await option("Kompakt").click()
  await expect(option("Kompakt")).toHaveAttribute("aria-checked", "true")
  await expect(row).toHaveAttribute("data-details", "compact")
  await expect(branch).toHaveCount(0)

  await option("Benutzerdefiniert").click()
  await expect(
    dialog.getByText("Ausgeblendet", { exact: true }).evaluate(async (label) => {
      await document.fonts.ready
      const text = document.createRange()
      text.selectNodeContents(label)
      const target = label.nextElementSibling

      return !!target && text.getBoundingClientRect().right <= target.getBoundingClientRect().left
    }),
  ).resolves.toBe(true)
  await hideBranch()
  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
  await openDetails()
  await expect(option("Kompakt")).toHaveAttribute("aria-checked", "true")

  await option("Benutzerdefiniert").click()
  await expect(dialog.locator('[data-item="branch"]')).toBeVisible()
  await expect(hiddenBranch).toHaveCount(0)
  await hideBranch()
  await dialog.getByRole("button", { name: "Fertig", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(row).toHaveAttribute("data-details", "detailed")

  await page.reload()
  await expect(row).toHaveAttribute("data-details", "detailed")
  await expect(branch).toHaveCount(0)
  await openDetails()
  await expect(option("Benutzerdefiniert")).toHaveAttribute("aria-checked", "true")
  await page.getByRole("menuitem", { name: "Layout bearbeiten", exact: true }).click()
  await expect(hiddenBranch).toBeVisible()
})

test("the Arabic row layout editor moves items in the direction named by the menu", async ({ page }) => {
  await mockWorkspace(page, { name: "NavLayoutRTL", sessions: dated, seed: { ...sessionsMode(), locale: "ar" } })
  await page.goto(sessionHref(a.id))
  const list = page.locator('[data-component="navigation-list"]')
  await list.getByRole("button", { name: "خيارات القائمة", exact: true }).click()
  await page
    .getByRole("menuitem")
    .filter({ has: page.getByText("تفاصيل الصف", { exact: true }) })
    .press("ArrowLeft")
  await page.getByRole("menuitemradio", { name: "مخصص", exact: true }).click()

  const dialog = page.getByRole("dialog", { name: "تخطيط الصف", exact: true })
  const title = dialog.locator('[data-item="title"]')
  const menu = title.getByRole("button", { name: /العنوان/ })
  const left = page.getByRole("menuitem", { name: "نقل إلى اليسار", exact: true })
  const right = page.getByRole("menuitem", { name: "نقل إلى اليمين", exact: true })

  await expect(title).toBeVisible()
  const before = await title.boundingBox()

  if (!before) throw new Error("Missing title chip")

  await menu.click()
  await left.click()
  await expect.poll(async () => (await title.boundingBox())?.x).toBeLessThan(before.x)

  await menu.click()
  await expect(left).toBeDisabled()
  await right.click()
  await expect.poll(async () => (await title.boundingBox())?.x).toBeCloseTo(before.x)
})

test("the first enable moves an old manual tab group into a Manual group", async ({ page }) => {
  await mockWorkspace(page, {
    name: "NavMigrate",
    sessions: dated,
    seed: {
      settings: { appearance: { tabLayout: "vertical" } },
      storage: {
        "opencode.window.browser.dat:tabs.groups": {
          mode: "none",
          collapsed: {},
          overrides: {},
          manualGroups: [{ id: "grp_nav_old", name: "Old group", color: "blue" }],
          manualAssignments: { [tabKey(a.id)]: "grp_nav_old", [tabKey(c.id)]: "grp_nav_old" },
        },
      },
    },
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)

  await setNewNavigation(page, true)
  // The plain vertical sidebar seeds side tabs, which always group by hand.
  const tabs = page.locator('[data-component="navigation-tabs"]')
  const titles = tabs.locator("[data-titlebar-tab-title]")
  await expect(tabs.locator('[data-slot="tab-group-name"]')).toHaveText(["Old group"])
  await expect(titles.filter({ hasText: c.title })).toBeVisible()
  // Collapsing the group hides C, which moved into it, and leaves B, which did not.
  await tabs.locator('[data-group-key="group:grp_nav_old"]').getByRole("button").first().click()
  await expect(titles.filter({ hasText: c.title })).toHaveCount(0)
  await expect(titles.filter({ hasText: b.title })).toBeVisible()

  // The migrated store is the one the tabs write: reloading keeps it.
  await page.reload()
  await expectSessionTitle(page, a.title)
  await expect(tabs.locator('[data-slot="tab-group-name"]')).toHaveText(["Old group"])
})

test("German navigation settings switch to side tabs and the tab menu creates and ungroups a named group", async ({
  page,
}) => {
  await mockWorkspace(page, {
    name: "NavGermanTabs",
    sessions: dated,
    seed: { ...sessionsMode({ tabPosition: "top" }), locale: "de" },
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)

  const settings = await openSettings(page, "Präferenzen")
  const navigation = settings.getByRole("region", { name: "Navigation", exact: true })
  const position = navigation.locator('[data-action="settings-navigation-tab-position"]')
  await expect(navigation.getByRole("radio", { name: "Sitzungen", exact: true })).toBeChecked()
  await navigation.getByRole("group", { name: "Layout", exact: true }).getByText("Tabs", { exact: true }).click()
  await expect(navigation.getByRole("radio", { name: "Tabs", exact: true })).toBeChecked()
  await expect(position).toHaveText("Oben")
  await position.click()
  await page.getByRole("option", { name: "Seitlich", exact: true }).click()
  await settings.getByRole("button", { name: "Zurück zur App", exact: true }).click()

  const tabs = page.locator('[data-component="navigation-tabs"]')
  const tab = tabs.getByText(a.title, { exact: true })
  await expect(tabs).toHaveAttribute("data-position", "side")
  await tab.click({ button: "right" })
  await page.getByRole("menuitem", { name: "Zu Gruppe hinzufügen", exact: true }).press("ArrowRight")
  await page.getByRole("menuitem", { name: "Neue Gruppe…", exact: true }).click()

  const name = tabs.getByRole("textbox", { name: "Gruppenname", exact: true })
  await expect(name).toBeFocused()
  await expect(name).toHaveValue("Gruppe 1")
  await name.fill("Testgruppe")
  await name.press("Enter")
  const group = tabs.locator("[data-tab-group-header]").filter({ hasText: "Testgruppe" })
  await group.hover()
  await group.getByRole("button", { name: "Gruppenoptionen", exact: true }).click()
  await page.getByRole("menuitem", { name: "Gruppierung aufheben", exact: true }).click()
  await expect(group).toHaveCount(0)
  await expect(tab).toBeVisible()
})

test("Show limits the recent list, and All lifts the limit", async ({ page }) => {
  const sessions = Array.from({ length: 7 }, (_, index) => ({
    id: `ses_nav_show_${index}`,
    title: `Nav show ${index}`,
    created: Date.UTC(2026, 0, 10 - index),
  }))

  await mockWorkspace(page, {
    name: "NavShow",
    sessions,
    seed: {
      settings: {
        appearance: { tabLayout: "vertical" },
        navigation: { enabled: true, seeded: true, mode: "sessions", groupBy: "none", show: "5", rowsPerGroup: "3" },
      },
    },
  })
  await page.goto(sessionHref(sessions[0].id))
  await expectSessionTitle(page, sessions[0].title)
  const rows = page.locator('[data-component="navigation-list"] [data-slot="navigation-row"]')
  await expect(rows).toHaveCount(5)

  const settings = await openSettings(page, "Preferences")
  await expect(settings.locator('[data-action="settings-navigation-show"]')).toHaveText(/5/)
  await expect(settings.getByText(/Limit each group by count or by recent activity/)).toBeVisible()
  await expect(settings.getByText("Rows per group", { exact: true })).toHaveCount(0)
  await settings.locator('[data-action="settings-navigation-show"]').click()
  await page.getByRole("option", { name: "All", exact: true }).click()
  await settings.getByRole("button", { name: "Back to app", exact: true }).click()
  await expect(rows).toHaveCount(7)
})

test("the German session list applies each localized range", async ({ page }) => {
  const now = new Date("2026-02-01T00:00:00Z")

  const sessions = Array.from({ length: 32 }, (_, index) => {
    // Only four sessions were updated in the past seven days, and all were created earlier.
    const updated = Date.UTC(2026, 0, 31 - (index < 4 ? index : index + 4), 23)

    return {
      id: `ses_nav_range_${index}`,
      title: `Nav range ${index}`,
      time: { created: Date.UTC(2025, 11, 1), updated },
    }
  })

  await page.clock.setFixedTime(now)
  await mockWorkspace(page, {
    name: "NavListOptions",
    sessions,
    seed: { ...sessionsMode({ groupBy: "none", show: "5" }), locale: "de" },
  })
  await page.goto(sessionHref(sessions[0].id))
  const list = page.locator('[data-component="navigation-list"]')

  const titles = list
    .locator('[data-slot="navigation-row"]')
    .locator('[data-slot="tab-title"], [data-slot="navigation-row-title"]')

  const firstTitles = (count: number) => sessions.slice(0, count).map((session) => session.title)
  await expect(titles).toHaveText(firstTitles(5))
  await list.getByRole("button", { name: "Listenoptionen", exact: true }).click()

  await expect(page.getByRole("menuitem", { name: "Anzeigen", exact: true })).toBeVisible()
  await page
    .getByRole("menuitem")
    .filter({ has: page.getByText("Anzuzeigende Sitzungen", { exact: true }) })
    .press("ArrowRight")

  await expect(page.getByRole("menuitemradio", { name: "Die letzten 5", exact: true })).toHaveAttribute(
    "aria-checked",
    "true",
  )

  for (const [label, count] of [
    ["Die letzten 10", 10],
    ["Die letzten 30", 30],
    ["Aktiv in den letzten 7 Tagen", 4],
    ["Alle", 32],
    ["Die letzten 5", 5],
  ] as const) {
    const option = page.getByRole("menuitemradio", { name: label, exact: true })
    await option.click()
    await expect(option).toHaveAttribute("aria-checked", "true")
    await expect(titles).toHaveText(firstTitles(count))
  }
})

test("the German Show menu controls subagents, archived sessions, and the running shelf", async ({ page }) => {
  const child = { id: "ses_nav_show_child", title: "Working child", parentID: b.id }
  const archived = { ...c, time: { archived: Date.UTC(2026, 0, 5) } }

  await mockWorkspace(page, {
    name: "NavShowToggles",
    sessions: [a, b, child, archived],
    sessionStatus: { [b.id]: { type: "running" }, [child.id]: { type: "running" } },
    seed: { ...sessionsMode({ groupBy: "none", subagents: false, archived: false }), locale: "de" },
  })
  await page.goto(sessionHref(a.id))
  const list = page.locator('[data-component="navigation-list"]')
  const shelfAbove = list.locator('[data-slot="navigation-running-shelf"]:has(+ [data-slot="navigation-scroll"])')
  const shelfBelow = list.locator('[data-slot="navigation-scroll"] + [data-slot="navigation-running-shelf"]')

  await expect(shelfAbove.getByText(b.title, { exact: true })).toBeVisible()
  await expect(list.getByText(child.title, { exact: true })).toHaveCount(0)
  await expect(list.getByText(archived.title, { exact: true })).toHaveCount(0)
  await list.getByRole("button", { name: "Listenoptionen", exact: true }).click()
  await page.getByRole("menuitem", { name: "Anzeigen", exact: true }).press("ArrowRight")

  const subagents = page.getByRole("menuitemcheckbox", { name: "Unteragenten", exact: true })
  const archive = page.getByRole("menuitemcheckbox", { name: "Archiviert", exact: true })
  const working = page.getByRole("menuitemcheckbox", { name: "Laufende Sitzungen unten", exact: true })

  await expect(subagents).toHaveAttribute("aria-checked", "false")
  await subagents.click()
  await expect(subagents).toHaveAttribute("aria-checked", "true")
  await expect(shelfAbove.locator("[data-subagent]").getByText(child.title, { exact: true })).toBeVisible()

  await expect(archive).toHaveAttribute("aria-checked", "false")
  await archive.click()
  await expect(archive).toHaveAttribute("aria-checked", "true")
  await expect(list.locator('[data-section="archived"]').getByText(archived.title, { exact: true })).toBeVisible()

  await expect(working).toHaveAttribute("aria-checked", "false")
  await working.click()
  await expect(working).toHaveAttribute("aria-checked", "true")
  await expect(shelfBelow.getByText(b.title, { exact: true })).toBeVisible()
  await expect(shelfAbove).toHaveCount(0)
})

test("Sidebar grouping and search are available directly above the session list", async ({ page }) => {
  await mockWorkspace(page, { name: "NavHomeSearch", sessions: dated, seed: sessionsMode() })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)
  const list = page.locator('[data-component="navigation-list"]')
  await list.getByRole("button", { name: "Projects", exact: true }).click()
  await expect(list.locator('[data-section^="project:"]').getByText(b.title, { exact: true })).toBeVisible()

  await list.getByRole("button", { name: "Recent", exact: true }).click()
  await expect(list.locator('[data-section="main"]').getByText(b.title, { exact: true })).toBeVisible()

  await list.getByRole("button", { name: "Search sessions", exact: true }).click()
  const search = page.locator('[data-slot="home-session-search-field"] input')
  await expect(search).toBeFocused()
  // Home picks the project from the search field instead of its project column.
  await expect(
    page.locator('[data-component="home-session-search"]').getByRole("button", { name: "Projects", exact: true }),
  ).toBeVisible()
  await expect(page.locator('[data-component="home-project-row"]')).toHaveCount(0)
})

test("A pinned project moves to the top and stays accessible after its last session is archived", async ({ page }) => {
  const alpha = { id: "proj_pin_alpha", directory: "C:/OpenCode/PinAlpha", name: "Alpha" }
  const zulu = { id: "proj_pin_zulu", directory: "C:/OpenCode/PinZulu", name: "Zulu" }

  await mockWorkspace(page, {
    name: alpha.name,
    project: alpha,
    projects: [project(alpha), project(zulu)],
    sessions: [
      { ...dated[0], directory: alpha.directory, projectID: alpha.id },
      { ...dated[1], directory: zulu.directory, projectID: zulu.id },
    ],
    seed: { ...sessionsMode({ groupBy: "project" }), usedProjects: { local: [alpha.id, zulu.id] } },
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)

  const list = page.locator('[data-component="navigation-list"]')
  const headings = list.locator('[data-section^="project:"] [data-slot="navigation-section-header"]')
  const zuluHeader = headings.filter({ hasText: "Zulu" })
  await expect(headings).toHaveText([/Alpha/, /Zulu/])

  const handles = headings.locator('[data-slot="navigation-section-toggle"]')
  const alphaToggle = handles.filter({ hasText: "Alpha" })
  const zuluToggle = handles.filter({ hasText: "Zulu" })
  await zuluToggle.dragTo(alphaToggle, { targetPosition: { x: 30, y: 4 } })
  await expect(headings).toHaveText([/Zulu/, /Alpha/])
  await page.reload()
  await expect(headings).toHaveText([/Zulu/, /Alpha/])
  await zuluToggle.dragTo(alphaToggle, { targetPosition: { x: 30, y: 20 } })
  await expect(headings).toHaveText([/Alpha/, /Zulu/])

  await zuluHeader.click({ button: "right" })
  await page.getByRole("menuitem", { name: "Pin", exact: true }).click()
  await expect(headings).toHaveText([/Zulu/, /Alpha/])

  const sessionRow = list.locator('[data-slot="navigation-row"]').filter({ hasText: b.title })
  await sessionRow.hover()
  await sessionRow.getByRole("button", { name: "Archive", exact: true }).click()
  await expect(sessionRow).toHaveCount(0)
  await expect(headings).toHaveText([/Zulu/, /Alpha/])

  await page.reload()
  await expect(headings).toHaveText([/Zulu/, /Alpha/])
  await zuluHeader.click({ button: "right" })
  await page.getByRole("menuitem", { name: "Unpin", exact: true }).click()
  await expect(headings).toHaveText([/Alpha/])
})

test("Russian project cards apply their limit and keep working sessions visible", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" })
  await mockWorkspace(page, {
    name: "Панорама",
    sessions: [
      ...dated,
      ...Array.from({ length: 4 }, (_, index) => ({ id: `ses_nav_old_${index}`, title: `Старая сессия ${index + 1}` })),
    ],
    sessionStatus: { [b.id]: { type: "running" } },
    seed: { ...sessionsMode({ groupBy: "project", show: "5" }), locale: "ru" },
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)

  const list = page.locator('[data-component="navigation-list"]')
  const shelf = list.locator('[data-slot="navigation-running-shelf"]')
  const working = shelf.getByRole("button", { name: "В работе 1", exact: true })
  const project = list.getByRole("group", { name: "Панорама 7 сессий" })
  const toggle = project.getByRole("button", { name: "Панорама 7 сессий" })
  await expect(project.locator("[data-titlebar-tab-list]")).toHaveCSS("row-gap", "3px")
  await expect(working).toHaveCSS("height", "24px")
  await expect(shelf.locator('[data-working-card] [data-slot="navigation-row-title"]')).toHaveCSS("font-size", "13px")
  await expect(toggle).toHaveCSS("height", "34px")
  await expect(toggle.getByText("7", { exact: true })).toBeVisible()
  await expect(shelf.getByText(b.title, { exact: true })).toBeVisible()
  await expect(shelf.getByText("Панорама", { exact: true })).toBeVisible()
  await expect(project.locator('[data-slot="navigation-row"]')).toHaveCount(5)
  await working.press("Enter")
  await expect(working).toHaveAttribute("aria-expanded", "false")
  await expect(shelf.getByText(b.title, { exact: true })).toHaveCount(0)
  await expect(project.getByText(b.title, { exact: true })).toBeVisible()
  await working.press("Enter")
  await expect(shelf.getByText(b.title, { exact: true })).toBeVisible()

  await toggle.click()
  await expect(project.getByText(a.title, { exact: true })).toHaveCount(0)
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await toggle.click()
  await expect(project.locator('[data-slot="navigation-row"]')).toHaveCount(5)
  await project.getByRole("button", { name: "Показать ещё", exact: true }).click()
  await expect(project.locator('[data-slot="navigation-row"]')).toHaveCount(7)
  const filter = list.getByRole("button", { name: "Требуют ответа", exact: true })
  await filter.click()
  await expect(shelf.getByText(b.title, { exact: true })).toBeVisible()
  await expect(list.getByText("Нет чатов, требующих ответа", { exact: true })).toBeVisible()
  await filter.click()

  const settings = list.getByRole("button", { name: "Настройки", exact: true })
  const options = list.getByRole("button", { name: "Настройки списка", exact: true })
  await settings.hover()
  const shortcut = settings.locator('[data-component="keybind-v2"]')
  await expect(shortcut).toBeVisible()
  const hint = await shortcut.boundingBox()
  const menuButton = await options.boundingBox()
  expect(hint && menuButton && hint.x + hint.width <= menuButton.x).toBe(true)
  await options.click()
  await expect(page.getByRole("menuitem", { name: /Группировать по.*Проект/ })).toBeVisible()
  await page.getByRole("menuitem", { name: /Вид строк/ }).press("ArrowRight")
  await expect(page.getByRole("menuitemradio", { name: "Компактный", exact: true })).toBeVisible()
  await expect(page.getByRole("menuitemradio", { name: "Подробный", exact: true })).toBeVisible()
  await expect(page.getByRole("menuitemradio", { name: "Свой", exact: true })).toBeVisible()
  await page.getByRole("menuitemradio", { name: "Компактный", exact: true }).press("ArrowLeft")
  await page.locator('[data-action="navigation-view-sessions"]').press("ArrowRight")
  await page.getByRole("menuitemradio", { name: "10 последних", exact: true }).click()
  await expect(project.locator('[data-slot="navigation-row"]')).toHaveCount(7)
  await page.getByRole("menuitemradio", { name: "5 последних", exact: true }).click()
  await expect(project.locator('[data-slot="navigation-row"]')).toHaveCount(5)
})

test("keeps an idle session in Working while its background script runs", async ({ page }) => {
  const { directory, push } = await mockWorkspace(page, {
    name: "Background navigation",
    sessions: dated,
    seed: { ...sessionsMode({ groupBy: "project", show: "all" }), locale: "ru" },
  })

  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)

  const working = page.locator('[data-slot="navigation-running-shelf"]')
  const row = working.getByText(a.title, { exact: true })
  const job = { kind: "codemode", id: "job_nav_script", sessionID: a.id, time: { started: Date.now() } } as const
  await expect(row).toHaveCount(0)
  await push([
    {
      id: "evt_nav_script_started",
      created: job.time.started,
      location: { directory },
      type: "experimental.job.updated",
      data: { info: { ...job, status: "running" } },
    },
  ])
  await expect(row).toBeVisible()
  await expect(working.getByText(b.title, { exact: true })).toHaveCount(0)
  await push([
    {
      id: "evt_nav_script_completed",
      created: job.time.started + 1,
      location: { directory },
      type: "experimental.job.updated",
      data: { info: { ...job, status: "completed" } },
    },
  ])
  await expect(row).toHaveCount(0)
})

test("new chat folders start at the top and keep their dragged order after reload", async ({ page }) => {
  await mockWorkspace(page, {
    name: "NavFolders",
    sessions: dated,
    sessionStatus: { [b.id]: { type: "running" } },
    seed: { ...sessionsMode({ groupBy: "project" }), locale: "en" },
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)
  const list = page.locator('[data-component="navigation-list"]')
  const project = list.locator('[data-section^="project:"] [data-slot="navigation-section-header"]')
  const folders = list.locator('[data-section^="folder:"] [data-slot="navigation-section-label"]')

  for (const name of ["Alpha", "Beta", "Gamma"]) {
    await project.hover()
    const add = project.getByRole("button", { name: "Create chat folder" })
    await add.hover()

    if (name === "Alpha") await expect(page.getByRole("tooltip")).toHaveText("Create chat folder")
    await add.click()
    const field = page.getByRole("textbox", { name: "New chat folder" })
    await field.fill(name)
    await field.press("Enter")
    await expect(list.getByText(name, { exact: true })).toBeVisible()
  }

  await expect(folders).toHaveText(["Gamma", "Beta", "Alpha"])
  const active = list.locator('[data-section^="chats:"] [data-slot="navigation-row"]').filter({ hasText: b.title })
  await active.dragTo(list.getByText("Alpha", { exact: true }))
  const alpha = list.locator('[data-section^="folder:"]').filter({ hasText: "Alpha" })
  await expect(alpha.getByText(b.title, { exact: true })).toBeVisible()
  await expect(alpha.locator('[data-slot="navigation-section-toggle"]')).toHaveText("Alpha")
  await list.getByRole("button", { name: /^Alpha/ }).dragTo(list.getByRole("button", { name: /^Gamma/ }), {
    targetPosition: { x: 30, y: 4 },
  })
  await expect(folders).toHaveText(["Alpha", "Gamma", "Beta"])
  const beta = list.locator('[data-section^="folder:"]').filter({ hasText: "Beta" })
  const menu = beta.getByRole("button", { name: "Folder actions" })
  await beta.hover()
  await menu.click()
  await page.getByRole("menuitem", { name: "Pin", exact: true }).click()
  await expect(folders).toHaveText(["Beta", "Alpha", "Gamma"])
  await beta.hover()
  await menu.click()
  await page.getByRole("menuitem", { name: "Folder color" }).press("ArrowRight")
  await page.getByRole("menuitemradio", { name: "Blue" }).click()
  await alpha.getByRole("button", { name: "Alpha", exact: true }).click()
  await page.reload()
  await expect(folders).toHaveText(["Beta", "Alpha", "Gamma"])
  await expect(beta.locator('[data-group-color="blue"]')).toBeVisible()
  await expect(alpha.getByRole("button", { name: "Alpha", exact: true })).toHaveAttribute("aria-expanded", "false")
  await list.getByRole("button", { name: "Search folders and chats" }).click()
  const search = list.getByRole("searchbox")
  await search.fill("ALph")
  await expect(folders).toHaveText(["Alpha"])
  await expect(alpha.getByText(b.title, { exact: true })).toBeVisible()
  await search.press("Escape")
  await expect(alpha.getByRole("button", { name: "Alpha", exact: true })).toHaveAttribute("aria-expanded", "false")
  await alpha.getByText("Alpha", { exact: true }).hover()
  await expect(alpha.locator('[data-slot="navigation-header-actions"]')).toHaveCSS("opacity", "1")
  await alpha.getByRole("button", { name: "Create chat in folder" }).click()
  await expect(alpha.getByRole("button", { name: "Alpha", exact: true })).toHaveAttribute("aria-expanded", "true")
  await expect(page.locator('[data-component="composer-editor"]')).toBeFocused()
  await project.locator('[data-slot="navigation-section-toggle"]').click()
  await project.hover()
  await project.getByRole("button", { name: "Create chat in project root" }).click()
  await expect(project.locator('[data-slot="navigation-section-toggle"]')).toHaveAttribute("aria-expanded", "true")
  await expect(page.locator('[data-component="composer-editor"]')).toBeFocused()
})

test("the session menu starts a side chat that can be collapsed and reopened from the sidebar", async ({ page }) => {
  const generated = Promise.withResolvers<string>()
  await mockWorkspace(page, {
    name: "NavSideQuestion",
    sessions: dated,
    seed: { ...sessionsMode(), locale: "de" },
    generate: (input) => {
      generated.resolve(input.sessionID)

      return { text: "Side answer" }
    },
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)

  const list = page.locator('[data-component="navigation-list"]')
  const row = list.locator('[data-slot="navigation-row"]').filter({ hasText: b.title })
  await row.getByText(b.title, { exact: true }).click({ button: "right" })
  await page.getByRole("menuitem", { name: "Seitenchat starten", exact: true }).click()

  const question = page.getByRole("dialog", { name: "Im Seitenchat fragen" }).getByRole("textbox")
  await expect(question).toBeFocused()
  await question.fill("Which session is this?")
  await question.press("Enter")
  expect(await generated.promise).toBe(b.id)
  await expectSessionTitle(page, b.title)

  const child = list.getByRole("button", { name: "Which session is this?", exact: true })
  const disclosure = list.getByRole("button", { name: "Seitenchats", exact: true })
  const panel = page.locator('[data-slot="session-btw-panel"]')
  await expect(panel.getByText("Side answer", { exact: true })).toBeVisible()
  await expect(child).toBeVisible()
  await disclosure.click()
  await expect(disclosure).toHaveAttribute("aria-expanded", "false")
  await expect(child).toHaveCount(0)
  await expect(panel.getByText("Side answer", { exact: true })).toBeVisible()

  const other = list.locator('[data-slot="navigation-row"]').filter({ hasText: a.title })
  await other.getByText(a.title, { exact: true }).click()
  await expectSessionTitle(page, a.title)
  await disclosure.click()

  const options = async () => {
    await list.getByRole("button", { name: "Listenoptionen", exact: true }).click()
    await page.getByRole("menuitem", { name: "Anzeigen", exact: true }).press("ArrowRight")

    return page.getByRole("menuitemcheckbox", { name: "Seitenchats", exact: true })
  }

  const toggle = await options()
  await expect(toggle).toHaveAttribute("aria-checked", "true")
  await toggle.click()
  await expect(disclosure).toHaveCount(0)
  await page.reload()
  await expectSessionTitle(page, a.title)
  await expect(await options()).toHaveAttribute("aria-checked", "false")
  await toggle.click()
  await expect(child).toBeVisible()
  await page.keyboard.press("Escape")
  await page.keyboard.press("Escape")
  await expect(list.getByRole("img", { name: "Seitenchats: 1" })).toBeVisible()
  await disclosure.click()
  await expect(child).toHaveCount(0)
  await list.getByRole("button", { name: "Ordner und Chats durchsuchen" }).click()
  await list.getByRole("searchbox").fill("Which session")
  await expect(child).toBeVisible()
  await expect(list.getByText(a.title, { exact: true })).toHaveCount(0)
  await child.click()
  await expectSessionTitle(page, b.title)
  await expect(panel.getByText("Side answer", { exact: true })).toBeVisible()
})

test("looks up the PRs of another session without leaving the current draft", async ({ page }) => {
  const title = "A long session title that should stop before its pull request indicator"
  const bPR = "https://github.com/sidebar-fixture/repo/pull/42"
  const aPR = "https://github.com/sidebar-fixture/repo/pull/17"
  await page.route("https://api.github.com/repos/sidebar-fixture/repo/pulls/*", (route) => {
    const closed = route.request().url().endsWith("/17")

    return route.fulfill({
      json: { title: "PR metadata", state: closed ? "closed" : "open", draft: false, merged: closed },
    })
  })
  await mockWorkspace(page, {
    name: "NavPullRequests",
    sessions: dated.map((session) => (session.id === b.id ? { ...session, title } : session)),
    seed: { ...sessionsMode(), locale: "ru" },
    pageMessages: (sessionID) => ({
      items: [
        {
          id: "msg_sidebar_pr",
          type: "user",
          text: sessionID === b.id ? `PR: ${bPR} and ${bPR}/files` : `PR: ${aPR}`,
          time: { created: dated[0]!.created },
        },
      ],
    }),
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)

  const list = page.locator('[data-component="navigation-list"]')
  const row = list.locator('[data-slot="navigation-row"]').filter({ hasText: title })
  const editor = page.locator('[data-component="composer-editor"]')
  await editor.fill("Этот черновик остаётся в A")
  const rowTitle = row.getByText(title, { exact: true })
  await rowTitle.click({ button: "right" })
  const submenu = page.getByRole("menuitem", { name: "Пул-реквесты", exact: true })
  await submenu.press("ArrowRight")
  await expect(page.getByRole("menuitem", { name: /sidebar-fixture\/repo #42/ })).toHaveCount(1)
  await expect(page.getByRole("menuitem", { name: /sidebar-fixture\/repo #17/ })).toHaveCount(0)
  await page.keyboard.press("Escape")
  await page.keyboard.press("Escape")
  await expectSessionTitle(page, a.title)
  await expect(editor).toHaveText("Этот черновик остаётся в A")

  await editor.hover()
  const indicator = row.getByRole("button", { name: "Пул-реквесты", exact: true })
  await expect(indicator.getByRole("img", { name: "Открытый пул-реквест" })).toBeInViewport()
  await expect
    .poll(async () => {
      const titleBox = await rowTitle.boundingBox()
      const indicatorBox = await indicator.boundingBox()

      return !!titleBox && !!indicatorBox && titleBox.x + titleBox.width <= indicatorBox.x
    })
    .toBe(true)
  await expect(list.getByRole("img", { name: "Объединённый пул-реквест" })).toBeInViewport()
  await indicator.hover()
  const card = page.getByRole("region", { name: "Пул-реквесты", exact: true })
  await expect(card.getByRole("link")).toHaveCount(1)
  await expect(card.getByRole("link")).toHaveAttribute("href", bPR)
  await indicator.press("ArrowDown")
  await expect(card.getByRole("link")).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(card).toHaveCount(0)
  await expect(indicator).toBeFocused()
  await expect(editor).toHaveText("Этот черновик остаётся в A")
})

test("keeps split editors and their drafts separate, including when seven chats are open", async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 900 })
  const extra = Array.from({ length: 5 }, (_, index) => ({ id: `ses_split_${index}`, title: `Сессия ${index + 3}` }))
  const sessions = [a, b, ...extra]
  const sent: { sessionID: string; text: unknown }[] = []

  await mockWorkspace(page, {
    name: "Navigation Split",
    sessions,
    seed: { ...sessionsMode({ groupBy: "project" }), locale: "de" },
    pageMessages: (sessionID) => ({
      items: [{ id: `msg_${sessionID}`, type: "user", text: `Переписка ${sessionID}`, time: { created: 1 } }],
    }),
    onPrompt: ({ sessionID, body }) => void sent.push({ sessionID, text: body.text }),
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)

  const list = page.locator('[data-component="navigation-list"]')
  const editor = page.locator('[data-component="composer-editor"]')
  const strip = page.getByRole("group", { name: "Sitzungen in geteilter Ansicht" })
  const recipient = page.locator('[data-slot="composer-recipient"]')
  const select = (title: string) => strip.getByRole("button", { name: title, exact: true })

  const pane = (title: string) => page.getByRole("region", { name: title, exact: true })
  const paneEditor = (title: string) => pane(title).locator('[data-component="composer-editor"]')

  const openBeside = async (title: string) => {
    await list.locator('[data-section^="project:"]').getByText(title, { exact: true }).click({ button: "right" })
    await page.getByRole("menuitem", { name: "Nebeneinander öffnen", exact: true }).click()
    await expect(select(title)).toBeVisible()
  }

  await editor.fill("Черновик первого чата")
  await expect(recipient).toHaveCount(0)
  await openBeside(b.title)
  await expect(paneEditor(a.title)).toHaveText("Черновик первого чата")
  await expect(pane(a.title).locator('[data-slot="composer-recipient"]')).toHaveText(`Nachricht an: ${a.title}`)
  await expect(paneEditor(a.title)).toHaveAccessibleDescription(`Nachricht an: ${a.title}`)
  await expect(paneEditor(b.title)).toBeInViewport()
  await expect(pane(b.title).locator('[data-slot="composer-recipient"]')).toHaveText(`Nachricht an: ${b.title}`)
  await expect(paneEditor(b.title)).toHaveAccessibleDescription(`Nachricht an: ${b.title}`)
  await paneEditor(b.title).fill("Отправить во второй чат")
  await paneEditor(b.title).press("Enter")
  await expect.poll(() => sent).toEqual([{ sessionID: b.id, text: "Отправить во второй чат" }])
  await expect(paneEditor(a.title)).toHaveText("Черновик первого чата")
  await paneEditor(b.title).fill("Черновик второго чата")

  await openBeside(extra[0].title)
  await expect(paneEditor(extra[0].title)).toBeInViewport()
  const divider = page.getByRole("separator", { name: `Größe von „${a.title}“ ändern`, exact: true })
  const bounds = await divider.boundingBox()

  if (!bounds) throw new Error("Missing split divider")

  const widths = () =>
    Promise.all([a, b, extra[0]].map((chat) => pane(chat.title).evaluate((element) => element.clientWidth)))

  const before = await widths()
  const x = bounds.x + bounds.width / 2
  const y = bounds.y + bounds.height * 0.6

  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 64, y, { steps: 4 })
  await page.mouse.up()
  await expect.poll(widths).toEqual([before[0] + 64, before[1] - 64, before[2]])
  await expect(select(b.title)).toHaveAttribute("aria-pressed", "true")
  await divider.press("ArrowLeft")
  const resized = [before[0] + 48, before[1] - 48, before[2]]

  await expect.poll(widths).toEqual(resized)
  await page.setViewportSize({ width: 680, height: 800 })
  await expect(divider).toHaveCount(0)
  await page.setViewportSize({ width: 1800, height: 900 })
  await expect.poll(widths).toEqual(resized)

  await openBeside(extra[1].title)
  await select(extra[1].title).click()
  await expect(paneEditor(extra[1].title)).toBeInViewport()

  for (const chat of extra.slice(2, 4)) await openBeside(chat.title)
  await expect(strip.getByRole("button", { pressed: false }).and(strip.locator("button[aria-pressed]"))).toHaveCount(5)
  await openBeside(extra[4].title)

  await page.setViewportSize({ width: 680, height: 800 })
  await expect(editor).toHaveCount(1)

  for (const chat of [extra[4], a, b]) {
    await select(chat.title).click()
    await expect(paneEditor(chat.title)).toBeVisible()
    await expect(recipient).toHaveText(`Nachricht an: ${chat.title}`)
  }

  await expect(paneEditor(b.title)).toHaveText("Черновик второго чата")
  const closeActive = strip.getByRole("button", { name: `„${b.title}“ aus der geteilten Ansicht entfernen`, exact: true })

  await closeActive.press("Enter")
  await expect(select(b.title)).toHaveCount(0)
  await expect(select(extra[0].title)).toHaveAttribute("aria-pressed", "true")
  await expect(paneEditor(extra[0].title)).toBeEditable()
  await page.setViewportSize({ width: 1440, height: 900 })
  await openBeside(b.title)
  await select(b.title).click()
  await expect(paneEditor(b.title)).toHaveText("Черновик второго чата")

  await expect(paneEditor(a.title)).toHaveText("Черновик первого чата")
  await expect(strip.locator("button[aria-pressed]")).toHaveCount(7)
})

test("restores both split chats, their widths and drafts after reload", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await mockWorkspace(page, {
    name: "Restore Session Split",
    sessions: [a, b],
    seed: { ...sessionsMode({ groupBy: "project" }), locale: "ru" },
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)

  const list = page.locator('[data-component="navigation-list"]')
  await list.locator('[data-section^="project:"]').getByText(b.title, { exact: true }).click({ button: "right" })
  await page.getByRole("menuitem", { name: "Открыть рядом", exact: true }).click()

  const pane = (title: string) => page.getByRole("region", { name: title, exact: true })
  const editor = (title: string) => pane(title).locator('[data-component="composer-editor"]')


  const widths = () => Promise.all([
    pane(a.title).evaluate((element) => element.clientWidth),
    pane(b.title).evaluate((element) => element.clientWidth),
  ])


  const divider = page.getByRole("separator", { name: `Изменить ширину чата «${a.title}»` })
  const strip = page.getByRole("group", { name: "Сессии в разделённом виде" })

  await editor(a.title).fill("Черновик первого чата")
  await editor(b.title).fill("Черновик второго чата")
  const before = await widths()
  const restored = [before[0] + 48, before[1] - 48]
  await divider.press("Shift+ArrowRight")
  await expect.poll(widths).toEqual(restored)
  await expect(strip.getByRole("button", { name: b.title, pressed: true })).toBeVisible()

  await expect.poll(() => readSessionDraftText(page, a.id)).toBe("Черновик первого чата")
  await expect.poll(() => readSessionDraftText(page, b.id)).toBe("Черновик второго чата")
  await page.reload()
  await expect(editor(a.title)).toHaveText("Черновик первого чата")
  await expect(editor(b.title)).toHaveText("Черновик второго чата")
  await expect(strip.getByRole("button", { name: b.title, pressed: true })).toBeVisible()
  await expect.poll(widths).toEqual(restored)
})

test("keeps the side region local to each split chat even with sharing enabled", async ({ page }) => {
  const view = sessionsMode({ groupBy: "project" })
  await page.setViewportSize({ width: 1700, height: 900 })
  await mockWorkspace(page, {
    name: "Split side region",
    sessions: [a, b],
    seed: { settings: { ...view.settings, general: { sharedSidePanel: true } } },
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)

  const panel = (name: string) => page.getByRole("region", { name, exact: true })

  const toggle = (scope: Page | ReturnType<typeof panel>) =>
    scope.getByRole("button", { name: "Toggle review", exact: true })

  const side = (name: string) => panel(name).locator('[data-slot="session-side-panel-presence"]')

  await toggle(page).click()
  const list = page.locator('[data-component="navigation-list"]')
  await list.locator('[data-section^="project:"]').getByText(b.title, { exact: true }).click({ button: "right" })
  await page.getByRole("menuitem", { name: "Open beside", exact: true }).click()
  await expect(side(a.title)).toBeVisible()
  await expect(side(b.title)).toBeHidden()
  await toggle(panel(b.title)).click()
  await expect(side(b.title)).toBeVisible()
  await toggle(panel(a.title)).click()
  await expect(side(a.title)).toBeHidden()
  await expect(side(b.title)).toBeVisible()
  await panel(b.title).getByRole("textbox").fill("Still editable")
  await expect(panel(b.title).getByRole("textbox")).toHaveText("Still editable")
})

test("a side tool stays usable as three split chats narrow and widen", async ({ page }) => {
  await page.setViewportSize({ width: 1700, height: 900 })
  await mockWorkspace(page, {
    name: "Split dock",
    sessions: [a, b, c],
    seed: { ...sessionsMode({ groupBy: "project" }), locale: "ru" },
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)
  const toggle = "Переключить обзор"
  await page.getByRole("button", { name: toggle, exact: true }).click()
  await page.locator("#review-panel").getByRole("button", { name: /^Обзор/ }).click()
  const list = page.locator('[data-component="navigation-list"] [data-section^="project:"]')

  for (const chat of [b, c]) {
    await list.getByText(chat.title, { exact: true }).click({ button: "right" })
    await page.getByRole("menuitem", { name: "Открыть рядом", exact: true }).click()
  }

  const first = page.getByRole("region", { name: a.title, exact: true })
  const dock = first.locator("#review-panel")

  for (const width of [1700, 1300, 3100]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(first.locator("[data-pane-row]")).toHaveCSS("flex-direction", width === 3100 ? "row" : "column")
    await expect.poll(() => dock.evaluate((el) => el.clientWidth)).toBeGreaterThanOrEqual(320)
    await expect(dock.getByRole("tab", { name: /^Обзор/ })).toHaveAttribute("aria-selected", "true")
    await dock.getByRole("button", { name: toggle, exact: true }).click({ trial: true })
  }

  await dock.getByRole("button", { name: toggle, exact: true }).click()
  await expect(first.getByRole("button", { name: toggle, exact: true })).toHaveAttribute("aria-expanded", "false")
})

test("a cold split pane keeps its title and shows history when the slow request finishes", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.clock.install()
  await mockWorkspace(page, {
    name: "Slow Split",
    sessions: [a, b],
    seed: { ...sessionsMode({ groupBy: "project" }), tabs: [a.id], locale: "ru" },
    pageMessages: (sessionID) => ({
      items:
        sessionID === b.id
          ? [{ id: "msg_slow_split", type: "user", text: "История соседней сессии", time: { created: 1 } }]
          : [],
    }),
  })
  const metadata = await holdRoute(page, new RegExp(`/api/session/${b.id}(?:\\?|$)`), { method: "GET" })
  const history = await holdRoute(page, new RegExp(`/api/session/${b.id}/message(?:\\?|$)`), { method: "GET" })

  try {
    await page.goto(sessionHref(a.id))
    await expectSessionTitle(page, a.title)
    // The title can render before the composer takes its initial focus. Finish that handoff before opening the menu.
    const composer = page.locator('[data-component="composer-editor"]')
    await expect(composer).toBeFocused()

    const list = page.locator('[data-component="navigation-list"]')
    await list.locator(`[data-titlebar-tab-link][href="${sessionHref(b.id)}"]`).click({ button: "right" })
    const openBeside = page.getByRole("menuitem", { name: "Открыть рядом", exact: true })
    await expect(openBeside).toBeVisible()
    await openBeside.click()
    const pane = page.getByRole("region", { name: b.title, exact: true })

    await expect(pane.getByText("Загрузка сообщений…", { exact: true })).toBeVisible()
    await history.arrived
    await page.clock.fastForward(30_001)
    await expect(pane.getByText("Сервер слишком долго загружает сообщения.", { exact: true })).toBeVisible()
    await expect(pane.getByRole("button", { name: "Повторить", exact: true })).toBeVisible()
    await expect(
      page.getByRole("region", { name: a.title, exact: true }).locator('[data-component="composer-editor"]'),
    ).toBeEditable()
    history.release()
    await expect(pane.getByText("История соседней сессии", { exact: true })).toBeVisible()
  } finally {
    metadata.release()
    history.release()
  }
})

test("collapses nested subagents without closing their parent list", async ({ page }) => {
  await mockWorkspace(page, {
    name: "Nested Navigation Agents",
    sessions: [
      a,
      { ...b, parentID: a.id, created: Date.UTC(2026, 0, 2) },
      { ...c, parentID: b.id },
      { id: "ses_nav_d", title: "Nav D session", parentID: a.id, created: Date.UTC(2026, 0, 1) },
    ],
    seed: { ...sessionsMode({ subagents: true }), locale: "en" },
  })
  await page.goto(sessionHref(a.id))
  await expectSessionTitle(page, a.title)

  const list = page.locator('[data-component="navigation-list"]')
  const expand = list.getByRole("button", { name: "View all 1", exact: true })
  const collapse = "Show fewer agents"
  const order = list.getByText(/^Nav [ABCD] session$/).or(list.getByRole("button", { name: collapse, exact: true }))
  await list.getByRole("button", { name: "View all 2", exact: true }).click()
  await list.getByText(b.title, { exact: true }).click()
  await expectSessionTitle(page, b.title)
  await expect(expand).toBeVisible()
  await expand.click()
  await expect(order).toHaveText([a.title, collapse, b.title, collapse, c.title, "Nav D session"])
  await list
    .locator('[data-subagent] + [data-slot="navigation-subagent-more"]')
    .getByRole("button", { name: collapse, exact: true })
    .click()
  await expect(order).toHaveText([a.title, collapse, b.title, "Nav D session"])
  await expect(expand).toBeVisible()
})

for (const labels of [
  { locale: "ru", expand: "Показать все (6)", collapse: "Свернуть список агентов" },
  { locale: "en", expand: "View all 6", collapse: "Show fewer agents" },
  { locale: "de", expand: "Alle 6 anzeigen", collapse: "Weniger Agenten anzeigen" },
] as const) {
  test(`expands and collapses all subagents in the ${labels.locale} navigation`, async ({ page }) => {
    const children = Array.from({ length: 6 }, (_, index) => ({
      id: `ses_nav_finished_${index}`,
      title: `Agent ${index + 1}`,
      created: Date.UTC(2026, 0, 6 - index),
      parentID: a.id,
    }))

    await mockWorkspace(page, {
      name: "Navigation Agents",
      sessions: [a, ...children],
      seed: { ...sessionsMode({ subagents: true, show: "5" }), locale: labels.locale },
    })
    await page.goto(sessionHref(a.id))
    await expectSessionTitle(page, a.title)

    const list = page.locator('[data-component="navigation-list"]')
    const rows = list.getByText(/^Agent [1-6]$/)
    const expand = list.getByRole("button", { name: labels.expand, exact: true })
    const collapse = list.getByRole("button", { name: labels.collapse, exact: true, expanded: true })
    const order = list.getByText(a.title, { exact: true }).or(rows).or(collapse)

    await expect(page.getByRole("textbox")).toBeEditable()
    await expect(expand).toHaveAttribute("aria-expanded", "false")
    await expect(rows).toHaveCount(0)
    await expand.press("Enter")
    await expect(order).toHaveText([a.title, labels.collapse, ...children.map((child) => child.title)])
    await expect(expand).toHaveCount(0)
    await collapse.click()
    await expect(rows).toHaveCount(0)
    await expect(collapse).toHaveCount(0)
    await expect(expand).toHaveAttribute("aria-expanded", "false")
    await expectSessionTitle(page, a.title)
  })
}
