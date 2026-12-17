import { BuiltinRepositories, type RepositoryAccess, type RepositoryAccount } from "@opencode/plugin/gui/builtin"
import { Button } from "@opencode/ui/button"
import { Icon } from "@opencode/ui/icon"
import { TextInput } from "@opencode/ui/text-input"
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/solid-query"
import { createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import { usePlatform } from "@/runtime/platform/platform"
import { useLanguage } from "@/runtime/i18n/language"
import { usePluginHost } from "@/runtime/plugin/host"
import { useGlobal } from "@/runtime/server/runtime"

const key = ["repository-access", "github.com"]

const deviceURL = "https://github.com/login/device"

const errors = {
  restore: "repositories.restore",
  cancelled: "repositories.cancelled",
  denied: "repositories.denied",
  expired: "provider.connect.console.expired",
  failed: "provider.connect.console.startFailed",
  unverified: "provider.connect.console.statusFailed",
  unsecured: "repositories.unsecured",
} as const

const policy = {
  retry: false,
  staleTime: 60_000,
  gcTime: 60_000,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
}

export function useAccounts(lazy = false) {
  const repo = useGlobal().repositories
  const host = usePluginHost()
  const api = () => host.items(BuiltinRepositories)[0]?.value
  const client = useQueryClient()

  const identities = () => ({
    ...policy,
    queryKey: [...key, "accounts"],
    queryFn: ({ signal }: { signal: AbortSignal }) => api()!.accounts(signal),
  })

  const accounts = useQuery(() => ({ ...identities(), enabled: !lazy && repo.state.enabled && !!api() }))

  async function resolve(name: string) {
    if (!repo.state.enabled || !api()) return
    const users = await client.fetchQuery(identities())
    const available = users.filter((user) => user.state === "connected" && !repo.state.disconnected?.[user.login])
    const login = repo.state.accounts?.[name.toLowerCase()] || repo.state.account

    if (login) return available.find((user) => user.login === login)?.login

    return (available.find((user) => user.active) ?? available[0])?.login
  }

  const all = createMemo(() => (accounts.isSuccess ? accounts.data : []))

  const connected = createMemo(() =>
    all().filter((user) => user.state === "connected" && !repo.state.disconnected?.[user.login]),
  )

  const current = createMemo(() => {
    if (repo.state.account) return connected().find((user) => user.login === repo.state.account)?.login

    return (connected().find((user) => user.active) ?? connected()[0])?.login
  })

  const query = (login: string | undefined) => ({
    ...policy,
    queryKey: [...key, "catalog", login],
    enabled: !!api() && repo.state.enabled && !!login && connected().some((user) => user.login === login),
    queryFn: ({ signal }: { signal: AbortSignal }) => api()!.catalog(login!, signal),
  })

  function refresh() {
    void client.resetQueries({ queryKey: key })
  }

  function toggle(user: RepositoryAccount) {
    const reconnect = !!repo.state.disconnected?.[user.login]
    client.removeQueries({ queryKey: [...key, "catalog", user.login] })
    repo.connect(user.login, reconnect)

    if (reconnect) void accounts.refetch()
  }

  async function verify(login: string, signal: AbortSignal) {
    const result = await accounts.refetch()
    const user = result.isSuccess && result.data.find((entry) => entry.login === login)

    if (!user || signal.aborted) return { state: "unverified" } as const

    if (user.state !== "connected") return { state: user.state }

    client.removeQueries({ queryKey: [...key, "catalog", user.login], type: "inactive" })
    repo.connect(user.login, true)
    repo.set("search", "")
    void client.invalidateQueries({ queryKey: [...key, "catalog", user.login] })

    return { state: "connected", login: user.login } as const
  }

  return { accounts, all, connected, current, query, refresh, toggle, api, verify, resolve, available: () => !!api() }
}

export function AccountControls(props: { access: ReturnType<typeof useAccounts>; settings?: boolean }) {
  const language = useLanguage()
  const repo = useGlobal().repositories
  const access = props.access
  const platform = usePlatform()
  const fetching = useIsFetching(() => ({ queryKey: key }))
  const [attempt, start] = createSignal<AbortController>()
  const [code, display] = createSignal("")
  const [problem, fail] = createSignal<keyof typeof errors>()
  const [confirmed, confirm] = createSignal("")
  const [browserFailed, setBrowserFailed] = createSignal(false)
  const [expanded, expand] = createSignal(!!props.settings)
  const open = () => expanded() || !!attempt() || (!access.current() && !access.accounts.isPending)
  const disconnected = (user: RepositoryAccount) => !!repo.state.disconnected?.[user.login]

  onCleanup(() => attempt()?.abort())

  async function openDevice() {
    const controller = attempt()
    const opened = await platform.openBrowser?.(deviceURL).catch(() => false)

    if (controller === attempt()) setBrowserFailed(!opened)
  }

  async function signIn() {
    const api = access.api()

    if (!api || attempt()) return

    const controller = new AbortController()

    start(controller)
    expand(true)
    fail(undefined)
    confirm("")
    setBrowserFailed(false)

    const result = await api
      .signIn((value) => {
        if (controller.signal.aborted || code()) return

        display(value)
        void openDevice()
      }, controller.signal)
      .catch(() => ({ status: "failed" }) as const)

    if (controller.signal.aborted) return

    display("")

    const outcome =
      result.status === "complete" ? await access.verify(result.login, controller.signal) : { state: result.status }

    if (controller.signal.aborted) return

    start(undefined)

    if (outcome.state !== "connected") return fail(outcome.state)

    confirm(outcome.login)
  }

  return (
    <div class="flex flex-wrap items-center gap-2 text-13-regular">
      <div class="flex flex-wrap items-center gap-2">
        <Show when={access.connected().length}>
          <select
            aria-label={language.t("settings.providers.tag.account")}
            class="min-w-0 max-w-full cursor-pointer rounded-md bg-transparent py-1 text-13-medium"
            disabled={!access.connected().length}
            onChange={(event) => {
              confirm("")
              repo.set("search", "")
              repo.connect(event.currentTarget.value, true)
            }}
          >
            <Show when={!access.current()}>
              <option value="" selected>
                {language.t("settings.providers.tag.account")}
              </option>
            </Show>
            <For each={access.connected()}>
              {(user) => (
                <option value={user.login} selected={user.login === access.current()}>
                  @{user.login}
                </option>
              )}
            </For>
          </select>
        </Show>
        <Button
          size="small"
          variant="ghost"
          title={language.t("repositories.refresh")}
          aria-label={language.t("repositories.refresh")}
          aria-busy={fetching() > 0}
          disabled={!access.available() || fetching() > 0}
          onClick={() => {
            confirm("")
            access.refresh()
          }}
        >
          <Icon name="outline-rotate-clockwise" classList={{ "motion-safe:animate-spin": fetching() > 0 }} />
        </Button>
      </div>
      <Show when={access.current() && !attempt()}>
        <Button size="small" variant="ghost" aria-expanded={open()} onClick={() => expand(!expanded())}>
          {language.t("settings.providers.account.group")}
          <Icon name="chevron-down" size="small" classList={{ "rotate-180": expanded() }} />
        </Button>
      </Show>
      <Show when={access.accounts.isError || !access.available()}>
        <p role="alert">{language.t("repositories.unavailable")}</p>
      </Show>
      <Show when={open()}>
        <div class="min-w-0 w-full border-y border-v2-border-border-base py-3">
          <For each={access.all()}>
            {(user) => (
              <div class="flex flex-wrap items-center gap-2 py-1">
                <bdi class="truncate text-13-medium">@{user.login}</bdi>
                <span class="text-12-regular text-v2-text-text-muted">
                  {language.t(
                    user.state === "expired"
                      ? "provider.connect.command.expired"
                      : user.state === "unsecured"
                        ? "repositories.unsecured"
                        : disconnected(user)
                          ? "repositories.disconnected"
                          : "dialog.provider.connected",
                  )}
                </span>
                <Show when={user.state === "connected"}>
                  <Button
                    class="ms-auto"
                    size="small"
                    variant="ghost"
                    disabled={!!attempt()}
                    onClick={() => {
                      confirm("")
                      access.toggle(user)
                    }}
                  >
                    {language.t(disconnected(user) ? "common.connect" : "common.disconnect")}
                  </Button>
                </Show>
              </div>
            )}
          </For>
          <div class="mt-2 flex flex-wrap items-center gap-2">
            <Show
              when={attempt()}
              fallback={
                <Button size="small" variant="neutral" disabled={!access.available()} onClick={signIn}>
                  <Icon name="github" />
                  {language.t(
                    problem()
                      ? "provider.connect.console.retry"
                      : access.current()
                        ? "dialog.provider.accounts.add"
                        : "dialog.mcp.signIn.open",
                    {
                      name: "GitHub",
                    },
                  )}
                </Button>
              }
            >
              <Show when={code()} fallback={<span role="status">{language.t("common.loading")}</span>}>
                <span>{language.t("provider.connect.console.deviceCode")}</span>
                <TextInput
                  class="!w-36"
                  aria-label={language.t("provider.connect.console.deviceCode")}
                  value={code()}
                  readOnly
                  showCopyButton
                />
                <Button size="small" variant="neutral" onClick={openDevice}>
                  {language.t("provider.connect.console.openBrowserAgain")}
                </Button>
                <Show when={browserFailed()}>
                  <p role="alert">{language.t("provider.connect.console.browserFailed")}</p>
                  <TextInput
                    class="!w-full"
                    value={deviceURL}
                    readOnly
                    showCopyButton
                    aria-label={language.t("provider.connect.console.copyLink")}
                  />
                </Show>
              </Show>
              <Button
                size="small"
                variant="ghost"
                onClick={() => {
                  attempt()?.abort()
                  start(undefined)
                  display("")
                  fail("cancelled")
                }}
              >
                {language.t("common.cancel")}
              </Button>
            </Show>
          </div>
          <Show when={confirmed() && confirmed() === access.current()}>
            <p role="status" class="mt-2 text-13-medium">
              {language.t("provider.connect.models.title", { provider: `GitHub · @${confirmed()}` })}
            </p>
          </Show>
          <Show when={problem()}>
            {(reason) => (
              <p role={reason() === "cancelled" ? "status" : "alert"} class="mt-2">
                {language.t(errors[reason()])}
              </p>
            )}
          </Show>
          <details class="mt-3" open={problem() === "failed" || access.accounts.isError}>
            <summary class="cursor-pointer text-12-regular text-v2-text-text-muted">GitHub CLI</summary>
            <p class="my-2 text-12-regular text-v2-text-text-muted">{language.t("repositories.login")}</p>
          </details>
        </div>
      </Show>
    </div>
  )
}

export function RepositoryAccountPicker(props: {
  name: string
  access: ReturnType<typeof useAccounts>
  items: ReadonlyMap<string, RepositoryAccess>
}) {
  const repo = useGlobal().repositories
  const language = useLanguage()
  const name = () => props.name.toLowerCase()
  const pinned = () => repo.state.accounts?.[name()]
  const choices = () => props.access.connected()
  const missing = () => pinned() && !choices().some((user) => user.login === pinned())
  const other = () => (pinned() && pinned() !== props.access.current() && !missing() ? pinned() : undefined)
  const query = useQuery(() => props.access.query(other()))

  const item = () => {
    if (missing()) return

    if (!other()) return props.items.get(name())
    const result = query.data

    if (query.isSuccess && result?.status === "ok" && result.login === other())
      return result.items.find((row) => row.name.toLowerCase() === name())
  }

  return (
    <div class="flex max-w-full flex-wrap items-center gap-2 text-12-regular text-v2-text-text-muted">
      <Show
        when={item()}
        fallback={
          <Show when={pinned()}>
            <span>{language.t(other() && query.isFetching ? "common.loading" : "repositories.noAccess")}</span>
          </Show>
        }
      >
        {(entry) => (
          <>
            <Show when={entry().private}>
              <span class="inline-flex items-center gap-1">
                <Icon name="lock" size="small" />
                {language.t("repositories.private")}
              </span>
            </Show>
            <Show when={entry().fork}>
              <span class="inline-flex items-center gap-1">
                <Icon name="branch" size="small" />
                {language.t("repositories.fork")}
              </span>
            </Show>
            <span>{language.t(`repositories.role.${entry().permission}`)}</span>
          </>
        )}
      </Show>
      <Show when={choices().length > 1 || pinned()}>
        <select
          class="min-w-0 max-w-full rounded border border-v2-border-border-base bg-transparent p-1"
          aria-label={`${language.t("settings.providers.tag.account")} · ${props.name}`}
          value={pinned() ?? ""}
          onChange={(event) => repo.assign(props.name, event.currentTarget.value)}
        >
          <option value="">
            {language.t("common.default")} {props.access.current() ? `@${props.access.current()}` : ""}
          </option>
          <Show when={missing()}>
            <option value={pinned()} disabled>
              @{pinned()}
            </option>
          </Show>
          <For each={choices()}>{(user) => <option value={user.login}>@{user.login}</option>}</For>
        </select>
      </Show>
    </div>
  )
}
