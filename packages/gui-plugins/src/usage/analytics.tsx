import { createLatest, usePlugin, type MountedSession } from "@opencode/plugin/gui"
import type { UsageLimits } from "@opencode/schema/usage-limits"
import { createMemo, createSignal, For, Match, Show, Switch, onCleanup } from "solid-js"
import { Loader } from "@opencode/ui/loader"
import { Button } from "@opencode/ui/button"
import type Usage from "./index"
import { periods, range, type Period } from "./period"
import { TokenChart } from "./token-chart"

const metrics = [
  "attempts",
  "messages",
  "steps",
  "compactions",
  "retries",
  "input",
  "output",
  "total",
  "reasoning",
  "read",
  "write",
  "cacheShare",
  "failures",
  "limited",
  "speed",
  "ttft",
  "latency",
  "reported",
  "estimate",
  "equivalent",
  "planRequests",
  "freeRequests",
  "historical",
  "unpriced",
] as const

type Metric = (typeof metrics)[number]

const dimensions = [
  "time",
  "provider",
  "model",
  "project",
  "connection",
  "session",
  "agent",
  "generation",
  "summary",
] as const

const reasons = ["goal_review", "goal_review_retry", "cache_warming", "programmatic", "other"] as const

const outcomes = ["applied", "replaced", "stale", "cancelled", "failed"] as const

type Dimension = (typeof dimensions)[number]

type Filter = { field: Exclude<Dimension, "time">; key: string }

const sorts = [
  "last",
  "reported",
  "estimate",
  "equivalent",
  "historical",
  "attempts",
  "steps",
  "total",
  "failures",
  "speed",
  "latency",
  "ttft",
] as const

type Sort = (typeof sorts)[number]

export type ReturnView = {
  period: Period
  metric: Metric
  from: string
  to: string
  connection: string
  dimension: Dimension
  filters: Filter[]
  page: number
  sort: Sort
  ascending: boolean
  scroll: number
  tree: boolean
  top: boolean
  interval?: readonly number[]
}

export function Analytics(props: {
  session: MountedSession
  snapshot: UsageLimits.Snapshot
  saved?: ReturnView
  remember: (view: ReturnView) => void
}) {
  const ctx = usePlugin<typeof Usage>()
  const saved = props.saved
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  const locale = () => (ctx.locale.locale() === "zht" ? "zh-TW" : ctx.locale.locale())
  const [period, choosePeriod] = createSignal<Period>(saved?.period ?? "week")
  const [metric, chooseMetric] = createSignal<Metric>(saved?.metric ?? "total")
  const [models, showModels] = createSignal(false)
  const [rank, rankBy] = createSignal<"provider" | "model">("provider")
  const [from, setFrom] = createSignal(saved?.from ?? "")
  const [to, setTo] = createSignal(saved?.to ?? "")
  const [hover, inspect] = createSignal<number>()
  const [connection, selectConnection] = createSignal(saved?.connection ?? "")
  const [dimension, group] = createSignal<Dimension>(saved?.dimension ?? "time")
  const [filters, filter] = createSignal<Filter[]>(saved?.filters ?? [])
  const [page, paginate] = createSignal(saved?.page ?? 0)
  const [sort, order] = createSignal<Sort>(saved?.sort ?? "last")
  const [ascending, reverse] = createSignal(saved?.ascending ?? false)
  const [tree, include] = createSignal(saved?.tree ?? false)
  const [top, summarize] = createSignal(saved?.top ?? false)
  const [interval, focus] = createSignal(saved?.interval)
  const [missing, fail] = createSignal(false)
  let restored = false

  function restore(element: HTMLElement) {
    if (!saved || restored) return

    restored = true
    requestAnimationFrame(() => element.closest("[data-scrollable]")?.scrollTo(0, saved.scroll))
  }

  async function open(id: string, element: HTMLElement) {
    const server = props.session.server
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])
    const chat = await server.client.session.get({ sessionID: id }, { signal }).catch(() => undefined)

    if (controller.signal.aborted) return

    if (
      !chat ||
      chat.location.directory !== props.session.location?.directory ||
      props.session.location?.workspaceID !== undefined
    )
      return fail(true)

    fail(false)
    props.remember({
      period: period(),
      metric: metric(),
      from: from(),
      to: to(),
      connection: connection(),
      dimension: dimension(),
      filters: filters(),
      page: page(),
      sort: sort(),
      ascending: ascending(),
      scroll: element.closest("[data-scrollable]")?.scrollTop ?? 0,
      tree: tree(),
      top: top(),
      interval: interval(),
    })
    ctx.tabs.open({ server: server.id, id }, { focus: true })
  }

  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone

  const points = createMemo(
    () => interval() ?? range(props.snapshot.observedAt, period(), true, from(), to(), props.snapshot.privacy?.days),
  )

  const sessionFilter = () => filters().some((item) => item.field === "session")
  const treeView = () => dimension() === "session" && tree()
  const canSummarize = () => dimension() !== "time" && !treeView()

  const timeline = () => dimension() === "time" && metric() === "total"
  const [project, preview] = createSignal<string>()

  const query = createMemo(() => ({
    boundaries: points(),
    connection: connection() || undefined,
    group: dimension(),
    tree: treeView() || (tree() && sessionFilter()) || undefined,
    top: (top() && canSummarize()) || undefined,
    sort: sort(),
    ascending: ascending(),
    offset: page() * 200,
    ...Object.fromEntries(filters().map((item) => [item.field, item.key])),
  }))

  async function load(input: UsageLimits.AnalysisQuery, signal: AbortSignal) {
    const location = props.session.location

    if (!location || location.workspaceID !== undefined || !input.boundaries.length) return null

    const response = await props.session.server.client.experimental.usage.analysis(
      { ...input, location },
      { signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) },
    )

    if (response.location.directory !== location.directory) return null

    return response.data
  }

  // createLatest retains the previous response during a change. Never render group names as dates.
  const request = createMemo(() => ({ id: Symbol(), input: query() }))

  const report = createLatest(request, async (value, signal) => ({
    id: value.id,
    data: await load(value.input, signal),
  }))

  const result = () => (report.latest?.id === request().id ? report.latest.data : undefined)

  const ranking = createLatest(
    () => (models() && timeline() && result() ? { group: rank(), input: query(), base: result() } : undefined),
    async (value, signal) => {
      const base = value.base
      const group = value.group
      const input = value.input

      if (!base) return
      const list = await load({ ...input, group, sort: "total", ascending: false, top: true }, signal)

      if (signal.aborted) return

      if (!list) throw new Error(ctx.t("unavailable"))
      const leaders = list.rows.filter((row) => row.key && row.total)

      const parts = await Promise.all(
        leaders.map(async (row) => {
          const data =
            list.rows.length === 1 && !list.others ? base : await load({ ...input, [group]: row.key }, signal)

          if (!data) throw new Error(ctx.t("unavailable"))

          return {
            key: row.key,
            name: name(group, row.key),
            total: row,
            values: data.rows.map((bucket) => bucket.total ?? 0),
          }
        }),
      )

      const rest = base.rows.map((row, i) =>
        Math.max(0, (row.total ?? 0) - parts.reduce((sum, p) => sum + p.values[i], 0)),
      )

      const other = list.others ?? list.rows.find((row) => !row.key)

      if (other && rest.some(Boolean)) parts.push({ key: null, name: ctx.t("others"), total: other, values: rest })

      return { group, parts }
    },
  )

  const projects = createLatest(
    () => (!models() && timeline() && !filters().some((item) => item.field === "project") ? query() : undefined),
    (input, signal) =>
      input
        ? load({ ...input, group: "project", sort: "total", ascending: false, offset: 0 }, signal)
        : Promise.resolve(null),
  )

  const contribution = createLatest(
    () => {
      const id = project()

      return timeline() && id ? { ...query(), project: id } : undefined
    },
    (input, signal) => (input ? load(input, signal) : Promise.resolve(null)),
  )

  function heading(field: Dimension) {
    if (field === "project") return ctx.t("workspaceProject")

    if (field === "session") return ctx.t("chat")

    if (field === "connection") return ctx.t("account")

    return ctx.t(field)
  }

  function name(field: Dimension, key: string | null) {
    if (!key) return ctx.t("unknown")

    if (field === "generation") {
      const reason = reasons.find((item) => item === key)

      return reason ? ctx.t(`generation.${reason}`) : ctx.t("unknown")
    }

    if (field === "summary") {
      const outcome = outcomes.find((item) => item === key)

      return outcome ? ctx.t(`summary.${outcome}`) : ctx.t("unknown")
    }

    if (field === "provider")
      return props.snapshot.activity.find((row) => row.connection.providerID === key)?.connection.name ?? key

    if (field === "project" && props.session.project?.id === key)
      return props.session.listedProject?.name ?? props.session.project.worktree.split("/").at(-1) ?? key

    if (field === "session") return props.session.server.data.session.get(key)?.title ?? ctx.t("chat")

    if (field === "connection") {
      const row = props.snapshot.activity.find((row) => row.connection.id === key)?.connection

      return row ? `${row.name}${row.ordinal ? ` #${row.ordinal}` : ""}` : ctx.t("inactive")
    }

    return key
  }

  function apply(key: string | null) {
    const field = dimension()

    if (field === "time" || !key) return

    if (field === "connection") selectConnection(key)
    else filter((previous) => [...previous.filter((item) => item.field !== field), { field, key }])

    group("time")
    paginate(0)
  }

  function drill(index: number) {
    showModels(false)
    focus(points().slice(index, index + 2))
    inspect(undefined)
    group("provider")
    paginate(0)
  }

  const format = (value: number | null | undefined, field = metric()) => {
    if (value == null) return ctx.t("unknown")

    if (field === "cacheShare") return value.toLocaleString(locale(), { style: "percent", maximumFractionDigits: 2 })

    if (["reported", "estimate", "equivalent", "historical"].includes(field))
      return value.toLocaleString(locale(), { style: "currency", currency: "USD", maximumFractionDigits: 6 })

    return value.toLocaleString(locale(), { maximumFractionDigits: 2 })
  }

  const date = createMemo(
    () =>
      new Intl.DateTimeFormat(locale(), {
        timeZone: zone,
        month: "short",
        day: "numeric",
        year: period() === "lifetime" || period() === "customPeriod" ? "numeric" : undefined,
        hour: hourly() ? "numeric" : undefined,
        minute: hourly() ? "2-digit" : undefined,
      }),
  )

  function title(item: Metric | "last") {
    if (item === "limited") return ctx.t("rateErrors")

    if (item === "total") return ctx.t("allTokens")

    if (item === "estimate") return ctx.t("apiEstimate")

    if (item === "reported") return ctx.t("reportedCost")

    return ctx.t(item)
  }

  function hourly() {
    return (
      Math.max(
        ...points()
          .slice(1)
          .map((end, i) => end - points()[i]),
      ) <= 3600000
    )
  }

  const label = (row: UsageLimits.Aggregate) => `${date().format(Number(row.key))}: ${format(row[metric()])}`
  const peak = createMemo(() => Math.max(0, ...(result()?.rows.map((row) => row[metric()] ?? 0) ?? [])))
  const selected = (rows: readonly UsageLimits.Aggregate[]) => rows[hover() ?? -1] ?? rows[rows.length - 1]

  function resetPeriod() {
    preview(undefined)
    focus(undefined)
    inspect(undefined)
    paginate(0)
  }

  return (
    <section
      data-usage-analysis
      class="flex flex-col gap-3 text-12-regular [overflow-wrap:anywhere]"
      onPointerLeave={() => preview(undefined)}
    >
      <div data-chart-controls onPointerEnter={() => preview(undefined)}>
        <div>
          <For each={["time", "model"] as const}>
            {(field) => (
              <button
                type="button"
                aria-pressed={models() === (field === "model")}
                onClick={() => {
                  preview(undefined)
                  showModels(field === "model")
                  group("time")
                  chooseMetric("total")
                  paginate(0)
                }}
              >
                {ctx.t(field === "time" ? "analytics" : "models")}
              </button>
            )}
          </For>
        </div>
        <div>
          <For each={["last24", "week", "month30", "lifetime"] as const}>
            {(item, index) => (
              <button
                type="button"
                aria-pressed={period() === item && !interval()}
                onClick={() => {
                  choosePeriod(item)
                  resetPeriod()
                }}
              >
                {ctx.t((["chart24", "chart7", "chart30", "lifetime"] as const)[index()])}
              </button>
            )}
          </For>
        </div>
      </div>
      <details class="order-last" open={!!connection() || period() === "customPeriod" || !timeline()}>
        <summary>{ctx.t("chartAdvanced")}</summary>
        <div class="flex flex-col gap-2 pt-2">
          <div class="grid grid-cols-2 gap-2">
            <select
              class="min-w-0"
              aria-label={ctx.t("period")}
              value={period()}
              onChange={(event) => {
                const value = periods.find((item) => item === event.currentTarget.value)

                if (!value) return

                choosePeriod(value)
                resetPeriod()
              }}
            >
              <For each={periods}>{(item) => <option value={item}>{ctx.t(item)}</option>}</For>
            </select>
            <Show when={period() === "customPeriod"}>
              <input
                aria-label={ctx.t("from")}
                class="min-w-0"
                type="date"
                value={from()}
                onChange={(e) => {
                  setFrom(e.currentTarget.value)
                  resetPeriod()
                }}
              />
              <input
                aria-label={ctx.t("to")}
                class="min-w-0"
                type="date"
                value={to()}
                onChange={(e) => {
                  setTo(e.currentTarget.value)
                  resetPeriod()
                }}
              />
            </Show>
            <select
              class="min-w-0"
              aria-label={ctx.t("account")}
              value={connection()}
              onChange={(e) => {
                selectConnection(e.currentTarget.value)
                paginate(0)
              }}
            >
              <option value="">{ctx.t("allConnections")}</option>
              <For each={props.snapshot.activity}>
                {(row) => (
                  <option value={row.connection.id}>
                    {row.connection.name}
                    {row.connection.ordinal ? ` #${row.connection.ordinal}` : ""}
                  </option>
                )}
              </For>
            </select>
          </div>
          <Show when={!models()}>
            <label class="flex flex-wrap justify-between items-center gap-1">
              {ctx.t("groupBy")}
              <select
                class="min-w-0"
                value={dimension()}
                onChange={(event) => {
                  const value = dimensions.find((item) => item === event.currentTarget.value)

                  if (!value) return

                  group(value)
                  paginate(0)
                }}
              >
                <For each={dimensions}>{(item) => <option value={item}>{heading(item)}</option>}</For>
              </select>
            </label>
            <Show when={dimension() === "session" || sessionFilter()}>
              <label class="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={tree()}
                  onChange={(e) => {
                    include(e.currentTarget.checked)
                    paginate(0)
                  }}
                />
                {ctx.t("includeAgents")}
              </label>
              <Show when={treeView()}>
                <p class="text-v2-text-text-muted">{ctx.t("treeHint")}</p>
              </Show>
            </Show>
            <Show when={dimension() !== "time"}>
              <div class="flex flex-wrap gap-2">
                <select
                  class="min-w-0 flex-1"
                  aria-label={ctx.t("sortBy")}
                  value={sort()}
                  onChange={(event) => {
                    const value = sorts.find((item) => item === event.currentTarget.value)

                    if (!value) return

                    order(value)
                    paginate(0)
                  }}
                >
                  <For each={sorts}>{(item) => <option value={item}>{title(item)}</option>}</For>
                </select>
                <Button
                  size="small"
                  variant="ghost"
                  aria-label={ctx.t("ascending")}
                  aria-pressed={ascending()}
                  onClick={() => {
                    reverse((value) => !value)
                    paginate(0)
                  }}
                >
                  {ascending() ? "↑" : "↓"}
                </Button>
                <Show when={canSummarize()}>
                  <Button
                    size="small"
                    variant={top() ? "neutral" : "ghost"}
                    aria-pressed={top()}
                    onClick={() => {
                      summarize((value) => !value)
                      paginate(0)
                    }}
                  >
                    {ctx.t("topFive")}
                  </Button>
                </Show>
              </div>
            </Show>
          </Show>
        </div>
      </details>
      <Show when={interval()}>
        {(bounds) => (
          <Button
            size="small"
            variant="neutral"
            onClick={() => {
              resetPeriod()
              group("time")
            }}
          >
            {ctx.t("removeFilter")}: {date().format(Number(bounds()[0]))} ×
          </Button>
        )}
      </Show>
      <Show when={missing()}>
        <p role="status">{ctx.t("chatUnavailable")}</p>
      </Show>
      <Show when={filters().length}>
        <div class="flex flex-wrap gap-1">
          <For each={filters()}>
            {(item) => (
              <Button
                size="small"
                variant="neutral"
                aria-label={`${ctx.t("removeFilter")}: ${name(item.field, item.key)}`}
                onClick={() => {
                  filter((previous) => previous.filter((value) => value !== item))
                  paginate(0)
                }}
              >
                {heading(item.field)}: {name(item.field, item.key)} ×
              </Button>
            )}
          </For>
        </div>
      </Show>
      <Switch>
        <Match when={!points().length}>
          <p role="status">{ctx.t("rangeHint")}</p>
        </Match>
        <Match when={report.loading || (!report.error && report.latest?.id !== request().id)}>
          <Loader />
        </Match>
        <Match when={report.error || !result()}>
          <p role="status">{ctx.t("unavailable")}</p>
        </Match>
        <Match when={result()} keyed>
          {(snapshot) => {
            const data = () => snapshot
            const bounds = points()

            return (
              <>
                <Show when={models()}>
                  <div data-model-controls>
                    <h3>{ctx.t(rank() === "provider" ? "chartByProvider" : "chartByModel")}</h3>
                    <div>
                      <For each={["provider", "model"] as const}>
                        {(field) => (
                          <button type="button" aria-pressed={rank() === field} onClick={() => rankBy(field)}>
                            {ctx.t(field)}
                          </button>
                        )}
                      </For>
                    </div>
                  </div>
                  <Switch>
                    <Match when={snapshot.total.last === null}>
                      <p role="status">{ctx.t("noActivity")}</p>
                    </Match>
                    <Match when={ranking.error}>
                      <p role="status">{ctx.t("unavailable")}</p>
                    </Match>
                    <Match when={ranking.loading || ranking.latest?.group !== rank()}>
                      <Loader />
                    </Match>
                    <Match when={ranking.latest} keyed>
                      {(list) => (
                        <TokenChart
                          data={snapshot}
                          locale={locale()}
                          zone={zone}
                          bounds={bounds}
                          hourly={hourly()}
                          drill={drill}
                          groups={list.parts}
                          onSelect={(id) => {
                            const field = rank()
                            filter((items) => [...items.filter((item) => item.field !== field), { field, key: id }])
                            showModels(false)
                          }}
                        />
                      )}
                    </Match>
                  </Switch>
                </Show>
                <Show when={!models() && timeline() && data().total.last !== null}>
                  <TokenChart
                    data={data()}
                    locale={locale()}
                    zone={zone}
                    bounds={bounds}
                    hourly={hourly()}
                    drill={drill}
                    project={
                      project() && !contribution.loading && !contribution.error
                        ? (contribution.latest ?? undefined)
                        : undefined
                    }
                    projectName={name("project", project() ?? null)}
                  />
                  <Show
                    when={
                      !filters().some((item) => item.field === "project") &&
                      !projects.loading &&
                      !projects.error &&
                      projects.latest?.rows.length
                    }
                  >
                    <section
                      data-chart-projects
                      onPointerLeave={(event) => {
                        if (event.clientY >= event.currentTarget.getBoundingClientRect().top) preview(undefined)
                      }}
                    >
                      <h3>{ctx.t("chartProjects")}</h3>
                      <For each={projects.latest?.rows}>
                        {(row) => (
                          <button
                            type="button"
                            disabled={!row.key}
                            onPointerEnter={() => preview(row.key ?? undefined)}
                            onFocus={() => preview(row.key ?? undefined)}
                            onBlur={() => preview(undefined)}
                            onClick={() => {
                              const id = row.key

                              if (!id) return
                              preview(undefined)
                              filter((list) => [...list, { field: "project", key: id }])
                              paginate(0)
                            }}
                          >
                            <bdi>{name("project", row.key)}</bdi>
                            <bdi>{format(row.total)}</bdi>
                          </button>
                        )}
                      </For>
                    </section>
                  </Show>
                </Show>
                <Show when={!timeline()}>
                  <div data-usage-totals>
                    <For each={["attempts", "total", "reported", "estimate"] as const}>
                      {(field) => (
                        <button
                          type="button"
                          data-usage-block
                          aria-pressed={metric() === field}
                          onClick={() => chooseMetric(field)}
                        >
                          <span class="text-v2-text-text-muted">{title(field)}</span>
                          <bdi class="block text-14-medium tabular-nums">{format(data().total[field], field)}</bdi>
                        </button>
                      )}
                    </For>
                  </div>
                </Show>
                <Show when={!models()}>
                  <Show when={timeline() && snapshot.total.last === null}>
                    <p role="status">{ctx.t("noActivity")}</p>
                  </Show>
                  <details open={!timeline()} onPointerEnter={() => preview(undefined)}>
                    <summary>{ctx.t("chartDetails")}</summary>
                    <div class="flex min-w-0 flex-col gap-3 pt-2">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <select
                          class="min-w-0"
                          aria-label={ctx.t("metric")}
                          value={metric()}
                          onChange={(event) => {
                            const value = metrics.find((item) => item === event.currentTarget.value)

                            if (value) chooseMetric(value)
                          }}
                        >
                          <For each={metrics}>{(item) => <option value={item}>{title(item)}</option>}</For>
                        </select>
                        <strong class="tabular-nums">{format(data().total[metric()])}</strong>
                      </div>
                      <Show when={data().total.last !== null} fallback={<p role="status">{ctx.t("noActivity")}</p>}>
                        <Show when={period() === "lifetime" && data().total.first != null}>
                          <p>
                            {ctx.t("savedHistory")}: {date().format(data().total.first ?? 0)}
                          </p>
                        </Show>
                        <For each={["imported", "missingTokens"] as const}>
                          {(field) => (
                            <Show when={data().total[field]}>
                              {(count) => (
                                <p class="text-v2-text-text-muted">
                                  {ctx.t(field)}: {count().toLocaleString(locale())}
                                </p>
                              )}
                            </Show>
                          )}
                        </For>
                        <Show
                          when={dimension() === "time"}
                          fallback={
                            <div data-usage-breakdown ref={restore}>
                              <For each={data().rows}>
                                {(row) => (
                                  <div class="flex items-center gap-1">
                                    <button
                                      type="button"
                                      class="flex items-start justify-between gap-2 w-full text-start py-2 border-b border-v2-border-border-base hover:bg-v2-overlay-simple-overlay-hover"
                                      disabled={!row.key}
                                      onClick={() => apply(row.key)}
                                    >
                                      <bdi>
                                        <Show when={treeView() && row.parent}>
                                          {(parent) => (
                                            <span class="text-v2-text-text-muted">{name("session", parent())} › </span>
                                          )}
                                        </Show>
                                        {name(dimension(), row.key)}
                                      </bdi>
                                      <span class="tabular-nums">{format(row[metric()])}</span>
                                    </button>
                                    <Show when={dimension() === "session" && row.key}>
                                      {(id) => (
                                        <Button
                                          size="small"
                                          variant="ghost"
                                          aria-label={`${ctx.t("openChat")}: ${name("session", id())}`}
                                          onClick={(event: MouseEvent & { currentTarget: HTMLButtonElement }) =>
                                            void open(id(), event.currentTarget)
                                          }
                                        >
                                          {ctx.t("openChat")}
                                        </Button>
                                      )}
                                    </Show>
                                  </div>
                                )}
                              </For>
                              <Show when={data().others}>
                                {(rest) => (
                                  <div class="flex justify-between gap-2 py-2">
                                    {ctx.t("others")} <span class="tabular-nums">{format(rest()[metric()])}</span>
                                  </div>
                                )}
                              </Show>
                              <Show when={page() > 0 || data().more}>
                                <div class="flex justify-between">
                                  <Button
                                    size="small"
                                    disabled={!page()}
                                    onClick={() => paginate((value) => value - 1)}
                                  >
                                    {ctx.t("previous")}
                                  </Button>
                                  <Button
                                    size="small"
                                    disabled={!data().more}
                                    onClick={() => paginate((value) => value + 1)}
                                  >
                                    {ctx.t("next")}
                                  </Button>
                                </div>
                              </Show>
                            </div>
                          }
                        >
                          <Show when={!timeline()}>
                            <div class="overflow-x-auto" data-scrollable>
                              <div
                                class="relative flex h-24 items-end border-b border-v2-border-border-base"
                                dir="ltr"
                                style={{ "min-width": `${data().rows.length * 5}px` }}
                              >
                                <For each={data().rows}>
                                  {(row, index) => (
                                    <button
                                      type="button"
                                      class="px-px flex-1 h-full flex items-end hover:bg-v2-overlay-simple-overlay-hover"
                                      aria-label={label(row)}
                                      title={label(row)}
                                      onFocus={() => inspect(index())}
                                      onPointerEnter={() => inspect(index())}
                                      onClick={() => drill(index())}
                                    >
                                      <span
                                        class="w-full bg-v2-icon-icon-accent"
                                        style={{ height: `${peak() ? (100 * (row[metric()] ?? 0)) / peak() : 0}%` }}
                                      />
                                    </button>
                                  )}
                                </For>
                              </div>
                            </div>
                            <output class="tabular-nums">{label(selected(data().rows))}</output>
                          </Show>
                          <details>
                            <summary>{ctx.t("table")}</summary>
                            <table class="w-full tabular-nums">
                              <tbody>
                                <For each={data().rows}>
                                  {(row) => (
                                    <tr>
                                      <th scope="row" class="text-start font-normal">
                                        {date().format(Number(row.key))}
                                      </th>
                                      <td class="text-end">{format(row[metric()])}</td>
                                    </tr>
                                  )}
                                </For>
                              </tbody>
                            </table>
                          </details>
                        </Show>
                      </Show>
                    </div>
                  </details>
                </Show>
              </>
            )
          }}
        </Match>
      </Switch>
    </section>
  )
}
