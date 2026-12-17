import {
  createEffect,
  createMemo,
  createSignal,
  ErrorBoundary,
  For,
  getOwner,
  onCleanup,
  onMount,
  runWithOwner,
  Show,
  untrack,
  type Component,
  type JSX,
  type ParentProps,
} from "solid-js"
import { Portal, render } from "solid-js/web"
import { useLocation, useNavigate } from "@solidjs/router"
import { repositoryLink } from "@/repositories/forge"
import { useGlobal } from "@/runtime/server/runtime"
import { makeEventListener } from "@solid-primitives/event-listener"
import {
  MarkdownProvider,
  useMarkdown,
  type MarkdownCodeAction,
  type MarkdownCodeBlock,
  type MarkdownCodeBlocks,
  type MarkdownLocalFileMenu,
} from "@opencode/session-ui/context/markdown"
import { SourcesProvider } from "@opencode/session-ui/context/sources"
import { sourcesExperiment } from "@opencode/session-ui/sources/experiment"
import { useTheme } from "@opencode/ui/theme/context"
import { isLineRangeHash } from "@opencode/util/path"
import type { DesktopTheme } from "@opencode/ui/theme/types"
import {
  CodeBlock,
  CodeBlockAction,
  Style,
  Theme,
  type CodeBlockProps,
  type MountedSession,
} from "@opencode/plugin/gui"
import { BuiltinAppLink, BuiltinSlot, type BuiltinSlotMap } from "@opencode/plugin/gui/builtin"
import { usePlatform } from "@/runtime/platform/platform"
import { useLanguage } from "@/runtime/i18n/language"
import { useSessionPane } from "@/session/pane-context"
import { useServer } from "@/runtime/server/current"
import { showToast } from "@/shell/notifications/toast"
import { appLinkRoute, createAppLinks } from "./app-links"
import { PluginContext } from "@opencode/plugin/gui/host"
import { usePluginHost, type Item } from "./host"
import { createLinkCheck } from "./link-check"
import { MarkdownFileMenu, type MarkdownFileMenuTarget } from "./markdown-file-menu"
import { webHref } from "./web-href"

/**
 * Renders one plugin contribution with its context and error isolation: a contribution that throws records the
 * error and renders nothing, then runs `failed`, and the rest of the window keeps working. Contributions render on
 * timeline rows only as code block content, for a block whose language a plugin claimed, once it is complete; the
 * session header slot is per timeline.
 */
export function Contribution(props: { plugin: string; failed?: () => void; children: () => JSX.Element }) {
  const host = usePluginHost()

  return (
    <Show when={host.context(props.plugin)} keyed>
      {(context) => (
        <ErrorBoundary
          fallback={(error) => {
            onMount(() => {
              host.fail(props.plugin, error)
              props.failed?.()
            })

            return null
          }}
        >
          {/* Untracked: a contribution renders once; its own reactivity updates it in place. */}
          <PluginContext.Provider value={context}>{untrack(props.children)}</PluginContext.Provider>
        </ErrorBoundary>
      )}
    </Show>
  )
}

export function PluginSlot<At extends keyof BuiltinSlotMap>(props: {
  at: At
  input: BuiltinSlotMap[At]
  fallback?: JSX.Element
}) {
  const host = usePluginHost()

  const items = createMemo(() =>
    host
      .items(BuiltinSlot)
      .filter((item) => item.value.at === props.at)
      .toSorted((a, b) => (a.value.order ?? 0) - (b.value.order ?? 0)),
  )

  return (
    <For each={items()} fallback={props.fallback}>
      {(item) => (
        <Contribution plugin={item.plugin}>
          {() =>
            // SAFETY: items are filtered to `at === props.at`, and a slot's render takes that slot's input.
            (item.value.render as (input: BuiltinSlotMap[At]) => JSX.Element)(props.input)
          }
        </Contribution>
      )}
    </For>
  )
}

export function PluginStyles() {
  const host = usePluginHost()

  return (
    <Portal mount={document.head}>
      <For each={host.items(Style)}>{(item) => <style data-plugin={item.plugin}>{item.value}</style>}</For>
    </Portal>
  )
}

/**
 * Lists each contributed theme in the theme picker, keyed by plugin, while it is contributed. Once every plugin the
 * window runs has settled (`loaded`: the plugin list has arrived), a selected theme no plugin contributed is not
 * coming, and the theme provider shows the default theme.
 */
export function PluginThemes(props: { loaded: () => boolean }) {
  const host = usePluginHost()
  const theme = useTheme()

  const settled = createMemo(
    () =>
      props.loaded() &&
      host.ready() &&
      host.definitions().every((definition) => {
        if (!definition.windowEntry) return true

        const status = host.status(definition.id)

        return status === "active" || status === "failed" || status === "disabled"
      }),
  )

  // Hands the settled plugin set to the theme provider, outside the plugin host.
  createEffect(() => {
    if (settled()) theme.settle()
  })

  return (
    <For each={host.items(Theme)}>
      {(item) => {
        // SAFETY: an SDK theme has the bundled themes' shape with colors typed as plain strings; the resolver parses
        // any string without throwing (a malformed color resolves to black), so the narrower color types add nothing.
        onCleanup(theme.registerTheme({ ...item.value, id: `${item.plugin}:${item.value.id}` } as DesktopTheme))

        return null
      }}
    </For>
  )
}

/**
 * Routes local markdown links in the session to plugin LinkHandler contributions, keeping image loading, and hands
 * fenced code blocks to plugin CodeBlock and CodeBlockAction contributions. A turn's sources chip opens its turn
 * through the Sources plugin's handler.
 */
export function PluginLinks(props: ParentProps<{ session: MountedSession; active?: boolean }>) {
  const host = usePluginHost()
  const markdown = useMarkdown()
  const platform = usePlatform()
  const desktop = platform.platform === "desktop"
  const server = useServer()
  const [fileMenu, setFileMenu] = createSignal<MarkdownFileMenuTarget>()

  const fileMenuTarget = () => {
    const target = fileMenu()

    return props.active !== false && target?.session === props.session ? target : undefined
  }

  const localPath = (path: string) => {
    if (/^[a-z]:[\\/]/i.test(path)) return platform.os === "windows" ? path : undefined

    if (/^[a-z][a-z\d+.-]*:|^[\\/]{2}/i.test(path)) return
    const home = server.ctx.sync.data.path.home
    const directory = props.session.directory

    return path.startsWith("/")
      ? path
      : /^~(?:\/|$)/.test(path)
        ? home && `${home.replace(/\/+$/, "")}${path.slice(1)}`
        : directory && `${directory.replace(/\/+$/, "")}/${path}`
  }

  const openLocalFile = async (href: string) => {
    const session = props.session
    const active = () => props.session === session && props.active !== false
    const hash = href.lastIndexOf("#")

    if (!active()) return

    if (session.server.local && platform.openDirectory && !(hash >= 0 && isLineRangeHash(href.slice(hash)))) {
      const path = localPath(href)

      if (path && (await platform.openDirectory(path).catch(() => false))) return
    }

    if (active()) void host.links.open({ href, session })
  }

  const openFileMenu: MarkdownLocalFileMenu = (target) => {
    const session = props.session

    if (!platform.revealPath || platform.os !== "macos" || !session.server.local || props.active === false) return false
    const hash = target.path.lastIndexOf("#")

    const absolute = localPath(
      hash >= 0 && isLineRangeHash(target.path.slice(hash)) ? target.path.slice(0, hash) : target.path,
    )

    if (!absolute) return false
    setFileMenu({ ...target, path: absolute, session })

    return true
  }

  // Checks untracked: markdown calls this inside its render effect, which must not follow the routed session.
  const localFileExists = createLinkCheck(
    () => props.active !== false,
    (href) => host.links.exists({ href, session: props.session }),
  )

  const Links = (inner: ParentProps<{ codeBlocks: MarkdownCodeBlocks | false }>) => (
    <MarkdownProvider
      appLinks={desktop}
      readImage={markdown?.readImage}
      openLocalFile={openLocalFile}
      localFileMenu={desktop ? openFileMenu : undefined}
      localFileExists={localFileExists}
      codeBlocks={inner.codeBlocks}
    >
      {inner.children}
    </MarkdownProvider>
  )

  const codeBlocks = createCodeBlocks(() => props.session, Links)

  return (
    <Links codeBlocks={codeBlocks}>
      <SourcesProvider
        enabled={sourcesExperiment.enabled}
        icons={sourcesExperiment.icons}
        onOpen={(from) => void host.links.open({ href: from, origin: "sources", session: props.session })}
      >
        {props.children}
      </SourcesProvider>
      <Show when={fileMenuTarget()} keyed>
        {(target) => <MarkdownFileMenu target={target} onClose={() => setFileMenu(undefined)} />}
      </Show>
    </Links>
  )
}

/**
 * Offers a plain click on a web link in the session screen (its conversation and side panels) to the LinkHandler
 * contributions first, as `Links.open({ href, session })`. A click with a modifier key, or one no handler takes, keeps
 * the link's own behavior: the system browser.
 */
export function createWebLinks(session: () => MountedSession) {
  const repositories = useGlobal().repositories
  const navigate = useNavigate()
  const location = useLocation()
  const host = usePluginHost()
  const language = useLanguage()
  const platform = usePlatform()
  const pane = useSessionPane()

  if (platform.platform === "desktop")
    createAppLinks((href) => {
      const handler = host.items(BuiltinAppLink)[0]
      const route = appLinkRoute(href, !!handler)

      if (route === "mail") return platform.openExternal(href)

      if (route === "review") return handler?.value.review(href)
      void navigator.clipboard.writeText(href).then(
        () => showToast({ title: language.t("common.copied") }),
        () => showToast({ title: language.t("common.requestFailed") }),
      )
    }, pane?.contains)

  makeEventListener(document, "click", (event) => {
    if (pane && !pane.contains(event.target)) return

    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return

    const link = webLink(event, session)

    if (!link) return
    const view = session()

    const target =
      view.server.builtin &&
      repositories.active(`${view.server.id}\0${view.project?.id}`) &&
      repositoryLink(link.href)

    if (target) {
      event.preventDefault()
      repositories.visit(target)
      navigate(`${location.pathname}?repositories=github`)

      return
    }

    if (host.links.open({ href: link.href, session: view })) event.preventDefault()
  })

  if (platform.platform !== "desktop") return

  const [menu, setMenu] = createSignal<MarkdownFileMenuTarget>()

  const show = (event: MouseEvent | KeyboardEvent) => {
    if (event.defaultPrevented || (pane && !pane.contains(event.target))) return

    if (!(event.target instanceof Element) || event.target.closest("img, [contenteditable=true]")) return

    const path = event.target.closest<HTMLElement>("[data-context-path]")?.dataset.contextPath

    if (path && platform.fileMenu) {
      event.preventDefault()
      const current = session()
      const local = current.server.local && !path.includes("://")
      const absolute = path.startsWith("/") || /^[A-Za-z]:[\\/]/.test(path) ? path : `${current.directory}/${path}`

      void platform
        .fileMenu({
          kind: local ? "file" : "attachment",
          path: absolute,
          read: () =>
            current.server.client.file.read({ path, location: current.location ?? { directory: current.directory } }),
        })
        .catch(() => showToast({ variant: "error", title: language.t("common.requestFailed") }))

      return
    }

    const link = webLink(event, session)

    if (!link) return

    const point =
      event instanceof MouseEvent ? { left: event.clientX, bottom: event.clientY } : link.anchor.getBoundingClientRect()

    event.preventDefault()
    setMenu({
      session: session(),
      web: true,
      path: link.href,
      x: point.left,
      y: point.bottom,
      focus: link.anchor,
      selection: window.getSelection()?.toString(),
    })
  }

  makeEventListener(document, "contextmenu", show)
  makeEventListener(document, "keydown", (event) => {
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) show(event)
  })

  return (
    <Show when={menu()?.session === session() && menu()} keyed>
      {(target) => <MarkdownFileMenu target={target} onClose={() => setMenu(undefined)} />}
    </Show>
  )
}

function webLink(event: MouseEvent | KeyboardEvent, session: () => MountedSession) {
  const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null

  // `data-pane-row` holds the conversation and the side panels; dialogs and menus render outside it.
  if (!(anchor instanceof HTMLAnchorElement) || !anchor.closest("[data-pane-row]") || anchor.hasAttribute("download"))
    return

  const href = webHref(anchor.getAttribute("href") ?? "", session().server.url)

  if (href) return { href, anchor }
}

/**
 * The `CodeBlock` renderers and `CodeBlockAction` buttons for the session's Markdown, by language. Markdown asks only
 * for complete blocks of a listed language. Content renders inside `Provider` with code block content off, under the
 * plugin's error isolation: a render that throws or declines shows the code again.
 */
function createCodeBlocks(
  session: () => MountedSession,
  Provider: Component<ParentProps<{ codeBlocks: false }>>,
): MarkdownCodeBlocks {
  const host = usePluginHost()
  const owner = getOwner()
  const wrapped = new WeakMap<Item<CodeBlockAction>, MarkdownCodeAction>()

  // The renderer each language goes to and the action buttons; a new value only when one of them changes, so markdown
  // decorates its blocks again only then.
  const current = createMemo(
    () => {
      const renderers = new Map<string, Item<CodeBlock>>()
      host.items(CodeBlock).forEach((item) =>
        item.value.languages.forEach((language) => {
          const key = language.toLowerCase()

          if (!renderers.has(key)) renderers.set(key, item)
        }),
      )
      const actions = host.items(CodeBlockAction).toSorted((a, b) => (a.value.order ?? 0) - (b.value.order ?? 0))

      return {
        renderers,
        items: actions,
        render: new Set(renderers.keys()),
        actions: new Set(actions.flatMap((item) => item.value.languages.map((language) => language.toLowerCase()))),
      }
    },
    undefined,
    {
      equals: (a, b) =>
        a.items.length === b.items.length &&
        a.items.every((item, index) => item === b.items[index]) &&
        a.renderers.size === b.renderers.size &&
        [...a.renderers].every(([language, item]) => b.renderers.get(language) === item),
    },
  )

  const input = (block: MarkdownCodeBlock): CodeBlockProps => ({
    code: block.code,
    language: block.language,
    get session() {
      return session()
    },
  })

  const action = (item: Item<CodeBlockAction>) => {
    const known = wrapped.get(item)

    if (known) return known

    // Getters, so a title read from the locale follows it.
    const next: MarkdownCodeAction = {
      get icon() {
        return item.value.icon
      },
      get title() {
        return item.value.title
      },
      run: (block) =>
        void Promise.try(() => item.value.run(input(block))).catch((cause: unknown) =>
          console.error(`[plugin] ${item.plugin}`, cause),
        ),
    }

    wrapped.set(item, next)

    return next
  }

  return {
    current,
    render(target, block, fallback) {
      const item = untrack(current).renderers.get(block.language)

      if (!item) return

      return runWithOwner(owner, () =>
        render(
          () => (
            <Provider codeBlocks={false}>
              <Contribution plugin={item.plugin} failed={fallback}>
                {() => {
                  const view = item.value.render(input(block))

                  // Declined: markdown shows the code again once this render returns.
                  if (view === undefined || view === null) queueMicrotask(fallback)

                  return view
                }}
              </Contribution>
            </Provider>
          ),
          target,
        ),
      )
    },
    actions: (language) =>
      current()
        .items.filter((item) => item.value.languages.some((name) => name.toLowerCase() === language))
        .map(action),
  }
}
