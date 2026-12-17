import type { UsageLimitsProfile } from "@opencode/client/promise"
import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { Loader } from "@opencode/ui/loader"
import { ProviderIcon } from "@opencode/ui/provider-icon"
import { Switch } from "@opencode/ui/switch"
import { displayName } from "@opencode/ui/project-avatar"
import { createMemo, createSignal, createUniqueId, For, type JSX, onCleanup, onMount, Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { useServerSDK } from "@/runtime/server/client"
import { useServer } from "@/runtime/server/current"
import { useSettingsSurface } from "../surface"
import { SubscriptionDetails } from "./subscription-details"
import { transition, view, type Event, type Scope, type State } from "./strategies-machine"

const profiles: UsageLimitsProfile[] = ["economy", "balanced", "continuous", "manual", "custom"]

type StrategyTarget = {
  directory?: string
  projectName?: string
  sessionID?: string
  sessionTitle?: string
  initial?: Scope
}

export function SettingsSubscriptions(props: { headerAction: JSX.Element }) {
  const language = useLanguage()
  const surface = useSettingsSurface()
  const context = useServer().ctx
  const [directory, select] = createSignal("")
  const projects = createMemo(() => context.projects.unique())
  const project = createMemo(() => projects().find((item) => item.worktree === directory()))

  return (
    <>
      <div class="settings-tab-header flex flex-col gap-3">
        <div class="settings-tab-header-row">
          <h2 class="settings-tab-title">{language.t("quota.strategy.section")}</h2>
          <div class="settings-tab-header-actions">{props.headerAction}</div>
        </div>
      </div>
      <div class="settings-tab-body">
        <section class="settings-section">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="settings-section-title">{language.t("settings.providers.account.group")}</h3>
            <Button icon="providers" variant="outline" onClick={() => surface.select("providers")}>
              {language.t("settings.providers.title")}
            </Button>
          </div>
          <label class="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            {language.t("command.category.project")}
            <select
              class="min-w-0 max-w-full truncate rounded-md border border-v2-border-border-strong px-2 py-1"
              title={project()?.worktree}
              value={project()?.worktree ?? ""}
              onChange={(event) => select(event.currentTarget.value)}
            >
              <option value="">{language.t("settings.memory.global")}</option>
              <For each={projects()}>
                {(item) => (
                  <option value={item.worktree}>
                    {displayName(item)} · {item.worktree}
                  </option>
                )}
              </For>
            </select>
          </label>
          <Show when={project()?.worktree} keyed fallback={<StrategyForm inline />}>
            {(path) => <StrategyForm inline directory={path} initial="project" />}
          </Show>
        </section>
      </div>
    </>
  )
}

export function DialogStrategies(props: StrategyTarget) {
  const language = useLanguage()
  const dialog = useDialog()

  return (
    <Dialog size="tall" fit>
      <DialogHeader>
        <DialogTitleGroup title={language.t("quota.strategy.title")} />
      </DialogHeader>
      <StrategyForm {...props} />
      <DialogFooter>
        <Button variant="ghost" onClick={() => dialog.close()}>
          {language.t("common.close")}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}

function StrategyForm(props: StrategyTarget & { inline?: boolean }) {
  const sdk = useServerSDK()
  const language = useLanguage()
  const [state, setState] = createSignal<State>({ type: "idle" })
  const current = createMemo(() => view(state()))
  const policy = () => current().rows.find((item) => item.policy)?.policy

  const resetPriority = createMemo(() => {
    const profile = policy()?.profile

    if (profile === "balanced" || profile === "continuous") return language.t(`quota.strategy.description.${profile}`)
  })

  const [go, setGo] = createSignal<boolean>()
  const [providers, setProviders] = createSignal(new Map<string, string>())
  const [grabbed, grab] = createSignal<string>()

  const priority = createMemo(() => {
    const saved = policy()?.providers ?? []

    return [...new Set([...saved, ...providers().keys()])].filter((id) => providers().has(id))
  })

  function reorder(id: string, to: number) {
    const next = priority().slice()
    const from = next.indexOf(id)

    if (from < 0 || from === to || to < 0 || to >= next.length || current().busy) return
    next.splice(to, 0, ...next.splice(from, 1))
    const saved = policy()?.providers ?? []
    dispatch({ type: "change", change: { providers: [...next, ...saved.filter((key) => !providers().has(key))] } })
  }

  const order = createMemo(() => policy()?.order.filter((action) => action !== "free" || go() === false) ?? [])

  const steps = createMemo(() => {
    const enabled = (key: string) => current().rows.some((row) => row.strategy === key && row.enabled)

    return order()
      .filter((action) => action !== "reset" || enabled("autoReset"))
      .filter((action) => action !== "wait" || enabled("wait"))
      .map((action) => language.t(`quota.strategy.action.${action}`))
      .join(language.direction() === "rtl" ? " ← " : " → ")
  })

  const [advanced, expand] = createSignal(false)
  const [drag, dragging] = createSignal<number>()

  const move = (from: number, to: number) => {
    const items = order().slice()
    const saved = policy()?.order

    if (!saved || from === to || to < 0 || to >= items.length) return

    items.splice(to, 0, ...items.splice(from, 1))
    // Keep the hidden action in its saved slot for workspaces without Go.
    const position = saved.indexOf("free")

    if (position >= 0 && !items.includes("free")) items.splice(position, 0, "free")
    dispatch({ type: "change", change: { order: items } })
  }

  const controller = new AbortController()
  const help = createUniqueId()

  const scopes: Scope[] = props.directory
    ? props.sessionID
      ? ["global", "project", "session"]
      : ["global", "project"]
    : ["global"]

  const labels = {
    global: "settings.memory.global",
    project: "command.category.project",
    session: "command.category.session",
    parent: "quota.strategy.parent",
    folder: "deepLink.open.folder",
  } as const

  const dispatch = (event: Event) => {
    const previous = state()
    const next = transition(previous, event)

    if (previous === next) return
    setState(next)

    if (next.type !== "loading" && next.type !== "saving") return
    const attempt = next.attempt

    void sdk.api.experimental.usage
      .strategies(
        {
          scope: next.scope,
          location: next.scope !== "global" && props.directory ? { directory: props.directory } : undefined,
          sessionID: next.scope === "session" ? props.sessionID : undefined,
          change: next.type === "saving" ? next.change : undefined,
        },
        { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) },
      )
      .then(
        (response) => dispatch({ type: "result", attempt, rows: response.data }),
        () => dispatch({ type: "result", attempt, rows: null }),
      )
  }

  onMount(() => dispatch({ type: "load", scope: props.initial ?? "global" }))
  onCleanup(() => {
    dispatch({ type: "disposed" })
    controller.abort()
  })

  return (
    <div
      data-scrollable={props.inline ? undefined : ""}
      class="flex min-h-0 w-full flex-col gap-3 text-[13px] leading-5 text-v2-text-text-base [&>*]:shrink-0"
      classList={{ "overflow-y-auto px-4 pb-3": !props.inline }}
    >
      <Show when={policy()?.strategiesEnabled !== undefined && current().scope === "global"}>
        <div class="flex items-center justify-between gap-3 rounded-xl border border-v2-border-border-base p-3">
          <span class="font-medium">{language.t("quota.strategy.title")}</span>
          <Switch
            hideLabel
            checked={policy()?.strategiesEnabled === true}
            disabled={current().busy}
            onChange={(strategiesEnabled) => dispatch({ type: "change", change: { strategiesEnabled } })}
          >
            {language.t("quota.strategy.title")}
          </Switch>
        </div>
      </Show>
      <Show when={policy()?.strategiesEnabled === false}>
        <p role="status" class="text-13-regular text-v2-text-text-muted">
          {language.t("quota.strategy.off")}
        </p>
      </Show>
      <Show when={props.inline}>
        <SubscriptionDetails directory={props.directory} onGo={setGo} onProviders={setProviders} order={priority()} />
      </Show>
      <Show when={!props.inline}>
        <div class="flex flex-wrap gap-1">
          <For each={scopes}>
            {(scope) => (
              <Button
                variant={scope === current().scope ? "neutral" : "ghost"}
                aria-pressed={scope === current().scope}
                disabled={current().busy}
                onClick={() => dispatch({ type: "load", scope })}
              >
                {language.t(labels[scope])}
              </Button>
            )}
          </For>
        </div>
      </Show>
      <Show when={!props.inline && current().scope !== "global"}>
        <p class="text-v2-text-text-muted [overflow-wrap:anywhere]" dir="auto" title={props.directory}>
          {current().scope === "session"
            ? props.sessionTitle || language.t("command.category.session")
            : props.projectName || props.directory}
        </p>
      </Show>
      <Show when={current().busy && !current().rows.length}>
        <Loader />
      </Show>
      <Show when={current().failed}>
        <p role="alert">{language.t("quota.strategy.failed")}</p>
        <Button variant="ghost" onClick={() => dispatch({ type: "load", scope: current().scope })}>
          {language.t("common.retry")}
        </Button>
      </Show>
      <Show when={policy() && policy()?.strategiesEnabled === undefined}>
        <p role="alert">{language.t("session.error.incompatible")}</p>
      </Show>
      <Show when={policy()?.strategiesEnabled}>
        <Show when={policy()}>
          {(active) => (
            <>
              <label class="flex flex-wrap items-center justify-between gap-2 font-medium">
                {language.t("quota.strategy.profile")}
                <select
                  class="max-w-full rounded-md border border-v2-border-border-strong px-2 py-1"
                  disabled={current().busy}
                  value={active().profile}
                  onChange={(event) => {
                    const profile = profiles.find((item) => item === event.currentTarget.value)

                    if (profile) dispatch({ type: "change", change: { profile } })
                  }}
                >
                  <For each={profiles}>
                    {(profile) => (
                      <option value={profile} selected={active().profile === profile}>
                        {language.t(`quota.strategy.${profile}`)}
                      </option>
                    )}
                  </For>
                </select>
              </label>
              <p class="text-12-regular text-v2-text-text-muted">{language.t("quota.strategy.autosave")}</p>
              <Show when={current().scope !== "global"}>
                <div class="flex flex-wrap items-center justify-between gap-1 text-v2-text-text-muted">
                  <span>{language.t(labels[active().source])}</span>
                  <button
                    type="button"
                    class="enabled:underline"
                    disabled={current().busy || active().source !== current().scope}
                    onClick={() => dispatch({ type: "change", change: { profile: null } })}
                  >
                    {language.t(
                      active().source === current().scope ? "quota.strategy.inherit" : "quota.strategy.inherited",
                    )}
                  </button>
                </div>
              </Show>
              <p class="text-v2-text-text-muted" aria-live="polite">
                {active().profile === "manual"
                  ? language.t("quota.strategy.description.manual")
                  : language.t("quota.strategy.exhausted", { steps: steps() ?? "" })}
              </p>
              <Show when={go() === false}>
                <details name={help}>
                  <summary class="cursor-pointer font-medium">{language.t("quota.strategy.freeLimits")}</summary>
                  <p class="mt-1 text-v2-text-text-muted">{language.t("quota.strategy.freeFallback")}</p>
                </details>
              </Show>
              <Show when={priority().length || active().providers}>
                <section class="flex flex-col gap-2 rounded-xl border border-v2-border-border-base p-3">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="text-13-medium">{language.t("quota.strategy.providers")}</h3>
                    <span class="text-12-regular text-v2-text-text-muted">
                      {active().providersSource
                        ? language.t(labels[active().providersSource!])
                        : language.t("common.default")}
                    </span>
                  </div>
                  <p class="text-12-regular text-v2-text-text-muted">{language.t("quota.strategy.providersHint")}</p>
                  <ol class="flex flex-col gap-1">
                    <For each={priority()}>
                      {(id, index) => (
                        <li
                          draggable={!current().busy}
                          class="flex cursor-grab items-center gap-2 rounded-lg border border-v2-border-border-base bg-v2-background-bg-layer-02 px-2 py-1"
                          onDragStart={(event) => {
                            event.dataTransfer?.setData("text/plain", providers().get(id) ?? id)
                            grab(id)
                          }}
                          onDragEnd={() => grab(undefined)}
                          onDragOver={(event) => {
                            if (grabbed()) event.preventDefault()
                          }}
                          onDrop={(event) => {
                            event.preventDefault()
                            const source = grabbed()

                            if (source) reorder(source, index())
                            grab(undefined)
                          }}
                        >
                          <span class="text-v2-text-text-muted" aria-hidden="true">
                            ⠿ {index() + 1}
                          </span>
                          <ProviderIcon id={id} width={16} height={16} />
                          <bdi class="min-w-0 flex-1 [overflow-wrap:anywhere]">{providers().get(id)}</bdi>
                          <Show
                            when={!["openai", "google-ai-plan", "zai-coding-plan", "zhipuai-coding-plan"].includes(id)}
                          >
                            <span
                              class="text-12-regular text-v2-text-text-muted"
                              title={language.t("quota.strategy.metered")}
                            >
                              {language.t("quota.strategy.manual")}
                            </span>
                          </Show>
                          <For each={[-1, 1]}>
                            {(offset) => (
                              <Button
                                variant="ghost"
                                disabled={
                                  current().busy || index() + offset < 0 || index() + offset >= priority().length
                                }
                                aria-label={`${language.t(offset < 0 ? "sidebar.recent.moveUp" : "sidebar.recent.moveDown")} · ${providers().get(id)}`}
                                onClick={() => reorder(id, index() + offset)}
                              >
                                {offset < 0 ? "↑" : "↓"}
                              </Button>
                            )}
                          </For>
                        </li>
                      )}
                    </For>
                  </ol>
                  <Show when={active().providersSource === current().scope}>
                    <Button
                      class="self-start"
                      variant="ghost"
                      disabled={current().busy}
                      onClick={() => dispatch({ type: "change", change: { providers: null } })}
                    >
                      {language.t(current().scope === "global" ? "common.default" : "quota.strategy.inherit")}
                    </Button>
                  </Show>
                </section>
              </Show>
              <Show when={active().profile === "custom"}>
                <p class="text-v2-text-text-muted">{language.t("quota.strategy.description.custom")}</p>
                <ol class="flex flex-col gap-1">
                  <For each={order()}>
                    {(action, index) => (
                      <li
                        draggable={!current().busy}
                        class="flex cursor-grab items-center gap-2 rounded-md border border-v2-border-border-base px-2 py-1"
                        onDragStart={() => dragging(index())}
                        onDragEnd={() => dragging(undefined)}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.preventDefault()
                          const from = drag()

                          if (from !== undefined) move(from, index())
                        }}
                      >
                        <span aria-hidden="true">☰</span>
                        <span class="flex-1">{language.t(`quota.strategy.action.${action}`)}</span>
                        <Button
                          variant="ghost"
                          disabled={current().busy || index() === 0}
                          aria-label={language.t("sidebar.recent.moveUp")}
                          onClick={() => move(index(), index() - 1)}
                        >
                          ↑
                        </Button>
                        <Button
                          variant="ghost"
                          disabled={current().busy || index() === order().length - 1}
                          aria-label={language.t("sidebar.recent.moveDown")}
                          onClick={() => move(index(), index() + 1)}
                        >
                          ↓
                        </Button>
                      </li>
                    )}
                  </For>
                </ol>
                <button
                  type="button"
                  class="self-start enabled:underline"
                  disabled={active().orderInherited || current().busy}
                  onClick={() => dispatch({ type: "change", change: { order: null } })}
                >
                  {language.t(
                    current().scope === "global"
                      ? "common.default"
                      : active().orderInherited
                        ? "quota.strategy.inherited"
                        : "quota.strategy.inherit",
                  )}
                </button>
              </Show>
            </>
          )}
        </Show>
        <For
          each={current().rows.toSorted(
            (a, b) => Number(b.strategy === "autoReset") - Number(a.strategy === "autoReset"),
          )}
        >
          {(row) => (
            <>
              <Show when={row.strategy === "status"}>
                <button
                  type="button"
                  class="self-start font-medium"
                  aria-expanded={advanced()}
                  onClick={() => expand(!advanced())}
                >
                  {advanced() ? "▾ " : "▸ "}
                  {language.t("quota.strategy.advanced")}
                </button>
              </Show>
              <Show when={row.strategy === "autoReset" || advanced()}>
                <div class="flex items-start justify-between gap-3">
                  <div class="flex min-w-0 flex-col items-start">
                    <details name={help} class="group">
                      <summary class="flex cursor-pointer list-none items-start gap-1.5 rounded-sm">
                        <span>{language.t(`quota.strategy.${row.strategy}`)}</span>
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 16 16"
                          class="mt-0.5 size-4 shrink-0 text-v2-text-text-muted group-hover:text-v2-text-text-base group-open:text-v2-text-text-base"
                        >
                          <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.25" />
                          <circle cx="8" cy="5" r=".9" fill="currentColor" />
                          <path
                            d="M8 7.5v3.6"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.4"
                            stroke-linecap="round"
                          />
                        </svg>
                      </summary>
                      <p class="mt-1 text-v2-text-text-muted">{language.t(`quota.strategy.help.${row.strategy}`)}</p>
                    </details>
                    <Show when={current().scope !== "global"}>
                      <button
                        type="button"
                        disabled={row.inherited || current().busy}
                        aria-label={`${language.t(row.inherited ? "quota.strategy.inherited" : "quota.strategy.inherit")}: ${language.t(`quota.strategy.${row.strategy}`)}`}
                        class="text-11-regular text-v2-text-text-muted enabled:underline"
                        onClick={() =>
                          dispatch({
                            type: "change",
                            change: { strategy: row.strategy, enabled: null, forProfile: policy()?.profile },
                          })
                        }
                      >
                        {language.t(row.inherited ? "quota.strategy.inherited" : "quota.strategy.inherit")}
                        <Show when={row.strategy === "autoReset" && row.inherited && policy()?.resetSource}>
                          {(source) => ` · ${language.t(labels[source()])}`}
                        </Show>
                      </button>
                    </Show>
                  </div>
                  <Switch
                    class="mt-0.5 shrink-0"
                    hideLabel
                    checked={row.enabled}
                    disabled={current().busy}
                    onChange={(enabled) =>
                      dispatch({
                        type: "change",
                        change: { strategy: row.strategy, enabled, forProfile: policy()?.profile },
                      })
                    }
                  >
                    {language.t(`quota.strategy.${row.strategy}`)}
                  </Switch>
                </div>
                <Show when={row.strategy === "autoReset"}>
                  <Show
                    when={resetPriority()}
                    fallback={<p class="text-v2-text-text-muted">{language.t("quota.strategy.resetScope")}</p>}
                  >
                    {(priority) => (
                      <div class="flex flex-col gap-1" aria-live="polite">
                        <p>{priority()}</p>
                        <Show when={!row.enabled}>
                          <p class="text-v2-text-text-muted">{language.t("quota.strategy.sameOrder")}</p>
                        </Show>
                      </div>
                    )}
                  </Show>
                  <Show when={advanced() || row.enabled}>
                    <p class="text-v2-text-text-muted">{language.t("quota.strategy.note")}</p>
                  </Show>
                </Show>
                <Show when={row.wait}>
                  {(limit) => (
                    <form
                      class="flex flex-wrap items-center gap-2"
                      onSubmit={(event) => {
                        event.preventDefault()
                        const minutes = Number(new FormData(event.currentTarget).get("minutes"))

                        dispatch({ type: "change", change: { minutes } })
                      }}
                    >
                      <label class="flex flex-wrap items-center gap-2">
                        {language.t("quota.strategy.minutes")}
                        <input
                          type="number"
                          name="minutes"
                          required
                          min="1"
                          max="10080"
                          step="1"
                          value={limit().minutes}
                          disabled={current().busy}
                          class="h-7 w-20 rounded-md border border-v2-border-border-strong px-2 tabular-nums"
                        />
                      </label>
                      <Button type="submit" variant="neutral" disabled={current().busy}>
                        {language.t("common.save")}
                      </Button>
                      <button
                        type="button"
                        disabled={limit().inherited || current().busy}
                        class="text-11-regular text-v2-text-text-muted enabled:underline"
                        onClick={() => dispatch({ type: "change", change: { minutes: null } })}
                      >
                        {current().scope === "global"
                          ? language.t("common.default")
                          : language.t(limit().inherited ? "quota.strategy.inherited" : "quota.strategy.inherit")}
                      </button>
                    </form>
                  )}
                </Show>
              </Show>
            </>
          )}
        </For>
      </Show>
      <Show when={!props.inline}>
        <SubscriptionDetails directory={props.directory} onGo={setGo} onProviders={setProviders} order={priority()} />
      </Show>
    </div>
  )
}
