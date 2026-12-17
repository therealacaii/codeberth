import { BuiltinRepositories } from "@opencode/plugin/gui/builtin"
import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogBody, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { Icon } from "@opencode/ui/icon"
import { Menu } from "@opencode/ui/menu"
import { Switch } from "@opencode/ui/switch"
import { SettingsRow } from "@/settings/row"
import { displayName } from "@opencode/ui/project-avatar"
import { useQueries, useQuery } from "@tanstack/solid-query"
import { useLocation, useNavigate } from "@solidjs/router"
import { createMemo, createSignal, For, Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { usePluginHost } from "@/runtime/plugin/host"
import { ServerConnection, useServers } from "@/runtime/server/registry"
import { useGlobal } from "@/runtime/server/runtime"

import { destinations, github, repositoryURL } from "./forge"
import { AccountControls, RepositoryAccountPicker, useAccounts } from "./accounts"
import { Work } from "./work"
import { Status } from "./actions"
import { RepositoryMarks } from "./marks"

const links = destinations(github)

function SettingsAccounts() {
  const access = useAccounts()

  return (
    <div class="mt-4">
      <AccountControls access={access} settings />
    </div>
  )
}

function useProjects() {
  const global = useGlobal()
  const servers = useServers()

  return createMemo(() =>
    servers.visible.filter(ServerConnection.builtin).flatMap((conn) => {
      const server = ServerConnection.key(conn)

      return (
        global
          .serverCtx(server)
          ?.projects.list()
          .flatMap((project) =>
            project.id && project.vcs === "git"
              ? [
                  {
                    server,
                    id: project.id,
                    key: `${server}\0${project.id}`,
                    directory: project.worktree,
                    name: displayName(project),
                  },
                ]
              : [],
          ) ?? []
      )
    }),
  )
}

export function Integrations() {
  const language = useLanguage()
  const projects = useProjects()
  const repo = useGlobal().repositories

  return (
    <>
      <div class="settings-tab-header">
        <h2 class="settings-tab-title">{language.t("dialog.provider.title")}</h2>
      </div>
      <div class="settings-tab-body">
        <section class="settings-section">
          <h3 class="settings-section-title">GitHub</h3>
          <SettingsRow title={language.t("repositories.enable")} description={language.t("repositories.hint")}>
            <Switch hideLabel checked={repo.state.enabled} onChange={(enabled) => repo.set("enabled", enabled)}>
              {language.t("repositories.enable")}
            </Switch>
          </SettingsRow>
          <Show when={repo.state.enabled}>
            <SettingsAccounts />
            <h3 class="settings-section-title mt-5">{language.t("settings.tab.projects")}</h3>
            <For each={projects()} fallback={<p>{language.t("settings.projects.empty")}</p>}>
              {(project) => (
                <SettingsRow
                  title={project.name}
                  description={
                    <bdi class="block truncate" title={project.directory}>
                      {project.directory}
                    </bdi>
                  }
                >
                  <Switch
                    hideLabel
                    checked={repo.active(project.key)}
                    onChange={(enabled) => repo.set("excluded", project.key, !enabled)}
                  >
                    {project.name}
                  </Switch>
                </SettingsRow>
              )}
            </For>
          </Show>
        </section>
      </div>
    </>
  )
}

export function Repositories() {
  const language = useLanguage()
  const platform = usePlatform()
  const navigate = useNavigate()
  const repo = useGlobal().repositories
  const projects = useProjects()
  const host = usePluginHost()
  const api = () => host.items(BuiltinRepositories)[0]?.value
  const eligible = createMemo(() => projects().filter((project) => repo.active(project.key)))

  const projectKey = () => eligible().find((project) => project.key === repo.state.project)?.key
  const selected = () => (["", "shared", "favorites"].includes(repo.state.project) ? repo.state.project : "local")

  const access = useAccounts()
  const remote = () => selected() !== "local" && selected() !== "favorites"
  const [kind, setKind] = createSignal("all")
  const location = useLocation()
  const query = location.query
  const head = Array.isArray(query.head) ? undefined : query.head

  const target = repo.target
  const select = repo.visit

  if (query.repo && !Array.isArray(query.repo) && /^[\w-]+\/(?!\.{1,2}$)[\w.-]+$/.test(query.repo)) {
    if (head) select({ name: query.repo, kind: "changes" })

    if (!head && query.issue && !Array.isArray(query.issue) && /^[1-9]\d{0,14}$/.test(query.issue))
      select({ name: query.repo, kind: query.kind === "changes" ? "changes" : "issues", number: Number(query.issue) })
  }

  const initial = target()

  const login = (name: string) => repo.state.accounts?.[name.toLowerCase()] || access.current()
  const identity = () => access.connected().find((user) => user.login === login(target()?.name ?? ""))?.login

  const account = useQuery(() => ({
    ...access.query(selected() === "local" ? undefined : access.current()),
    refetchInterval: (query) => {
      const data = query.state.data

      return !target() && query.state.status === "success" && data?.status === "ok" && data.remaining > 0
        ? 60000
        : false
    },
  }))

  const problem = () => {
    if (account.data?.status === "limited") return "repositories.limited"

    if (account.data?.status === "expired") return "provider.connect.command.expired"

    return "repositories.unavailable"
  }

  const catalog = createMemo(() => {
    const data = account.data

    return account.isSuccess && data?.status === "ok" && data.login === access.current() ? data : undefined
  })

  const items = createMemo(() => new Map(catalog()?.items.map((item) => [item.name.toLowerCase(), item])))

  const visible = createMemo(() =>
    remote() ? [] : eligible().filter((project) => !projectKey() || project.key === projectKey()),
  )

  const results = useQueries(() => ({
    queries: visible().map((project) => ({
      queryKey: ["github-checkout", project.directory],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api()?.read(project.directory, AbortSignal.any([signal, AbortSignal.timeout(8000)])),
      enabled: !!api(),
      retry: false,
    })),
  }))

  const matches = createMemo(() => {
    const search = repo.state.search.trim().toLowerCase()

    const local = visible().flatMap((project, index) =>
      repo.targets(project.key, results[index]?.data).map((name) => ({
        name,
        detail: [project.name, results[index]?.data?.branch].filter(Boolean).join(" · "),
      })),
    )

    const cloud = (catalog()?.items ?? [])
      .filter((entry) => kind() === "all" || (kind() === "private" ? entry.private : entry.fork))
      .filter(
        (entry) =>
          selected() === "shared" ||
          selected() === "favorites" ||
          entry.name.split("/")[0].toLowerCase() === access.current()?.toLowerCase(),
      )
      .map(({ name }) => ({ name, detail: "" }))

    const items =
      selected() === "favorites"
        ? [...cloud, ...local].filter((item) => repo.state.favorites?.[item.name.toLowerCase()])
        : remote()
          ? cloud
          : local

    const groups = Map.groupBy(items, (item) => item.name.toLowerCase())
    const rank = (name: string) => repo.pinRank(name) ?? Number.MAX_SAFE_INTEGER

    return Array.from(groups.values(), (group) => ({
      name: group[0].name,
      detail: [...new Set(group.map((item) => item.detail).filter(Boolean))].join(" · "),
    }))
      .filter((item) => `${item.detail} ${item.name}`.toLowerCase().includes(search))
      .sort((a, b) => rank(a.name) - rank(b.name))
  })

  return (
    <section
      aria-label={language.t("repositories.title")}
      class="mx-auto flex h-full min-h-0 w-full flex-col gap-4 px-6 py-6"
      classList={{ "max-w-4xl": !!target(), "max-w-5xl": !target() }}
    >
      <Show when={!target() || !identity()}>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h1 class="flex items-center gap-2 text-18-medium">
            <Icon name="github" size="large" />
            {language.t("repositories.title")}
            <Show when={!target() && matches().length}>
              <span class="text-13-regular text-v2-text-text-muted">{matches().length}</span>
            </Show>
          </h1>
          <Button variant="ghost" onClick={() => (target() ? select(undefined) : navigate(-1))}>
            {language.t("common.goBack")}
          </Button>
        </div>
      </Show>
      <Show
        when={target()}
        keyed
        fallback={
          <>
            <div
              class="min-h-0 overflow-y-auto flex flex-col gap-3 rounded-xl border border-v2-border-border-base bg-v2-background-bg-layer-01 p-4"
              data-scrollable
            >
              <AccountControls access={access} />
              <div class="flex flex-wrap gap-2">
                <select
                  class="min-w-0 max-w-full rounded-md border border-v2-border-border-base bg-transparent p-2 text-13-regular"
                  aria-label={language.t("command.category.project")}
                  onChange={(event) => {
                    repo.set("project", event.currentTarget.value)
                    repo.set("search", "")
                    setKind("all")
                  }}
                >
                  <option value="" disabled={!access.current()} selected={!selected()}>
                    {language.t("repositories.mine")}
                  </option>
                  <option value="favorites" selected={selected() === "favorites"}>
                    {language.t("dialog.model.favorites")}
                  </option>
                  <option value="shared" disabled={!access.current()} selected={selected() === "shared"}>
                    {language.t("repositories.shared")}
                  </option>
                  <option value="local" selected={selected() === "local"}>
                    {language.t("repositories.local")}
                  </option>
                </select>
                <label class="flex min-w-36 flex-1 items-center gap-2 rounded-md border border-v2-border-border-base px-2 focus-within:ring-1">
                  <Icon name="magnifying-glass" class="shrink-0 text-v2-icon-icon-muted" />
                  <input
                    type="search"
                    disabled={remote() && !access.current()}
                    class="min-w-0 flex-1 bg-transparent py-2 text-13-regular outline-none"
                    placeholder={language.t("common.search.placeholder")}
                    aria-label={language.t("common.search.placeholder")}
                    value={repo.state.search}
                    onInput={(event) => repo.set("search", event.currentTarget.value)}
                  />
                </label>
                <Show when={remote() && access.current()}>
                  <label class="flex min-w-0 items-center gap-1 rounded-md border border-v2-border-border-base px-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-v2-border-border-focus">
                    <Icon name="sliders" class="shrink-0 text-v2-icon-icon-muted" />
                    <select
                      class="min-w-0 bg-transparent py-2 text-13-regular focus-visible:outline-0"
                      aria-label={language.t("work.filters")}
                      onChange={(event) => setKind(event.currentTarget.value)}
                    >
                      <option value="all" selected={kind() === "all"}>
                        {language.t("navigation.setting.show.all")}
                      </option>
                      <option value="private" selected={kind() === "private"}>
                        {language.t("repositories.private")}
                      </option>
                      <option value="fork" selected={kind() === "fork"}>
                        {language.t("repositories.fork")}
                      </option>
                    </select>
                  </label>
                </Show>
                <Show when={repo.state.search || (remote() && kind() !== "all")}>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      repo.set("search", "")
                      setKind("all")
                    }}
                  >
                    <Icon name="close" size="small" />
                    {language.t("common.reset")}
                  </Button>
                </Show>
              </div>
              <Show when={selected() === "local" && eligible().length}>
                <select
                  class="max-w-full rounded-md border border-v2-border-border-base bg-transparent p-2 text-13-regular"
                  aria-label={language.t("repositories.local")}
                  onChange={(event) => repo.set("project", event.currentTarget.value)}
                >
                  <option value="local" selected={!projectKey()}>
                    {language.t("navigation.setting.show.all")}
                  </option>
                  <For each={eligible()}>
                    {(project) => (
                      <option value={project.key} title={project.directory} selected={project.key === projectKey()}>
                        {project.name}
                      </option>
                    )}
                  </For>
                </select>
              </Show>
              <Show when={projectKey()} keyed>
                {(key) => (
                  <Binding
                    project={key}
                    choices={[
                      ...new Set([
                        ...repo.targets(key, results[0]?.data),
                        ...(results[0]?.data?.repositories ?? []),
                        ...(catalog()?.items.map((entry) => entry.name) ?? []),
                      ]),
                    ]}
                  />
                )}
              </Show>
            </div>
            <div data-scrollable class="min-h-0 flex-1 overflow-y-auto">
              <Show when={account.isError || (account.data && account.data.status !== "ok")}>
                <p role="alert" class="mb-2 text-13-regular">
                  {language.t(problem())}
                </p>
              </Show>
              <Show
                when={
                  account.isError ||
                  (account.data && account.data.status !== "ok") ||
                  results.some((result) => result.isError)
                }
              >
                <Button
                  variant="neutral"
                  title={language.t("common.requestFailed")}
                  disabled={!api()}
                  onClick={() => {
                    if (access.current() && selected() !== "local") void account.refetch()
                    results.forEach((result) => void result.refetch())
                  }}
                >
                  {language.t("common.retry")}
                </Button>
              </Show>
              <For
                each={matches()}
                fallback={
                  <Show when={!remote() || catalog() || account.isFetching || access.accounts.isFetching}>
                    <p role="status" class="text-13-regular text-v2-text-text-muted">
                      {language.t(
                        !api() ||
                          (remote() && (account.isFetching || access.accounts.isFetching)) ||
                          results.some((result) => result.isFetching)
                          ? "common.loading"
                          : !repo.state.search.trim() && (!remote() || kind() === "all")
                            ? "repositories.empty"
                            : "session.search.noResults",
                      )}
                    </p>
                  </Show>
                }
              >
                {(item) => {
                  const url = repositoryURL(github, item.name)
                  const result = () => items().get(item.name.toLowerCase())
                  const key = () => `${catalog()?.login}/${item.name}`.toLowerCase()
                  const version = () => (result()?.checks === "in_progress" ? undefined : result()?.checkVersion)
                  const viewed = () => !!version() && repo.state.viewed?.[key()] === version()
                  const checks = () => (viewed() ? undefined : result()?.checks)
                  const label = () => language.t(viewed() ? "repositories.restoreResult" : "repositories.markViewed")

                  const open = ({ label, path }: (typeof links)[number]) => {
                    if (!login(item.name)) return platform.openExternal(`${url}/${path}`)

                    select({
                      name: item.name,
                      kind: path === "issues" ? "issues" : "changes",
                      actions: path === "actions",
                      review: label === "repositories.reviews",
                    })
                  }

                  return (
                    <div
                      class="@container mb-2 flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2.5 last:mb-0"
                      classList={{
                        "border-v2-border-border-base bg-v2-background-bg-layer-01": !checks(),
                        "border-v2-state-fg-danger/50 bg-v2-state-fg-danger/10": checks() === "failure",
                        "border-v2-state-fg-warning/50 bg-v2-state-fg-warning/10": checks() === "in_progress",
                        "border-v2-state-fg-success/50 bg-v2-state-fg-success/10": checks() === "success",
                      }}
                    >
                      <RepositoryMarks name={item.name} />
                      <div class="flex min-w-0 flex-[1_1_8rem] flex-col gap-1">
                        <button
                          type="button"
                          class="flex min-w-0 items-center gap-2 text-start hover:underline"
                          title={url}
                          onClick={() => platform.openExternal(url)}
                        >
                          <span class="min-w-0">
                            <bdi dir="ltr" class="block truncate text-14-medium">
                              <span class="text-v2-text-text-muted">{item.name.split("/")[0]}/</span>
                              {item.name.split("/")[1]}
                            </bdi>
                            <Show when={item.detail}>
                              <bdi class="block truncate text-12-regular text-v2-text-text-muted" title={item.detail}>
                                {item.detail}
                              </bdi>
                            </Show>
                          </span>
                          <Icon name="arrow-up-right" size="small" class="shrink-0 text-v2-icon-icon-muted" />
                        </button>
                        <RepositoryAccountPicker name={item.name} access={access} items={items()} />
                      </div>
                      <div role="group" aria-label={item.name} class="flex flex-wrap items-center gap-1 whitespace-nowrap">
                        <Show when={checks()}>
                          {(state) => (
                            <button
                              class="inline-flex h-6 items-center rounded-md text-12-medium hover:bg-v2-overlay-simple-overlay-hover"
                              title={language.t("repositories.checks")}
                              onClick={() => select({ name: item.name, kind: "changes", actions: true })}
                            >
                              <Status value={state()} badge />
                            </button>
                          )}
                        </Show>
                        <Show when={version()}>
                          <button
                            type="button"
                            class="flex size-7 items-center justify-center rounded-md text-v2-icon-icon-muted hover:bg-v2-overlay-simple-overlay-hover aria-pressed:bg-v2-overlay-simple-overlay-hover"
                            title={label()}
                            aria-label={`${label()} · ${item.name}`}
                            aria-pressed={viewed()}
                            onClick={() => repo.markViewed(key(), viewed() ? undefined : version())}
                          >
                            <Icon name={viewed() ? "circle-check" : "check"} size="small" />
                          </button>
                        </Show>
                        <div class="hidden items-center gap-1 @[750px]:flex">
                          <For each={links}>
                            {(link) => (
                              <Button
                                size="small"
                                variant="neutral"
                                title={login(item.name) ? language.t(link.label) : `${url}/${link.path}`}
                                aria-label={`${language.t(link.label)} · ${item.name}`}
                                onClick={() => open(link)}
                              >
                                {language.t(link.label)}
                                <Show when={!login(item.name)}>
                                  <Icon name="arrow-up-right" size="small" class="text-v2-icon-icon-muted" />
                                </Show>
                              </Button>
                            )}
                          </For>
                        </div>
                        <Menu gutter={4} placement="bottom-end">
                          <Menu.Trigger
                            class="flex size-7 items-center justify-center rounded-md hover:bg-v2-overlay-simple-overlay-hover @[750px]:hidden"
                            aria-label={`${language.t("common.moreOptions")} · ${item.name}`}
                          >
                            <Icon name="menu" size="small" />
                          </Menu.Trigger>
                          <Menu.Portal>
                            <Menu.Content>
                              <For each={links}>
                                {(link) => (
                                  <Menu.Item onSelect={() => open(link)}>
                                    {language.t(link.label)}
                                    <Show when={!login(item.name)}>
                                      <Icon name="arrow-up-right" size="small" />
                                    </Show>
                                  </Menu.Item>
                                )}
                              </For>
                            </Menu.Content>
                          </Menu.Portal>
                        </Menu>
                      </div>
                    </div>
                  )
                }}
              </For>
            </div>
            <Show when={catalog()}>
              {(data) => (
                <p class="text-12-regular text-v2-text-text-muted tabular-nums">
                  <bdi dir="ltr">GraphQL · @{data().login}</bdi> ·{" "}
                  {language.t("repositories.quota", {
                    remaining: String(data().remaining),
                    reset: new Date(data().reset).toLocaleString(language.intl()),
                  })}
                </p>
              )}
            </Show>
          </>
        }
      >
        {(entry) => (
          <Show
            when={identity()}
            keyed
            fallback={
              <>
                <AccountControls access={access} />
                <p role="status">
                  {language.t(access.accounts.isPending ? "common.loading" : "repositories.noAccess")}
                </p>
              </>
            }
          >
            {(user) => (
              <Work
                target={entry}
                publish={entry === initial ? head : undefined}
                login={user}
                projects={eligible()}
                select={select}
                back={() => select(undefined)}
              />
            )}
          </Show>
        )}
      </Show>
    </section>
  )
}

function Binding(props: { project: string; choices: string[] }) {
  const repo = useGlobal().repositories
  const language = useLanguage()
  const saved = () => repo.state.bindings?.[props.project] ?? ""
  const [draft, setDraft] = createSignal<string>()

  const name = () =>
    (draft() ?? saved())
      .trim()
      .replace(/^https:\/\/github\.com\//i, "")
      .replace(/\/$/, "")
      .replace(/\.git$/, "")

  const valid = () => /^[a-z\d][a-z\d-]{0,38}\/(?!\.{1,2}$)[\w.-]{1,100}$/i.test(name())

  function apply(value: string) {
    repo.bind(props.project, value)
    repo.set("search", "")
    setDraft(undefined)
  }

  return (
    <form
      class="flex flex-wrap items-center gap-2 text-13-regular"
      onSubmit={(event) => {
        event.preventDefault()

        if (valid()) apply(name())
      }}
    >
      <label class="flex min-w-0 flex-1 items-center gap-2">
        {language.t("repositories.binding")}
        <input
          class="min-w-0 flex-1 rounded-md border border-v2-border-border-base bg-transparent p-2"
          dir="ltr"
          list="github-project-choices"
          placeholder={language.t("common.default")}
          value={draft() ?? saved()}
          onInput={(event) => setDraft(event.currentTarget.value)}
          aria-invalid={!!draft() && !valid()}
        />
      </label>
      <datalist id="github-project-choices">
        <For each={props.choices}>{(choice) => <option value={choice} />}</For>
      </datalist>
      <Button type="submit" disabled={!valid() || name() === saved()}>
        {language.t("common.save")}
      </Button>
      <Button type="button" variant="ghost" disabled={!saved() && !draft()} onClick={() => apply("")}>
        {language.t("common.reset")}
      </Button>
    </form>
  )
}

export function RepositoryMenu(props: { project: string; directory: string; chat: string }) {
  const location = useLocation()
  const navigate = useNavigate()
  const repo = useGlobal().repositories
  const host = usePluginHost()
  const platform = usePlatform()
  const dialog = useDialog()
  const language = useLanguage()
  const api = () => host.items(BuiltinRepositories)[0]?.value

  const result = useQueries(() => ({
    queries: [
      {
        queryKey: ["github-checkout", props.directory],
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          api()?.read(props.directory, AbortSignal.any([signal, AbortSignal.timeout(8000)])),
        enabled: !!api() && repo.active(props.project),
        retry: false,
      },
    ],
  }))

  const targets = createMemo(() => repo.targets(props.project, result[0]?.data))

  const linked = createMemo(() => [
    ...new Set(
      [repo.state.links, repo.state.pulls].flatMap((records) =>
        Object.entries(records ?? {}).flatMap(([key, value]) =>
          value && key.startsWith(`${props.chat}\0`) ? [key.slice(props.chat.length + 1)] : [],
        ),
      ),
    ),
  ])

  return (
    <Show when={repo.active(props.project) && !!(targets().length || linked().length) && result[0]?.data}>
      {(checkout) => (
        <>
          <Menu.Separator />
          <For each={linked()}>
            {(name) => (
              <For each={["issues", "changes"] as const}>
                {(kind) => {
                  const number = () =>
                    (kind === "issues" ? repo.state.links : repo.state.pulls)?.[`${props.chat}\0${name}`]

                  return (
                    <Show when={number()}>
                      {(id) => (
                        <Menu.Item
                          onSelect={() =>
                            navigate(
                              `${location.pathname}?repositories=github&repo=${encodeURIComponent(name)}&kind=${kind}&issue=${id()}`,
                            )
                          }
                        >
                          {language.t(kind === "issues" ? "repositories.issues" : "repositories.pulls")} · {name} #
                          {id()}
                        </Menu.Item>
                      )}
                    </Show>
                  )
                }}
              </For>
            )}
          </For>
          <Show when={targets().length === 1}>
            <Show when={checkout().branch} keyed>
              {(branch) => (
                <Menu.Item
                  onSelect={async () => {
                    const name = targets()[0]
                    const login = repo.state.accounts?.[name.toLowerCase()] || repo.state.account

                    const accounts = await api()
                      ?.accounts(AbortSignal.timeout(8000))
                      .catch(() => [])

                    if (!repo.active(props.project)) return

                    if (
                      accounts?.some(
                        (user) =>
                          user.state === "connected" &&
                          !repo.state.disconnected?.[user.login] &&
                          (!login || login === user.login),
                      )
                    ) {
                      navigate(
                        `${location.pathname}?repositories=github&repo=${encodeURIComponent(name)}&head=${encodeURIComponent(branch)}`,
                      )

                      return
                    }

                    platform.openExternal(`https://github.com/${name}/compare/${encodeURIComponent(branch)}?expand=1`)
                  }}
                >
                  {language.t("repositories.create")}
                </Menu.Item>
              )}
            </Show>
            <Menu.Item
              onSelect={() => {
                const name = targets()[0]
                void dialog.show(() => <Issue chat={`${props.chat}\0${name}`} name={name} />)
              }}
            >
              {language.t("repositories.link")}{" "}
              {repo.state.links[`${props.chat}\0${targets()[0]}`] &&
                `#${repo.state.links[`${props.chat}\0${targets()[0]}`]}`}
            </Menu.Item>
          </Show>
          <Menu.Item
            onSelect={() => {
              repo.set("project", props.project)
              repo.visit()
              repo.set("search", "")
              navigate(`${location.pathname}?repositories=github`)
            }}
          >
            {language.t("repositories.open")}
          </Menu.Item>
        </>
      )}
    </Show>
  )
}

function Issue(props: { chat: string; name: string }) {
  const repo = useGlobal().repositories
  const platform = usePlatform()
  const dialog = useDialog()
  const language = useLanguage()
  const [number, setNumber] = createSignal(repo.state.links[props.chat] ?? "")
  const valid = () => /^[1-9]\d{0,14}$/.test(number())

  return (
    <Dialog size="normal" fit>
      <DialogHeader>
        <DialogTitleGroup title={language.t("repositories.link")} description={props.name} />
      </DialogHeader>
      <DialogBody>
        <form
          class="flex flex-wrap items-center gap-2 p-4"
          onSubmit={(event) => {
            event.preventDefault()

            if (number() && !valid()) return
            repo.link("issues", props.chat, number())
            dialog.close()
          }}
        >
          <input
            class="min-w-0 flex-1 rounded-md border border-v2-border-border-base bg-transparent p-2"
            aria-label={language.t("repositories.issues")}
            inputmode="numeric"
            placeholder="#"
            value={number()}
            onInput={(event) => setNumber(event.currentTarget.value.trim().replace(/^#/, ""))}
          />
          <Button
            type="button"
            variant="ghost"
            disabled={!valid()}
            onClick={() => platform.openExternal(`https://github.com/${props.name}/issues/${number()}`)}
          >
            {language.t("common.open")}
          </Button>
          <Button type="submit" disabled={!!number() && !valid()}>
            {language.t(number() ? "common.save" : "common.reset")}
          </Button>
        </form>
      </DialogBody>
    </Dialog>
  )
}
