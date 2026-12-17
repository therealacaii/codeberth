import { createKeyed, usePanel, usePlugin, type Composer, type MountedSession } from "@opencode/plugin/gui"
import { reloadUsage, usageConnection, watchUsage } from "@opencode/client/solid"
import { UsageLimits } from "@opencode/schema/usage-limits"
import { versionLabel } from "@opencode/util/codeberth-version"
import { Button } from "@opencode/ui/button"
import { IconButton } from "@opencode/ui/icon-button"
import { Icon } from "@opencode/ui/icon"
import { Loader } from "@opencode/ui/loader"
import { ProviderIcon } from "@opencode/ui/provider-icon"
import { createMemo, createSignal, For, Match, onCleanup, Show, Switch } from "solid-js"
import type Usage from "./index"
import { Readings } from "./readings"
import { Activity } from "./activity"
import { Overview } from "./overview"
import { Routing } from "./routing"
import { Display } from "./display"
import { Migration } from "./migration"
import { Price } from "./price"
import { Budgets } from "./budgets"
import { Alerts } from "./alerts"
import { Privacy } from "./privacy"
import { Recovery } from "./recovery"
import { createRefresh } from "./refresh"
import { allowed, compatible } from "./refresh-machine"
import { Analytics, type ReturnView } from "./analytics"

export default function UsagePanel(props: {
  session: MountedSession
  composer: Composer
  views: Map<string, ReturnView>
  updates?: { data: MountedSession["server"]["data"]; directory: string; refresh: ReturnType<typeof createRefresh> }
}) {
  const ctx = usePlugin<typeof Usage>()
  const panel = usePanel()
  const pins = ctx.stores.pins
  const display = ctx.stores.display

  const target = createMemo(
    () => {
      const session = props.session
      const server = session.server

      if (!session.location || !server.connected || !server.data.location.flag("native_usage", session.location)) return

      return {
        client: server.client,
        data: server.data,
        location: session.location,
        key: JSON.stringify([session.key, session.location.directory, session.location.workspaceID]),
      }
    },
    undefined,
    {
      // A session update can replace its descriptor while a user edits a budget.
      equals: (a, b) => a?.client === b?.client && a?.data === b?.data && a?.key === b?.key,
    },
  )

  return (
    <div data-component="usage-panel" data-scrollable class="min-h-0 h-full overflow-y-auto p-4 text-13-regular">
      <Show keyed when={target()} fallback={<p role="status">{ctx.t("unavailable")}</p>}>
        {(source) => {
          const [latest, receive] = createSignal<UsageLimits.Snapshot | null>()
          const [error, setError] = createSignal(false)
          const reload = () => reloadUsage(source.data, source.client, source.location)
          const controller = new AbortController()

          const shared = () =>
            props.updates?.data === source.data && props.updates.directory === source.location.directory
              ? props.updates.refresh
              : undefined

          const local = createRefresh(source, latest, controller.signal, () => !shared() && panel.visible())
          const updates = () => shared() ?? local

          onCleanup(() => controller.abort())

          onCleanup(
            watchUsage(source.data, source.client, source.location, (value, failed) => {
              setError(failed)

              if (!failed) receive(value)
            }),
          )

          const loading = () => latest() === undefined && !error()

          const readonly = () => {
            const value = latest()

            return !!value && !compatible(value)
          }

          // A new snapshot must not remount an open editor or move it to a different account.
          const rows = createMemo(() => new Map(latest()?.activity.map((row) => [row.connection.id, row])))

          const quotaModel = createMemo(() => {
            const model = props.composer.model()

            if (
              model &&
              latest()?.activity.some(
                ({ connection }) =>
                  connection.providerID === model.providerID &&
                  (!connection.modelIDs || connection.modelIDs.some((id) => id === model.modelID)),
              )
            )
              return model
          })

          const [query, search] = createSignal("")
          const [active, filterActive] = createSignal(false)
          const [issues, filterIssues] = createSignal(false)
          const [settingsOpen, edit] = createSignal(false)
          const editing = () => settingsOpen() && !readonly()
          const saved = props.views.get(source.key)
          const [report, showAnalytics] = createSignal(!!saved)
          const analytics = () => report() && !readonly()

          // All counters share one monotonic clock anchored to server time.
          const [tick, advance] = createSignal(0)
          const anchor = createMemo(() => ({ time: latest()?.observedAt ?? 0, start: performance.now() }))
          const now = () => anchor().time + Math.max(0, tick() - anchor().start)

          createKeyed(
            () => {
              const value = latest()

              return (
                value &&
                panel.visible() &&
                (value.recovery?.pending.some((item) => item.sessionID === props.session.id && item.resumeAt) ||
                  (!analytics() &&
                    [...value.activity, ...value.pools].some((row) =>
                      row.measurements.some((item) => item.resetsAt && item.resetsAt > value.observedAt),
                    )))
              )
            },
            () => {
              const timer = setInterval(() => advance(performance.now()), 1000)

              onCleanup(() => clearInterval(timer))
            },
          )

          function remember(view: ReturnView) {
            props.views.set(source.key, view)
          }

          const ordered = createMemo(() => {
            const ids = pins.value.ids
            const saved = display.value.order
            const order = [...new Set([...saved, ...rows().keys()])].filter((id) => rows().has(id))
            const group = (id: string) => rows().get(id)?.connection.name ?? ""

            if (display.value.group) order.sort((a, b) => group(a).localeCompare(group(b)))

            const model = props.composer.model()
            const snapshot = latest()

            const current =
              snapshot && model && usageConnection(snapshot, model.providerID, model.modelID)?.connection.id

            const rest = order.filter((id) => !ids.includes(id))

            if (current && !saved.length && !display.value.group)
              rest.sort((a, b) => Number(b === current) - Number(a === current))

            return [...order.filter((id) => ids.includes(id)), ...rest]
          })

          const visible = createMemo(() =>
            ordered().filter((id) => {
              const row = rows().get(id)

              if (!row || display.value.hidden.includes(id)) return false

              if (active() && !row.connection.active) return false

              if (!issues() && !query().trim()) return true

              const shared =
                latest()
                  ?.pools.filter((pool) => pool.connections.includes(id))
                  .flatMap((pool) => pool.measurements) ?? []

              const readings = [...row.measurements, ...shared]

              if (
                issues() &&
                !row.connection.needsAuth &&
                !readings.some((item) => item.blocked || item.error || item.conflict || item.state === "stale")
              )
                return false

              const fields = [
                row.connection.name,
                row.connection.providerID,
                row.connection.ordinal,
                ...(row.connection.modelIDs ?? []),
                ...readings.flatMap((item) => [item.plan, item.scope.modelID, item.scope.family, item.custom?.name]),
              ]

              return fields.join(" ").toLocaleLowerCase().includes(query().trim().toLocaleLowerCase())
            }),
          )

          function toggle(id: string) {
            pins.update((draft) => {
              draft.ids = draft.ids.includes(id) ? draft.ids.filter((key) => key !== id) : [...draft.ids, id]
            })
          }

          async function save(connectionID: string, kind: UsageLimits.ManualKind, limit: number | null) {
            if (readonly() || source.location.workspaceID !== undefined) return false

            const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)])

            const response = await source.client.experimental.usage
              .manualLimit({ location: source.location, connectionID, kind, limit }, { signal })
              .catch(() => null)

            if (signal.aborted || !response?.data || response.location?.directory !== source.location.directory)
              return false

            reload()

            return true
          }

          return (
            <section aria-busy={loading() || updates().refreshing()}>
              <div class="flex items-center justify-between gap-2 pb-2">
                <div class="flex flex-wrap gap-1">
                  <For each={["overview", "analytics"] as const}>
                    {(view) => (
                      <Button
                        size="small"
                        aria-label={ctx.t(view)}
                        title={ctx.t(view)}
                        variant={(view === "analytics") === analytics() ? "neutral" : "ghost"}
                        aria-pressed={(view === "analytics") === analytics()}
                        disabled={view === "analytics" && readonly()}
                        onClick={() => {
                          if (view === "overview") props.views.delete(source.key)
                          showAnalytics(view === "analytics")
                        }}
                      >
                        <Icon name={view === "analytics" ? "window-analytics" : "sliders"} size="small" />
                      </Button>
                    )}
                  </For>
                </div>
                <Button
                  size="small"
                  variant="ghost"
                  disabled={updates().refreshing() || loading()}
                  aria-label={ctx.t("refresh")}
                  onClick={() => updates().refresh()}
                >
                  {updates().refreshing() ? <Loader /> : ctx.t("refresh")}
                </Button>
              </div>
              <Show when={updates().failed() || (error() && latest())}>
                <p role="status">{ctx.t("refreshFailed")}</p>
              </Show>
              <Show when={readonly()}>
                <p role="status" class="py-2 text-12-regular">
                  {ctx.t("versionMismatch")}
                </p>
              </Show>
              <Show when={latest() && (readonly() || editing()) && !analytics()}>
                <dl class="grid grid-cols-2 gap-x-2 py-2 text-12-regular [overflow-wrap:anywhere]">
                  <dt>{ctx.t("clientVersion")}</dt>
                  <dd dir="auto">{versionLabel(ctx.app.version)}</dd>
                  <dt>{ctx.t("serverVersion")}</dt>
                  <dd dir="auto">{versionLabel(latest()?.serverVersion ?? ctx.t("unknown"))}</dd>
                  <dt>{ctx.t("usageContract")}</dt>
                  <dd>
                    <bdi>
                      {UsageLimits.contractVersion} / {latest()?.contractVersion ?? ctx.t("unknown")}
                    </bdi>
                  </dd>
                </dl>
              </Show>
              <Show when={latest()?.privacy?.analytics === false}>
                <p role="status" class="py-2 text-12-regular">
                  {ctx.t("analyticsOff")}
                </p>
              </Show>
              <Show when={!readonly() && latest()?.recovery}>
                {(settings) => (
                  <Recovery
                    session={props.session}
                    settings={settings()}
                    editing={editing() && !analytics()}
                    now={now()}
                    reload={reload}
                  />
                )}
              </Show>
              <Switch>
                <Match when={(error() && !latest()) || latest() === null}>
                  <p role="status">{ctx.t("unavailable")}</p>
                </Match>
                <Match when={latest()}>
                  {(snapshot) => (
                    <Show
                      when={!analytics()}
                      fallback={
                        <Analytics
                          session={props.session}
                          snapshot={snapshot()}
                          saved={props.views.get(source.key)}
                          remember={remember}
                        />
                      }
                    >
                      <>
                        <div class="flex items-center justify-between gap-1">
                          <Button size="small" variant="ghost" onClick={() => ctx.layout.settings("providers")}>
                            {ctx.t("manageConnections")}
                          </Button>
                          <IconButton
                            icon={<Icon name="settings-gear" />}
                            size="small"
                            variant="ghost"
                            title={ctx.t("usageSettings")}
                            aria-label={ctx.t("usageSettings")}
                            aria-expanded={editing()}
                            disabled={readonly()}
                            onClick={() => edit(!editing())}
                          />
                        </div>
                        <Budgets session={props.session} snapshot={snapshot()} editing={editing()} />
                        <Show when={editing()}>
                          <Show when={source.location.workspaceID === undefined}>
                            <Migration session={props.session} snapshot={snapshot()} reload={reload} />
                          </Show>
                          <Show when={snapshot().privacy}>
                            {(settings) => (
                              <Privacy
                                session={props.session}
                                settings={settings()}
                                metricsAvailable={snapshot().metricsAvailable}
                                activity={snapshot().activity}
                                now={snapshot().observedAt}
                                reload={reload}
                              />
                            )}
                          </Show>
                          <Alerts />
                          <Show when={quotaModel()}>
                            {(model) => (
                              <Show keyed when={JSON.stringify([model().providerID, model().modelID])}>
                                {(_key) => <Price session={props.session} model={model()} />}
                              </Show>
                            )}
                          </Show>
                          <Display
                            ids={ordered()}
                            rows={rows()}
                            remote={snapshot().privacy?.remote !== false}
                            tariffs={snapshot().tariffs}
                          />
                        </Show>
                        <Show when={rows().size}>
                          <Show
                            keyed
                            when={
                              compatible(snapshot()) &&
                              quotaModel() &&
                              JSON.stringify([
                                props.session.id,
                                props.composer.model()?.providerID,
                                props.composer.model()?.modelID,
                              ])
                            }
                          >
                            {(_key) => (
                              <Routing model={props.composer.model()!} session={props.session} snapshot={snapshot()} />
                            )}
                          </Show>
                          <Show when={quotaModel()}>
                            <details class="my-2 text-12-regular">
                              <summary class="cursor-pointer py-1 text-v2-text-text-muted">
                                {ctx.t("currentModel")} · {ctx.t("today")} UTC
                              </summary>
                              <Overview
                                session={props.session}
                                snapshot={snapshot()}
                                model={quotaModel()}
                                now={now()}
                              />
                            </details>
                          </Show>
                          <div class="flex items-center gap-1">
                            <input
                              type="search"
                              class="min-w-0 flex-1 border-b border-v2-border-border-base py-1 text-12-regular"
                              aria-label={ctx.t("search")}
                              placeholder={ctx.t("search")}
                              value={query()}
                              onInput={(e) => search(e.currentTarget.value)}
                            />
                          </div>
                          <div class="flex flex-wrap gap-3 pt-2 text-12-regular">
                            <label class="flex items-center gap-1">
                              <input
                                type="checkbox"
                                checked={active()}
                                onChange={(e) => filterActive(e.currentTarget.checked)}
                              />
                              {ctx.t("active")}
                            </label>
                            <label class="flex items-center gap-1">
                              <input
                                type="checkbox"
                                checked={issues()}
                                onChange={(e) => filterIssues(e.currentTarget.checked)}
                              />
                              {ctx.t("attention")}
                            </label>
                          </div>
                        </Show>
                        <ul data-quota-cards aria-live="polite">
                          <For
                            each={snapshot().pools.filter((pool) =>
                              pool.connections.some((id) => visible().includes(id)),
                            )}
                          >
                            {(pool) => (
                              <li class="[overflow-wrap:anywhere]">
                                <div class="font-medium">{ctx.t("shared")}</div>
                                <div class="text-12-regular text-v2-text-text-muted">
                                  <For each={pool.connections.filter((id) => visible().includes(id))}>
                                    {(id) => (
                                      <Show when={rows().get(id)?.connection}>
                                        {(connection) => (
                                          <div dir="auto">
                                            {connection().name}
                                            <Show when={connection().ordinal}>{(number) => ` #${number()}`}</Show>
                                          </div>
                                        )}
                                      </Show>
                                    )}
                                  </For>
                                </div>
                                <Readings owner={pool.id} editing={editing()} values={pool.measurements} now={now()} />
                              </li>
                            )}
                          </For>
                          <For
                            each={visible()}
                            fallback={<li class="py-2">{ctx.t(rows().size ? "noMatches" : "empty")}</li>}
                          >
                            {(id) => (
                              <Show when={rows().get(id)}>
                                {(row) => (
                                  <li data-usage-id={id} class="[overflow-wrap:anywhere]">
                                    <div data-quota-heading class="flex items-center gap-2">
                                      <ProviderIcon
                                        id={row().connection.providerID ?? row().connection.integrationID}
                                        width={20}
                                        height={20}
                                        aria-hidden="true"
                                      />
                                      <div class="min-w-0 flex-1">
                                        <div class="font-medium [overflow-wrap:anywhere]" dir="auto">
                                          {row().connection.name}
                                          <Show when={row().connection.ordinal}>{(number) => ` #${number()}`}</Show>
                                          <Show
                                            when={
                                              row().connection.providerID !== "opencode" &&
                                              row().connection.providerID !== "vercel" &&
                                              row().measurements.find((item) => item.plan)?.plan
                                            }
                                          >
                                            {(plan) => ` · ${plan()}`}
                                          </Show>
                                        </div>
                                        <div class="text-12-regular text-v2-text-text-muted">
                                          {ctx.t(row().connection.method)} ·{" "}
                                          {ctx.t(
                                            row().connection.needsAuth ||
                                              row().measurements.some((item) => item.error === "auth")
                                              ? "auth"
                                              : row().connection.active
                                                ? "active"
                                                : "inactive",
                                          )}
                                        </div>
                                      </div>
                                      <IconButton
                                        icon={<Icon name="pin" />}
                                        size="small"
                                        variant={pins.value.ids.includes(id) ? "neutral" : "ghost-muted"}
                                        aria-pressed={pins.value.ids.includes(id)}
                                        disabled={readonly()}
                                        aria-label={`${ctx.t(pins.value.ids.includes(id) ? "unpin" : "pin")}: ${row().connection.name} ${row().connection.ordinal ?? ""}`.trim()}
                                        title={ctx.t(pins.value.ids.includes(id) ? "unpin" : "pin")}
                                        onClick={() => toggle(id)}
                                      />
                                      <IconButton
                                        icon={<Icon name="refresh" />}
                                        size="small"
                                        variant="ghost"
                                        aria-label={`${ctx.t("refresh")}: ${row().connection.name} ${row().connection.ordinal ?? ""}`}
                                        disabled={
                                          readonly() ||
                                          updates().refreshing() ||
                                          !allowed(snapshot().privacy, row().connection)
                                        }
                                        onClick={() => updates().refresh([id])}
                                      />
                                    </div>
                                    <Show
                                      when={
                                        !row().measurements.some(
                                          (item) =>
                                            item.source !== "local" &&
                                            item.resource !== "spend" &&
                                            item.resource !== "access",
                                        ) && !snapshot().pools.some((pool) => pool.connections.includes(id))
                                      }
                                    >
                                      <div class="mt-2 text-12-regular text-v2-text-text-muted">
                                        {ctx.t("quota")}: {ctx.t("unknown")}
                                        <Show when={snapshot().privacy?.analytics !== false}>
                                          <div>
                                            {ctx.t("minute")}:{" "}
                                            {row().requests.length.toLocaleString(ctx.locale.locale())}
                                          </div>
                                        </Show>
                                      </div>
                                    </Show>
                                    <Readings
                                      owner={id}
                                      editing={editing()}
                                      values={row().measurements.filter(
                                        (item) =>
                                          item.resource !== "resets" ||
                                          !["anthropic", "claude-agent", "openai"].includes(
                                            row().connection.providerID ?? "",
                                          ),
                                      )}
                                      now={now()}
                                    />
                                    <Show
                                      when={
                                        row().connection.providerID === "openai" && row().connection.method === "oauth"
                                      }
                                    >
                                      <div class="mt-2 rounded-md border border-v2-border-border-base px-2 pb-2">
                                        <button
                                          type="button"
                                          class="flex w-full flex-wrap items-center justify-between gap-1 py-1.5 text-12-medium hover:bg-v2-overlay-simple-overlay-hover"
                                          onClick={() => ctx.layout.settings("subscriptions")}
                                        >
                                          <span>↻ Codex</span>
                                          <span>{ctx.t("usageSettings")} →</span>
                                        </button>
                                        <Show
                                          when={row().measurements.find(
                                            (item) =>
                                              item.resource === "resets" &&
                                              item.state === "known" &&
                                              !item.error &&
                                              !item.conflict,
                                          )}
                                          fallback={
                                            <span class="text-12-regular">
                                              {ctx.t("resets")}: {ctx.t("unknown")}
                                            </span>
                                          }
                                        >
                                          {(bank) => (
                                            <Readings owner={id} editing={editing()} values={[bank()]} now={now()} />
                                          )}
                                        </Show>
                                      </div>
                                    </Show>
                                    <Show
                                      when={
                                        row().connection.integrationID === "google-antigravity" &&
                                        row().measurements.some((item) => item.error)
                                      }
                                    >
                                      <p class="text-12-regular text-v2-text-text-muted">{ctx.t("agyHelp")}</p>
                                    </Show>
                                    <Show when={snapshot().privacy?.analytics !== false}>
                                      <Show
                                        when={!display.value.compact}
                                        fallback={
                                          <details>
                                            <summary>{ctx.t("local")}</summary>
                                            <Activity
                                              readonly={readonly()}
                                              values={row().measurements}
                                              save={(kind, limit) => save(id, kind, limit)}
                                            />
                                          </details>
                                        }
                                      >
                                        <Activity
                                          readonly={readonly()}
                                          values={row().measurements}
                                          save={(kind, limit) => save(id, kind, limit)}
                                        />
                                      </Show>
                                    </Show>
                                  </li>
                                )}
                              </Show>
                            )}
                          </For>
                        </ul>
                      </>
                    </Show>
                  )}
                </Match>
                <Match when={loading()}>
                  <Loader />
                </Match>
              </Switch>
            </section>
          )
        }}
      </Show>
    </div>
  )
}
