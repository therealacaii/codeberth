import {
  effectiveGroupBy,
  navigationKey,
  SUBAGENT_LIMIT,
  type DraftRow,
  type FamilyRequest,
  type ListView,
  type NavDraft,
  type NavigationKey,
  type NavigationSettings,
  type NavSession,
  type Row,
  type Section,
  type SectionHeading,
  type SectionKind,
  type SessionRow,
  type ShowCount,
  type Status,
  type ViewInput,
} from "./model"

/**
 * Where every session appears: drafts first, then Pinned, your groups, the grouped list, the Running shelf and
 * Archived, each newest activity first. With Subagents off, children never show and their root carries their
 * requests; with it on, they nest under it. Show limits the ungrouped list, or each headed
 * group when grouped; rows that need you, the selected row and the parents they nest under always show.
 */
export function navigationView(input: ViewInput, settings: NavigationSettings): ListView {
  const sessions = new Map(input.sessions.map((session) => [session.key, session]))

  const request = familyRequests(input.sessions, settings.subagents)

  const parentOf = (session: NavSession) =>
    session.parentID === undefined ? undefined : navigationKey(session.server, session.parentID)

  const needsYou = (session: NavSession) => request.has(session.key)

  const hidden = (session: NavSession) => input.hiddenUntilReply?.[session.key] !== undefined

  const active = (session: NavSession) => needsYou(session) || (!session.archived && !hidden(session))

  const status = (session: NavSession): Status => request.get(session.key)?.kind ?? session.status

  const listed = (session: NavSession) => settings.subagents || parentOf(session) === undefined

  const shown = input.sessions.filter(
    (session) =>
      listed(session) &&
      (input.requestsOnly ? needsYou(session) : session.key === input.selected || active(session) || settings.archived),
  )

  const pins = new Set(input.pins)

  const zoneOf = (session: NavSession): Zone => {
    if (pins.has(session.key) && (active(session) || session.key === input.selected)) return "pinned"

    if (!active(session) && settings.archived) return "archived"

    return "active"
  }

  const zones = new Map(shown.map((session) => [session.key, zoneOf(session)]))

  const attached = (session: NavSession) => {
    const parent = parentOf(session)

    if (parent === undefined) return false

    const parentZone = zones.get(parent)

    const own = zones.get(session.key)

    if (parentZone === undefined || own === "pinned") return false

    return (parentZone === "archived") === (own === "archived")
  }

  const children = Map.groupBy(shown.filter(attached), (session) => parentOf(session))

  const compare = recent

  const open = new Set(input.open)

  const running = runningDescendants(input.sessions)

  const row = (session: NavSession, depth: number): SessionRow => ({
    kind: "session",
    key: session.key,
    session,
    status: status(session),
    request: request.get(session.key),
    depth,
    pinned: pins.has(session.key),
    open: open.has(session.key),
    selected: input.selected === session.key,
    group: input.groups.groups.find((group) => group.id === input.groups.membership[session.key]),
    surfaced: needsYou(session) && (session.archived || hidden(session)),
    archived: zones.get(session.key) === "archived",
    runningChildren: running.get(session.key),
  })

  // A subagent must show while it, or one below it, needs you or is selected, so the way down to it stays.
  const mustShow = (session: NavSession): boolean =>
    needsYou(session) || session.key === input.selected || (children.get(session.key) ?? []).some(mustShow)

  // Subagents list while they or one below them run, besides those that must show.
  const listedBelow = (session: NavSession) =>
    mustShow(session) || status(session) === "working" || running.has(session.key)

  const flatten = (session: NavSession, depth: number): Entry[] => {
    const own = { row: row(session, depth), parent: depth > 0 ? parentOf(session) : undefined }

    const all = (children.get(session.key) ?? []).toSorted(compare)

    const limited = capChildren(all.filter(listedBelow), mustShow)
    const expandable = limited.length < all.length
    const expanded = expandable && (input.expandedSubagents?.has(session.key) ?? false)

    const below = (expanded ? all : limited).flatMap((child) => flatten(child, depth + 1))
    const rows = [own, ...below]

    if (!expandable) return rows

    const target = expanded ? own.row : (below.at(-1)?.row ?? own.row)

    if (target.kind === "session") {
      const more = { parent: session.key, count: all.length, depth: depth + 1, expanded }
      target.more = [...(target.more ?? []), more]
    }

    return rows
  }

  const entries = (list: NavSession[], order = compare) =>
    list.toSorted(order).flatMap((session) => flatten(session, 0))

  const tops = shown.filter((session) => !attached(session))

  const placed = tops.filter((session) => zones.get(session.key) === "active")

  const projectGrouping = settings.groupBy === "project"

  const working =
    settings.runningAtBottom || settings.groupBy !== "status" || input.requestsOnly
      ? input.sessions.filter(
          (session) =>
            session.parentID === undefined && !session.archived && !hidden(session) && staysInWork(status(session)),
        )
      : []

  const shelf = new Set(working.map((session) => session.key))

  const pinned = input.pins.flatMap((key) => {
    const session = sessions.get(key)

    return session !== undefined && zones.get(key) === "pinned" ? [session] : []
  })

  const archived = tops.filter((session) => zones.get(session.key) === "archived").toSorted(recent)

  const drafts = (input.requestsOnly ? [] : input.drafts)
    .toSorted((a, b) => b.updated - a.updated)
    .map(
      (draft): Entry => ({
        row: draftRow(draft, open.has(draft.key), input.selected === draft.key),
        parent: undefined,
      }),
    )

  const unshelved = placed.filter((session) => !shelf.has(session.key))

  const groupIDs = new Set(input.groups.groups.map((group) => group.id))

  const groupOf = (session: NavSession) => {
    const id = input.groups.membership[session.key]

    return id !== undefined && groupIDs.has(id) ? id : undefined
  }

  const grouped = [
    ...input.groups.groups.map((group) =>
      spec(
        `group:${group.id}`,
        "group",
        { type: "group", group },
        entries(unshelved.filter((session) => groupOf(session) === group.id)),
      ),
    ),
    ...groupedSpecs(
      projectGrouping
        ? tops.filter((session) => zones.get(session.key) !== "archived")
        : unshelved.filter((session) => groupOf(session) === undefined),
      input,
      settings,
      request,
      entries,
    ),
  ]

  const workingSection = spec("working", "working", { type: "running" }, entries(working, started))

  const specs: Spec[] = [
    ...(!settings.runningAtBottom ? [workingSection] : []),
    spec("drafts", "drafts", undefined, drafts),
    spec(
      "pinned",
      "pinned",
      { type: "pinned" },
      pinned.flatMap((session) => flatten(session, 0)),
    ),
    ...grouped,
    ...(settings.runningAtBottom ? [workingSection] : []),
    spec(
      "archived",
      "archived",
      { type: "archived" },
      archived.flatMap((session) => flatten(session, 0)),
    ),
  ]

  const sections = specs.flatMap((item) =>
    item.entries.length > 0 ||
    (!input.requestsOnly &&
      (item.heading?.type === "group" ||
        item.heading?.type === "folder" ||
        pinnedProject(item.heading) ||
        (item.heading?.type === "project" && input.folders?.some((folder) => `project:${folder.project}` === item.id))))
      ? [finish(item, input, settings)]
      : [],
  )

  const base = input.sessions.filter((session) => listed(session) && (active(session) || settings.archived))

  return {
    sections,
    order: [...new Set(sections.flatMap((section) => section.rows.map((item) => item.key)))],
    empty: input.requestsOnly
      ? sections.every((section) => section.kind === "working")
      : base.length === 0 &&
        input.drafts.length === 0 &&
        !sections.some((section) => pinnedProject(section.heading) || section.heading?.type === "folder"),
  }
}

/** The newest `SUBAGENT_LIMIT` children, and any that must show, in their order. */
function capChildren(children: NavSession[], must: (child: NavSession) => boolean) {
  if (children.length <= SUBAGENT_LIMIT) return children

  const forced = children.filter(must)

  const rest = children.filter((child) => !must(child)).slice(0, Math.max(0, SUBAGENT_LIMIT - forced.length))

  return children.filter((child) => forced.includes(child) || rest.includes(child))
}

/** Running sessions below each session, at any depth. Sessions with none are left out. */
export function runningDescendants(sessions: NavSession[]) {
  const byKey = new Map(sessions.map((session) => [session.key, session]))

  const counts = new Map<NavigationKey, number>()

  const climb = (session: NavSession, seen: Set<NavigationKey>) => {
    if (session.parentID === undefined) return

    const parent = navigationKey(session.server, session.parentID)

    if (seen.has(parent)) return
    seen.add(parent)
    counts.set(parent, (counts.get(parent) ?? 0) + 1)

    const next = byKey.get(parent)

    if (next) climb(next, seen)
  }

  sessions
    .filter((session) => session.status === "working" && session.parentID !== undefined)
    .forEach((session) => climb(session, new Set([session.key])))

  return counts
}

/** How many rows Show more adds to the list or to a headed group. */
export function moreStep(show: ShowCount) {
  if (show === "5" || show === "30") return Number(show)

  return 10
}

/**
 * The request each session's row shows. A session's own request always counts; with Subagents off, a root also takes
 * the oldest request waiting anywhere below it, as the Inbox puts a family's requests on its root.
 */
export function familyRequests(sessions: NavSession[], subagents: boolean) {
  const own = (session: NavSession): FamilyRequest[] =>
    (session.status === "approval" || session.status === "question") && session.requestSince !== undefined
      ? [{ key: session.key, kind: session.status, since: session.requestSince }]
      : []

  const children = Map.groupBy(
    sessions.filter((session) => session.parentID !== undefined),
    (session) => navigationKey(session.server, session.parentID ?? ""),
  )

  const below = (session: NavSession, seen: Set<NavigationKey>): FamilyRequest[] =>
    (children.get(session.key) ?? [])
      .filter((child) => !seen.has(child.key))
      .flatMap((child) => [...own(child), ...below(child, new Set([...seen, child.key]))])

  return new Map(
    sessions.flatMap((session) => {
      const found = [
        ...own(session),
        ...(subagents || session.parentID !== undefined ? [] : below(session, new Set([session.key]))),
      ]

      const oldest = found.toSorted((a, b) => a.since - b.since)[0]

      return oldest ? [[session.key, oldest] as const] : []
    }),
  )
}

const WEEK = 7 * 24 * 60 * 60 * 1000

type Zone = "pinned" | "archived" | "active"

type Entry = { row: Row; parent: NavigationKey | undefined }

type Spec = { id: string; kind: SectionKind; heading: SectionHeading | undefined; entries: Entry[]; total?: number }

type Bucket = { id: string; heading: SectionHeading; rank: number; name: string }

const pinnedProject = (heading: SectionHeading | undefined) => heading?.type === "project" && heading.pinned

type Order = (a: NavSession, b: NavSession) => number

const spec = (id: string, kind: SectionKind, heading: SectionHeading | undefined, entries: Entry[]): Spec => ({
  id,
  kind,
  heading,
  entries,
})

const draftRow = (draft: NavDraft, open: boolean, selected: boolean): DraftRow => ({
  kind: "draft",
  key: draft.key,
  draft,
  open,
  selected,
})

const showLimit = (show: ShowCount) => (show === "week" || show === "all" ? Infinity : Number(show))

const showSince = (show: ShowCount, now: number) => (show === "week" ? now - WEEK : -Infinity)

const byKey: Order = (a, b) => {
  if (a.key === b.key) return 0

  return a.key < b.key ? -1 : 1
}

const recent: Order = (a, b) => b.activity - a.activity || byKey(a, b)

const started: Order = (a, b) =>
  (a.runSince ?? Number.MAX_SAFE_INTEGER) - (b.runSince ?? Number.MAX_SAFE_INTEGER) || recent(a, b)

function staysInWork(status: Status) {
  return status === "working" || status === "unread" || status === "failed"
}

const compareNames = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })

function groupedSpecs(
  sessions: NavSession[],
  input: ViewInput,
  settings: NavigationSettings,
  request: Map<NavigationKey, FamilyRequest>,
  entries: (sessions: NavSession[], order?: Order) => Entry[],
): Spec[] {
  const groupBy = effectiveGroupBy(settings.groupBy, input.servers.length)

  if (groupBy === "none") return [spec("main", "main", undefined, entries(sessions))]

  if (groupBy === "status") {
    const sectionOf = (session: NavSession) => {
      if (request.has(session.key)) return "attention"

      if (staysInWork(session.status)) return "running"

      return "recent"
    }

    const waiting: Order = (a, b) => (request.get(a.key)?.since ?? 0) - (request.get(b.key)?.since ?? 0) || byKey(a, b)

    const orders = { attention: waiting, running: started, recent: undefined }

    return (["attention", "running", "recent"] as const).map((status) =>
      spec(
        `status:${status}`,
        "group",
        { type: "status", status },
        entries(
          sessions.filter((session) => sectionOf(session) === status),
          orders[status],
        ),
      ),
    )
  }

  const bucketOf = bucketer(input, groupBy)

  const tagged = sessions.map((session) => ({ session, bucket: bucketOf(session) }))
  const grouped = Map.groupBy(tagged, (item) => item.bucket.id)
  const foldersByProject = Map.groupBy(input.folders ?? [], (folder) => folder.project)

  const projectPins = input.projectPins

  const pinned =
    groupBy === "project" && projectPins?.size
      ? input.projects.flatMap((project) => {
          if (project.closed || !projectPins.has(navigationKey(project.server, project.id))) return []

          return [projectBucket(project.server, project.id, project.name, true)]
        })
      : []

  const byID = new Map(pinned.map((bucket) => [bucket.id, bucket]))

  if (groupBy === "project" && input.folders?.length && !input.requestsOnly) {
    for (const project of input.projects) {
      const key = navigationKey(project.server, project.id)

      if (project.closed || !foldersByProject.has(key)) continue
      const bucket = projectBucket(project.server, project.id, project.name, !!projectPins?.has(key))

      byID.set(bucket.id, bucket)
    }
  }

  tagged.forEach(({ bucket }) => byID.set(bucket.id, bucket))

  const position = (id: string) => input.projectOrder?.get(id) ?? Number.MAX_SAFE_INTEGER

  const buckets = [...byID.values()].toSorted(
    (a, b) => a.rank - b.rank || position(a.id) - position(b.id) || compareNames(a.name, b.name),
  )

  return buckets.flatMap((bucket) => {
    const list = grouped.get(bucket.id)?.map((item) => item.session) ?? []
    const heading = bucket.heading

    if (heading.type !== "project" || !heading.projectID || input.requestsOnly || !input.folders?.length)
      return [spec(bucket.id, "group", heading, entries(list))]

    const projectID = heading.projectID
    const folders = foldersByProject.get(navigationKey(heading.server, projectID)) ?? []

    if (!folders.length || input.view.collapsed[bucket.id]) return [spec(bucket.id, "group", heading, entries(list))]

    const members = new Map(folders.flatMap((folder) => folder.members.map((id) => [id, folder.id] as const)))
    const byFolder = Map.groupBy(list, (session) => members.get(session.id))
    const root = entries(byFolder.get(undefined) ?? [])

    // Keep keyboard traversal and pagination in the same order as the visible rows.
    return [
      { ...spec(bucket.id, "group", heading, []), total: list.length },
      ...folders.map((folder) => {
        const rows = entries(
          (byFolder.get(folder.id) ?? []).filter((s) => !s.archived || s.status === "approval" || s.status === "question"),
        )

        const states = new Set(rows.map(({ row }) => (row.kind === "session" ? row.status : "idle")))

        const status =
          (["approval", "question", "working", "unread", "failed"] as const).find((state) => states.has(state)) ??
          "idle"

        return spec(
          `folder:${folder.id}`,
          "group",
          { type: "folder", folder, server: heading.server, projectID, status },
          rows,
        )
      }),
      ...(root.length ? [spec(`chats:${bucket.id}`, "group", { ...heading, continuation: bucket.id }, root)] : []),
    ]
  })
}

function bucketer(input: ViewInput, groupBy: "project" | "server"): (session: NavSession) => Bucket {
  if (groupBy === "server")
    return (session) => {
      const index = input.servers.findIndex((server) => server.key === session.server)

      const name = input.servers[index]?.name ?? session.server

      return {
        id: `server:${session.server}`,
        heading: { type: "server", server: session.server, name },
        rank: index === -1 ? input.servers.length : index,
        name,
      }
    }

  return (session) => {
    if (session.projectID === undefined)
      return {
        id: "project:none",
        heading: { type: "project", server: session.server, projectID: undefined, name: "" },
        rank: 1,
        name: "",
      }

    const name =
      input.projects.find((project) => project.server === session.server && project.id === session.projectID)?.name ??
      session.projectID

    return projectBucket(
      session.server,
      session.projectID,
      name,
      input.projectPins?.has(navigationKey(session.server, session.projectID)) ?? false,
    )
  }
}

function projectBucket(server: NavSession["server"], projectID: string, name: string, pinned: boolean): Bucket {
  return {
    id: `project:${navigationKey(server, projectID)}`,
    heading: { type: "project", server, projectID, name, pinned: pinned || undefined },
    rank: pinned ? -1 : 0,
    name,
  }
}

function finish(item: Spec, input: ViewInput, settings: NavigationSettings): Section {
  const collapsible = item.heading !== undefined && !(item.heading.type === "project" && item.heading.continuation)

  const collapsed = collapsible && input.view.collapsed[item.id] === true

  const hideSelected =
    item.heading?.type === "project" ||
    item.heading?.type === "running" ||
    (item.heading?.type === "status" && item.heading.status === "running")

  const rows = collapsed
    ? item.entries.flatMap((entry) =>
        (entry.row.selected && !hideSelected) ||
        (item.heading?.type === "folder" && entry.row.kind === "session" && entry.row.request)
          ? [entry.row]
          : [],
      )
    : limited(item, input, settings)

  const rendered = new Set<string>(rows.map((row) => row.key))

  const hidden = item.entries.map((entry) => entry.row).filter((row) => !rendered.has(row.key))

  return {
    id: item.id,
    kind: item.kind,
    heading: item.heading,
    collapsible,
    collapsed,
    rows,
    total: item.total ?? item.entries.length,
    more: collapsed ? 0 : hidden.length,
    hiddenMark: collapsed ? hiddenMark(hidden) : undefined,
  }
}

/** The rows the limit allows, plus every row that needs you or is selected, each with the parents it nests under. */
function limited(item: Spec, input: ViewInput, settings: NavigationSettings) {
  const limit = sectionLimit(item, input, settings)

  if (limit === undefined) return item.entries.map((entry) => entry.row)

  const fresh = (row: Row) => row.kind === "draft" || row.session.activity >= limit.since

  const parents = new Map<string, NavigationKey | undefined>(item.entries.map((entry) => [entry.row.key, entry.parent]))

  const lineage = (key: string): string[] => {
    const parent = parents.get(key)

    return parent === undefined || !parents.has(parent) ? [key] : [key, ...lineage(parent)]
  }

  const keep = new Set(
    item.entries.flatMap((entry, index) =>
      (index < limit.count && fresh(entry.row)) || forced(entry.row) ? lineage(entry.row.key) : [],
    ),
  )

  // An inline expansion overrides the section limit for that parent's displayed subtree.
  const expanded = new Set<NavigationKey>()

  for (const entry of item.entries) {
    if (entry.parent && expanded.has(entry.parent)) {
      keep.add(entry.row.key)

      if (entry.row.kind === "session") expanded.add(entry.row.key)
    }

    if (entry.row.kind === "session" && keep.has(entry.row.key) && input.expandedSubagents?.has(entry.row.key)) {
      expanded.add(entry.row.key)
    }
  }

  return item.entries.filter((entry) => keep.has(entry.row.key)).map((entry) => entry.row)
}

function sectionLimit(item: Spec, input: ViewInput, settings: NavigationSettings) {
  const key = item.heading?.type === "project" ? item.heading.continuation ?? item.id : item.id
  const extra = input.view.expanded[key] ?? 0

  if (item.heading?.type === "status" && item.heading.status === "running") return undefined

  if (item.kind !== "group" && item.kind !== "main") return undefined

  return {
    count: showLimit(settings.show) + extra,
    since: extra > 0 ? -Infinity : showSince(settings.show, input.now),
  }
}

function forced(row: Row) {
  return row.selected || (row.kind === "session" && row.request !== undefined)
}

function hiddenMark(rows: Row[]): Section["hiddenMark"] {
  const sessions = rows.flatMap((row) => (row.kind === "session" ? [row] : []))

  if (sessions.some((row) => row.request !== undefined)) return "attention"

  if (sessions.some((row) => row.status === "unread" || row.status === "failed")) return "unread"

  return undefined
}
