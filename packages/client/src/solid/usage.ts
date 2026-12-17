import { UsageLimits } from "@opencode/schema/usage-limits"
import { Option, Schema } from "effect"
import type { LocationRef, OpenCodeClient, SessionMessageAssistant, SessionMessageInfo } from "../promise"
import { missingEndpoint } from "./missing-endpoint"
import type { Data } from "./data"
import { runWithOwner } from "solid-js"

const decodeSnapshot = Schema.decodeUnknownOption(UsageLimits.Snapshot)

export function usageConnection(snapshot: UsageLimits.Snapshot, providerID: string, modelID?: string) {
  const routes = snapshot.activity.filter((row) => row.connection.providerID === providerID && row.connection.active)
  const matches = modelID ? routes.filter((row) => row.connection.modelIDs?.some((id) => id === modelID)) : routes
  const candidates = matches.length ? matches : routes.filter((row) => !row.connection.modelIDs)
  if (candidates.length === 1) return candidates[0]
}

export function usageReadings(snapshot: UsageLimits.Snapshot, row: UsageLimits.Activity, modelID?: string) {
  const shared = snapshot.pools
    .filter((pool) => pool.connections.includes(row.connection.id))
    .flatMap((pool) => pool.measurements)
  return [...row.measurements, ...shared].filter(
    (item) =>
      (!item.scope.modelID || item.scope.modelID === modelID) &&
      (!item.scope.family ||
        modelID
          ?.toLowerCase()
          .split(/[^a-z]+/)
          .includes(item.scope.family.toLowerCase())),
  )
}

// Reconciliation already picked one reading per window. A differing response header
// must not hide the official percentage, but the conflict still applies to routing.
export function displayableUsage(item: UsageLimits.Measurement) {
  return (
    item.state === "known" &&
    !item.error &&
    (!item.conflict || (item.source === "official" && item.resource === "quota" && item.unit === "percent"))
  )
}

export function usageIndicator(snapshot: UsageLimits.Snapshot, row: UsageLimits.Activity, modelID?: string) {
  const readings = usageReadings(snapshot, row, modelID)
  const failure = readings.find(
    (item) => item.resource === "access" && (item.blocked || item.error) && item.state !== "stale",
  )
  const quotas = readings.filter(
    (item) =>
      displayableUsage(item) &&
      item.remaining !== undefined &&
      item.source !== "local" &&
      item.source !== "estimate" &&
      ["percent", "requests", "tokens", "credits"].includes(item.unit),
  )
  const remote = quotas.filter((item) => item.source !== "manual")
  const quota = remote.find((item) => item.slot === "primary") ?? remote[0] ?? quotas[0]
  return { failure, quota, reset: failure ? (failure.retryAt ?? failure.resetsAt) : quota?.resetsAt }
}

type Listener = (snapshot: UsageLimits.Snapshot | null, failed: boolean) => void
const feeds = new WeakMap<Data, WeakMap<OpenCodeClient, Map<string, ReturnType<typeof feed>>>>()

export function reloadUsage(data: Data, client: OpenCodeClient, location: LocationRef) {
  if (location.workspaceID === undefined) void feeds.get(data)?.get(client)?.get(location.directory)?.load()
}

/** One local snapshot per connected server and directory, shared by mounted surfaces. */
export function watchUsage(data: Data, client: OpenCodeClient, location: LocationRef, listener: Listener) {
  if (location.workspaceID !== undefined) {
    listener(null, false)
    return () => {}
  }
  const clients = feeds.get(data) ?? new WeakMap<OpenCodeClient, Map<string, ReturnType<typeof feed>>>()
  feeds.set(data, clients)
  const streams = clients.get(client) ?? new Map<string, ReturnType<typeof feed>>()
  clients.set(client, streams)
  const current = streams.get(location.directory) ?? feed(data, client, location)
  streams.set(location.directory, current)
  current.listeners.add(listener)
  const cached = current.latest()
  if (cached !== undefined) listener(cached || null, cached === false)
  return () => {
    current.listeners.delete(listener)
    if (current.listeners.size) return
    current.stop()
    streams.delete(location.directory)
  }
}

function feed(data: Data, client: OpenCodeClient, location: LocationRef) {
  const listeners = new Set<Listener>()
  let latest: UsageLimits.Snapshot | null | false | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  const controller = new AbortController()
  let reading: "idle" | "active" | "queued" = "idle"
  function load() {
    if (controller.signal.aborted) return
    clearTimeout(timer)
    if (reading !== "idle") {
      reading = "queued"
      return
    }
    void read(false)
  }
  async function read(trailing: boolean) {
    reading = "active"
    const snapshot = await usageSnapshot(
      client,
      location,
      AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    ).catch(() => false as const)
    if (controller.signal.aborted) return
    // A burst of changes needs only one trailing read. During sustained
    // traffic keep publishing its results instead of starving every listener.
    const queued = pending()
    reading = "idle"
    if (queued && !trailing) return void read(true)
    latest = snapshot
    if (snapshot && !queued) {
      const times = snapshot.activity.flatMap((row) => [
        (row.requests[0] ?? Infinity) + 60000,
        ...row.measurements.flatMap((item) => [item.freshUntil, item.retryAt, item.resetsAt]),
      ])
      for (const pool of snapshot.pools)
        for (const item of pool.measurements) times.push(item.freshUntil, item.retryAt, item.resetsAt)
      for (const rule of snapshot.budgets ?? []) times.push(rule.resetAt)
      for (const rate of snapshot.tariffs ?? []) {
        times.push(rate.checkAt)
        if (!rate.peak && rate.changesAt) times.push(rate.changesAt - 3_600_000)
      }
      const next = times.reduce<number>(
        (min, time) => (time && time > snapshot.observedAt ? Math.min(time, min) : min),
        Infinity,
      )
      if (Number.isFinite(next)) timer = setTimeout(load, Math.min(2147483647, next - snapshot.observedAt))
    }
    listeners.forEach((fn) => fn(snapshot || null, snapshot === false))
    if (queued) load()
  }
  function pending() {
    return reading === "queued"
  }
  // The emitter otherwise binds every listener to the first consumer's Solid owner.
  // This feed must survive until its last consumer leaves.
  const off = runWithOwner(null, () =>
    (
      [
        "server.connected",
        "provider.updated",
        "model.updated",
        "integration.updated",
        "credential.updated",
        "credential.switched",
        "usage.updated",
        "session.deleted",
      ] as const
    ).map((type) =>
      data.on(type, (event) => {
        if (
          event.location &&
          (event.location.directory !== location.directory ||
            ("workspaceID" in event.location && event.location.workspaceID !== undefined))
        )
          return
        void load()
      }),
    ),
  )
  load()
  return {
    listeners,
    load,
    latest: () => latest,
    stop() {
      clearTimeout(timer)
      controller.abort()
      off?.forEach((fn) => fn())
    },
  }
}

/** Read through the caller's current client only. An older server may lack the experimental endpoint. */
export async function usageSnapshot(
  client: OpenCodeClient,
  location: LocationRef,
  signal: AbortSignal,
  refresh?: UsageLimits.Refresh,
) {
  // The public Location query only supports implicit-local placement. Do not silently drop a workspace.
  if (location.workspaceID !== undefined) return null
  const usage = client.experimental.usage
  const request = refresh
    ? usage.refresh({ ...refresh, location }, { signal })
    : usage.snapshot({ location }, { signal })
  const response = await request.catch((error: unknown) => {
    if (missingEndpoint(error)) return null
    throw error
  })
  signal.throwIfAborted()
  if (!response?.data || response.location?.directory !== location.directory || "workspaceID" in response.location)
    return null
  return Option.getOrNull(decodeSnapshot(response.data))
}

/**
 * The assistant step whose tokens fill the context window now: the latest one after the last completed
 * compaction and before the revert boundary. Every client shows context usage from this step, so the TUI
 * and the desktop app agree on it.
 */
export function lastAssistantWithUsage(messages: ReadonlyArray<SessionMessageInfo>, boundary?: string) {
  const boundaryIndex = boundary ? messages.findIndex((message) => message.id === boundary) : -1

  if (boundary && boundaryIndex === -1) return undefined
  const end = boundaryIndex === -1 ? messages.length : boundaryIndex

  const compactionIndex = messages.findLastIndex(
    (message, index) => message.type === "compaction" && message.status === "completed" && index < end,
  )

  return messages.findLast(
    (message, index): message is SessionMessageAssistant & { tokens: NonNullable<SessionMessageAssistant["tokens"]> } =>
      message.type === "assistant" && message.tokens !== undefined && index > compactionIndex && index < end,
  )
}
