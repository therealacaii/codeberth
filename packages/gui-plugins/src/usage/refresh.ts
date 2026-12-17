import { createKeyed, usePlugin, type MountedSession } from "@opencode/plugin/gui"
import { reloadUsage, usageSnapshot } from "@opencode/client/solid"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { createSignal, onCleanup, untrack } from "solid-js"
import { allowed, compatible, plan, transition, type Event, type State } from "./refresh-machine"
import type Usage from "./index"

type Source = Pick<MountedSession["server"], "data" | "client"> & { location: NonNullable<MountedSession["location"]> }

export function createRefresh(
  source: Source,
  latest: () => UsageLimits.Snapshot | null | undefined,
  signal: AbortSignal,
  visible: () => boolean,
) {
  const ctx = usePlugin<typeof Usage>()
  const [state, setState] = createSignal<State>({ status: "idle", attempt: 0, failed: false })
  const [wake, resume] = createSignal(0)
  const ready = () => visible() && navigator.onLine && !document.hidden
  const reload = () => reloadUsage(source.data, source.client, source.location)

  const canRefresh = () => {
    const snapshot = latest()

    return !!snapshot?.activity.length && compatible(snapshot) && snapshot.privacy?.remote !== false
  }

  function dispatch(event: Event) {
    const previous = untrack(state)
    const next = transition(previous, event)

    if (previous === next) return

    setState(next)

    if (next.status !== "loading" || (previous.status === "loading" && previous.attempt === next.attempt)) return

    void run(next)
  }

  async function run(work: Extract<State, { status: "loading" }>) {
    const deadline = Math.max(60_000, (latest()?.privacy?.polling?.timeoutMs ?? 0) * 2 + 5_000)
    const timeout = AbortSignal.any([signal, AbortSignal.timeout(Math.min(2_147_483_647, deadline))])
    const request = work.active
    const ids = request.ids.length ? request.ids : [undefined]
    let failed = false

    for (const connectionID of ids) {
      if (!canRefresh()) break

      if (!request.manual && (!ready() || ctx.stores.updates.value.minutes === -1)) break

      const value = await usageSnapshot(source.client, source.location, timeout, {
        manual: request.manual,
        connectionID,
      }).catch(() => null)

      if (signal.aborted) return

      if (!value) failed = true

      if (timeout.aborted || (value && !compatible(value))) break
    }

    dispatch({ type: "settled", attempt: work.attempt, failed })
    reload()
  }

  function sync() {
    dispatch({ type: "pause" })
    resume((value) => value + 1)

    if (ready()) reload()
  }

  document.addEventListener("visibilitychange", sync, { signal })
  window.addEventListener("online", sync, { signal })
  window.addEventListener("offline", sync, { signal })
  window.addEventListener("pageshow", sync, { signal })
  onCleanup(() => dispatch({ type: "dispose" }))

  createKeyed(
    () => {
      const minutes = ctx.stores.updates.value.minutes

      return {
        minutes,
        wake: wake(),
        enabled: canRefresh() && minutes !== -1 && ready(),
        polling: JSON.stringify(latest()?.privacy?.polling),
      }
    },
    (mode) => {
      dispatch({ type: "pause" })

      if (!mode.enabled) return

      const checked = new Map<string, number>()

      const request = (ids: readonly string[], time: number) => {
        if (!ready()) return

        for (const id of ids) checked.set(id, time)

        const all =
          ids.length > 1 &&
          latest()?.activity.every((row) => row.refreshAt === undefined || ids.includes(row.connection.id))

        dispatch({ type: "refresh", request: { ids: all ? [] : ids, manual: false } })
      }

      if (mode.minutes > 0) {
        const check = () => {
          const current = latest()

          if (!current || !ready()) return

          const eligible = current.activity.filter(
            (row) =>
              allowed(current.privacy, row.connection) &&
              (row.refreshAt !== undefined ||
                row.measurements.some((item) => item.source === "official" || item.source === "custom")),
          )

          if (!eligible.length) return

          for (const row of eligible) checked.set(row.connection.id, current.observedAt)

          request([], current.observedAt)
        }

        check()
        const timer = setInterval(check, mode.minutes * 60000)

        onCleanup(() => clearInterval(timer))
      }

      createKeyed(latest, (snapshot) => {
        const next = plan(snapshot, checked, mode.minutes === -2)

        for (const row of snapshot.activity) {
          if (row.refreshAt && row.refreshAt > snapshot.observedAt && !checked.has(row.connection.id))
            checked.set(row.connection.id, snapshot.observedAt)
        }

        if (!next) return

        const delay = next.time - snapshot.observedAt

        const timer = setTimeout(
          () => {
            if (delay > 2147483647) return reload()

            request(next.ids, next.time)
          },
          Math.min(delay, 2147483647),
        )

        onCleanup(() => clearTimeout(timer))
      })
    },
    {
      equals: (a, b) =>
        a.minutes === b.minutes && a.wake === b.wake && a.enabled === b.enabled && a.polling === b.polling,
    },
  )

  return {
    refresh: (ids: readonly string[] = []) =>
      canRefresh() ? dispatch({ type: "refresh", request: { ids, manual: true } }) : reload(),
    refreshing: () => state().status === "loading",
    failed: () => {
      const current = state()

      return current.status === "idle" && current.failed
    },
  }
}
