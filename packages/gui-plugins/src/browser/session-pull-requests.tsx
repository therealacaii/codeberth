import { HoverCard } from "@kobalte/core/hover-card"
import { For, Show, createSignal, createUniqueId } from "solid-js"
import { IconButton } from "@opencode/ui/icon-button"
import { MenuScroll } from "@opencode/ui/menu-scroll"
import { usePlugin } from "@opencode/plugin/gui"
import { useGitHub, type GitHubProps } from "./github-result"
import { linkedPullRequests, type LinkedPullRequest, type PullRequestInfo, type PullRequestStatus } from "./github-pr"
import type definition from "./index"
import type { Model } from "./model"
import { PrStatusIcon } from "./pr-status-icon"
import { cachedSessionLinks } from "./session-links"

export default function SessionPullRequests(props: GitHubProps & { model: Model }) {
  const [requests, setRequests] = createSignal<LinkedPullRequest[]>([])
  const github = useGitHub(props)

  return (
    <PullRequestsCard
      requests={requests()}
      manage={github.open}
      metadata={props.model.githubPR}
      onOpen={() => {
        const session = props.session

        props.model.syncSessionLinks(session, session.server.data.session.message.list(session.id))
        const linked = linkedPullRequests(cachedSessionLinks(props.model.sessionLinksStore(), session.key))

        linked.forEach((pr) => props.model.loadGitHubPR(pr.url))
        setRequests(linked)
      }}
      openLink={(url) => props.model.openURL(props.session, url)}
    />
  )
}

export function PullRequestsCard(props: {
  requests: readonly LinkedPullRequest[]
  metadata: (url: string) => PullRequestInfo | undefined
  onOpen: () => void
  openLink: (url: string) => void
  compact?: boolean
  manage?: () => void
  status?: PullRequestStatus
  observeTrigger?: (element: HTMLButtonElement) => void
}) {
  const ctx = usePlugin<typeof definition>()
  const heading = createUniqueId()
  const popup = createUniqueId()
  const [open, setOpen] = createSignal(false)
  let trigger: HTMLButtonElement | undefined
  let content: HTMLElement | undefined

  const show = (next: boolean) => {
    // HoverCard's delayed open can arrive after the session header unmounts.
    if (next && !trigger?.isConnected) return

    if (next && !open()) props.onOpen()
    setOpen(next)
  }

  return (
    <HoverCard open={open()} onOpenChange={show} placement="bottom-end" openDelay={250} gutter={6}>
      <HoverCard.Trigger
        as={IconButton}
        ref={(element: HTMLButtonElement) => {
          trigger = element
          props.observeTrigger?.(element)
        }}
        variant="ghost-muted"
        size={props.compact ? "small" : "normal"}
        icon={<PrStatusIcon status={props.status} />}
        role="button"
        aria-label={props.manage ? ctx.t("github.title") : ctx.t("session.pullRequests")}
        aria-expanded={open()}
        aria-controls={open() ? popup : undefined}
        onPointerDown={(event: PointerEvent) => event.stopPropagation()}
        onClick={(event: MouseEvent) => {
          event.stopPropagation()

          if (props.manage) {
            show(false)

            return props.manage()
          }

          show(true)
        }}
        onKeyDown={(event: KeyboardEvent) => {
          if (open() && event.key === "Escape") {
            event.preventDefault()
            event.stopPropagation()
            show(false)

            return
          }

          if (!open() || event.shiftKey || (event.key !== "ArrowDown" && event.key !== "Tab")) return
          const first = content?.querySelector("a")

          if (!first) return

          event.preventDefault()
          event.stopPropagation()
          first.focus({ preventScroll: true })
        }}
      />
      <HoverCard.Portal>
        <HoverCard.Content
          ref={(element) => {
            content = element
            const theme = trigger?.closest("[data-theme]")?.getAttribute("data-theme")

            if (theme) element.setAttribute("data-theme", theme)
          }}
          id={popup}
          data-floating-overlay
          role="region"
          aria-labelledby={heading}
          on:keydown={(event) => {
            if (event.key !== "Escape") return
            event.preventDefault()
            event.stopPropagation()
            trigger?.focus({ preventScroll: true })
            show(false)
          }}
          class="pointer-events-auto z-60 w-72 max-w-[calc(100vw-16px)] rounded-[8px] border border-v2-border-border-muted bg-v2-background-bg-base p-1 shadow-[var(--v2-elevation-floating)]"
        >
          <div id={heading} class="px-2 py-1.5 text-[13px] leading-4 font-medium text-v2-text-text-base">
            {ctx.t("session.pullRequests")}
          </div>
          <Show
            when={props.requests.length > 0}
            fallback={<p class="px-2 pb-2 text-[13px] text-v2-text-text-muted">{ctx.t("pullRequests.empty")}</p>}
          >
            <MenuScroll viewportClass="max-h-64">
              <ul>
                <For each={props.requests}>
                  {(pr) => {
                    const metadata = () => props.metadata(pr.url)

                    return (
                      <li>
                        <a
                          href={pr.url}
                          class="flex w-full items-center gap-2 rounded-[6px] p-2 text-start hover:bg-v2-overlay-simple-overlay-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-v2-border-border-focus"
                          onClick={(event) => {
                            if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
                            event.preventDefault()
                            show(false)
                            props.openLink(pr.url)
                          }}
                        >
                          <PrStatusIcon status={metadata()?.status} />
                          <span class="min-w-0 flex-1">
                            <span class="block truncate text-[13px] leading-4 text-v2-text-text-base">
                              {metadata()?.title || pr.label || `#${pr.number}`}
                            </span>
                            <span class="block truncate text-[12px] leading-4 text-v2-text-text-muted" dir="ltr">
                              {pr.owner}/{pr.repo} #{pr.number}
                            </span>
                          </span>
                        </a>
                      </li>
                    )
                  }}
                </For>
              </ul>
            </MenuScroll>
          </Show>
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard>
  )
}
