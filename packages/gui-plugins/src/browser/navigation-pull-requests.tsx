import { createSignal, For, Match, onCleanup, Show, Switch } from "solid-js"
import { createKeyed, createLatest, usePlugin } from "@opencode/plugin/gui"
import { Menu } from "@opencode/ui/menu"
import { MenuScroll } from "@opencode/ui/menu-scroll"
import type definition from "./index"
import type { createGitHubPRCache, LinkedPullRequest } from "./github-pr"
import { PrStatusIcon } from "./pr-status-icon"
import { PullRequestsCard } from "./session-pull-requests"

export default function NavigationPullRequests(props: {
  surface: "action" | "menu"
  requests: readonly LinkedPullRequest[]
  metadata: ReturnType<typeof createGitHubPRCache>
  readLatest: (signal: AbortSignal) => Promise<void>
}) {
  const ctx = usePlugin<typeof definition>()
  const [menuOpen, setMenuOpen] = createSignal(false)
  const loadMetadata = () => props.requests.forEach((pr) => props.metadata.load(pr.url))
  const leading = () => props.requests[0]
  const [visible, setVisible] = createSignal(false)

  createKeyed(() => props.surface === "action" && visible() && leading()?.url, props.metadata.load)

  const latest = createLatest(menuOpen, async (_open, signal) => {
    await props.readLatest(signal)

    if (!signal.aborted) loadMetadata()

    return true
  })

  return (
    <Show
      when={props.surface === "menu"}
      fallback={
        <PullRequestsCard
          compact
          requests={props.requests}
          metadata={props.metadata.read}
          status={leading() && props.metadata.read(leading().url)?.status}
          observeTrigger={(element) => {
            const observer = new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting ?? false))

            observer.observe(element)
            onCleanup(() => observer.disconnect())
          }}
          onOpen={loadMetadata}
          openLink={(url) => ctx.system.openExternal(url)}
        />
      }
    >
      <Menu.Sub gutter={4} overflowPadding={16} overlap open={menuOpen()} onOpenChange={setMenuOpen}>
        <Menu.SubTrigger>
          <PrStatusIcon />
          <span>{ctx.t("session.pullRequests")}</span>
        </Menu.SubTrigger>
        <Menu.Portal>
          <Menu.SubContent class="min-w-[220px] max-w-[min(320px,calc(100vw-16px))]">
            <Switch>
              <Match when={props.requests.length > 0}>
                <MenuScroll viewportClass="max-h-64">
                  <For each={props.requests}>
                    {(pr) => {
                      const metadata = () => props.metadata.read(pr.url)

                      return (
                        <Menu.Item onSelect={() => ctx.system.openExternal(pr.url)}>
                          <PrStatusIcon status={metadata()?.status} />
                          <span class="min-w-0">
                            <span class="block truncate">{metadata()?.title || pr.label || `#${pr.number}`}</span>
                            <span class="block truncate text-v2-text-text-muted" dir="ltr">
                              {pr.owner}/{pr.repo} #{pr.number}
                            </span>
                          </span>
                        </Menu.Item>
                      )
                    }}
                  </For>
                </MenuScroll>
              </Match>
              <Match when={latest.error}>
                <Menu.Item disabled>{ctx.t("pullRequests.unavailable")}</Menu.Item>
              </Match>
              <Match when={latest.loading || !latest.latest}>
                <Menu.Item disabled>{ctx.t("pullRequests.loading")}</Menu.Item>
              </Match>
              <Match when={latest.latest}>
                <Menu.Item disabled class="whitespace-normal">
                  {ctx.t("pullRequests.recentEmpty")}
                </Menu.Item>
              </Match>
            </Switch>
          </Menu.SubContent>
        </Menu.Portal>
      </Menu.Sub>
    </Show>
  )
}
