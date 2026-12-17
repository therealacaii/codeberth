// The parts of the SDK only the app's built-in plugins use, for workspace imports only: `tsconfig.build.json` leaves it
// out of `dist`, and `script/pack.ts` exports it as `null`. Public SDK modules never import it.

import type { Schema } from "effect"
import type { RepositoryInput, RepositoryOutput } from "./repository.js"

export { repositoryInput, repositoryOutput, type RepositoryInput, type RepositoryOutput } from "./repository.js"

import type { Context } from "./context.js"
import {
  Registry,
  type Catalog,
  type Cleanup,
  type Contract,
  type Messages,
  type Persisted,
  type StoreDeclaration,
  type StoreFrom,
} from "./core.js"
import type {
  Composer,
  ComposerNote,
  Desktop,
  Layout,
  Locale,
  MountedSession,
  OpenOptions,
  SessionRef,
  StorageScope,
  StoreOptions,
} from "./host-apis.js"
import type { MainContext } from "./main.js"
import type { Command, IconName, Panel, PanelTab, SlotMap } from "./registries.js"
import { type JSX } from "solid-js"

/** A local GitHub CLI identity, without its credential. */
export type RepositoryAccount = {
  /** GitHub username. */
  login: string
  /** Whether gh uses this identity by default. */
  active: boolean
  /** Only connected identities can request a catalog. */
  state: "connected" | "expired" | "unsecured"
}

/** Access reported by the repository host for one viewer. */
export type RepositoryAccess = {
  /** Owner and repository separated by a slash. */
  name: string
  /** Whether visibility is private. */
  private: boolean
  /** Whether the repository is a fork. */
  fork: boolean
  /** Viewer role, independent of the model account. */
  permission: "ADMIN" | "MAINTAIN" | "WRITE" | "TRIAGE" | "READ" | "UNKNOWN"
  /** Highest-priority check outcome on the default branch or recent open PRs. Absent without checks. */
  checks?: "failure" | "in_progress" | "success"
  /** Opaque identity of the current check result for local viewed marks. */
  checkVersion?: string
}

/** A complete catalog or a failure without stale private data. */
export type RepositoryCatalog =
  | {
      /** All pages were read. */
      status: "ok"
      /** Verified viewer. */
      login: string
      /** Repositories visible to the viewer. */
      items: readonly RepositoryAccess[]
      /** Remaining API points. */
      remaining: number
      /** ISO timestamp of the next reset. */
      reset: string
    }
  | {
      /** Reason the catalog cannot be displayed. */
      status: "limited" | "expired" | "unavailable"
    }

/** CI already displayed on a mounted session. Reading this contribution never starts a request. */
export const BuiltinSessionCI = Registry.define<{
  /** Connected server identifier. */
  server: string
  /** Session owning the result. */
  session: string
  /** Checkout for which the result was read. */
  directory: string
  /** Pull request number, only present for a current failing revision. */
  failure?: number
}>("session-ci")

/** Repository access is scoped to the requested account, never the active model provider. */
export const BuiltinRepositories = Registry.define<{
  /** Browse issues and changes or submit an explicit issue action.
   * @param input - Selected account, repository and operation.
   * @param signal - Cancel when leaving this repository.
   */
  work(input: RepositoryInput, signal: AbortSignal): Promise<RepositoryOutput>
  /** Sign in through GitHub CLI without exposing credentials to the renderer.
   * @param code - Display the short-lived user code in the requesting window.
   * @param signal - Cancel when the user leaves.
   */
  signIn(code: (value: string) => void, signal: AbortSignal): Promise<
    | {
        /** The named Keychain entry matched the authenticated GitHub viewer. */
        status: "complete"
        /** Verified GitHub username. */
        login: string
      }
    | {
        /** The reason sign-in could not be verified. */
        status: "expired" | "denied" | "failed" | "unsecured" | "restore"
      }
  >
  /** Lists identities without returning credentials.
   * @param signal - Cancel when the view closes.
   */
  accounts(signal: AbortSignal): Promise<readonly RepositoryAccount[]>
  /** Includes accessible organization and private repositories.
   * @param login - Identity selected in the desktop app.
   * @param signal - Cancel when the view closes.
   */
  catalog(login: string, signal: AbortSignal): Promise<RepositoryCatalog>
  /** Reads the current checkout without contacting GitHub.
   * @param directory - Local worktree directory.
   * @param signal - Cancel when the view closes.
   */
  read(directory: string, signal: AbortSignal): Promise<{
    /** Empty for a detached checkout. */
    branch: string
    /** Unique GitHub owner/repository names without remote credentials. */
    repositories: readonly string[]
    /** Default destination for project links, independent of the fetch remotes. */
    preferred?: string
  }>
}>("github-repositories")

/** Receives a person's activation of an application link on the desktop session screen. Unlike Links.open, this
 * registry is not a programmatic way to open a URL.
 * @example
 * ```ts
 * ctx.add(BuiltinAppLink, { review: (href) => review(href) })
 * ```
 */
export const BuiltinAppLink = Registry.define<{
  /** Reviews the target; never launches the address directly.
   * @param href - The written target, not the link's label.
   */
  review(href: string): void
}>("app-link")

/** Opens a question about a session without writing to that session's transcript. */
export const BuiltinSideQuestion = Registry.define<{
  /** Opens the question field for the selected session.
   * @param quote - An optional excerpt from the transcript.
   * @param source - Stable coordinates in the parent transcript, when available.
   */
  prompt(
    quote?: string,
    source?: {
      /** Prompt starting the exchange. */
      revealID: string
      /** Part containing the excerpt. */
      partID: string
    },
  ): Promise<void>
  /** Shows the quoted side message in the current session. Returns false if the source is gone.
   * @param session - The screen owning the sent quote.
   * @param anchor - The saved side message reference.
   * @param text - The excerpt to highlight.
   */
  reveal(session: MountedSession, anchor: string, text: string): boolean
  /** Lists saved side chat titles for filtering and counting.
   * @param input - The parent row in the session list.
   */
  titles(input: BuiltinSlotMap["navigation.session"]): readonly string[]
}>("side-question")

/**
 * Runs fn when the main thread is idle (a short timeout where requestIdleCallback is missing, e.g. Safari). Load lazy
 * chunks this way from setup, so they are compiled before a session first opens.
 *
 * @param fn - The work to run.
 * @returns Cancels it if it has not run.
 *
 * @example
 * ```ts
 * const Page = lazy(() => import("./page"))
 * onCleanup(onIdle(() => void Page.preload()))
 * ```
 */
export function onIdle(fn: () => void) {
  if (typeof requestIdleCallback !== "undefined") {
    const id = requestIdleCallback(fn)

    return () => cancelIdleCallback(id)
  }

  const id = setTimeout(fn, 200)

  return () => clearTimeout(id)
}

/** Work a built-in finishes before the host sends a prompt or a command to a session. */
export interface BuiltinPromptGate {
  /**
   * Called each time the host is about to send a prompt or a command to a session, once the server has created the
   * session and before the request goes out. Return at once when there is nothing to prepare, and wait only for work
   * that is in flight and can still succeed: the composer takes no other send meanwhile. The host waits for every
   * gate at the same time, for at most one second, then sends whatever they did; a gate that throws or rejects is
   * ignored. The prompt already shows in the conversation while the host waits, and Stop cancels it. Only a plugin
   * that ships with the app is asked: the host ignores a gate any other plugin adds.
   *
   * @param input - The session the prompt goes to, mounted or not, and a signal that aborts when the host stops
   *   waiting.
   */
  ready(input: {
    /** The session the prompt goes to. It may not be routed or mounted yet, as when a draft sends its first prompt. */
    readonly session: SessionRef
    /** Aborts when the host stops waiting: every gate settled, or the second passed. */
    readonly signal: AbortSignal
  }): Promise<void> | void
}

/**
 * Gates the host waits for before it sends a prompt or a command to a session. Use it for what the session's first
 * step must already find, such as a desktop attachment that adds tools; never for work that can finish later.
 *
 * @example
 * ```ts
 * ctx.add(BuiltinPromptGate, { ready: ({ session, signal }) => attach(session, signal) })
 * ```
 */
export const BuiltinPromptGate = Registry.define<BuiltinPromptGate>("prompt-gate")

/** A `Command` with the fields only built-ins set. */
export interface BuiltinCommand extends Command {
  /**
   * Published command id whose shortcut this command shares, e.g. `tab.close` for a command that closes a tab inside
   * its `scope`. The command takes that command's custom shortcut, or `bind` while it has none, and Settings >
   * Shortcuts lists only that command. Pair it with `scope`, so the shared shortcut reaches this command only there.
   */
  readonly follows?: string
}

/**
 * The `Command` registry, with the fields only built-ins set. The host reads every command through it.
 *
 * @example
 * ```ts
 * ctx.add(BuiltinCommand, { id: "close", title: ctx.t("close"), follows: "tab.close", scope: SCOPE, run: close })
 * ```
 */
export const BuiltinCommand = Registry.define<BuiltinCommand>("command")

/** A `PanelTab` with the fields only built-ins set. */
export interface BuiltinPanelTab extends PanelTab {
  /**
   * Renders before the tabs in stored order. Opening it also stores it first and leaves the preview tab open, so
   * closing it selects the first remaining tab. Fallback selection takes a `first` tab after the regular tabs and
   * before a pinned tab.
   */
  readonly first?: boolean
  /** Stable DOM ids for the trigger and the tab panel. */
  readonly dom?: {
    /** The trigger's id. */
    readonly tab?: string
    /** The tab panel's id. */
    readonly panel?: string
  }
}

/** A `Panel` with the fields only built-ins set. */
export interface BuiltinPanel extends Panel {
  /**
   * Stored tab keys from before plugins (e.g. "review"), or from this plugin's earlier id, mapped to this panel's tab
   * ids. The host rewrites them once.
   */
  readonly legacy?: Readonly<Record<string, string>>
  /**
   * Lists the panel's tabs, as `Panel.list` does; a tab may set the built-in fields.
   *
   * @param input - A session getter, the constant owning screen and this call's stored tab ids.
   */
  list(input: Parameters<Panel["list"]>[0]): readonly BuiltinPanelTab[]
}

/**
 * The `Panel` registry, with the fields only built-ins set. The host reads every panel through it.
 *
 * @example
 * ```ts
 * ctx.add(BuiltinPanel, { id: "main", region: "side", legacy: { review: "main" }, list, render })
 * ```
 */
export const BuiltinPanel = Registry.define<BuiltinPanel>("panel")

/** The slots of `SlotMap`, and those only built-ins fill. */
export interface BuiltinSlotMap extends SlotMap {
  /** Timeline header with the host's session-scoped subscription controls. */
  readonly "session.header": SlotMap["session.header"] & {
    /** Shared action area above the visible panes in split view. Only the focused session contributes here. */
    readonly sharedHeader?: HTMLElement
    /** Renders the settings action inside the quota preview.
     * @param close Dismisses the preview before the dialog opens.
     * @param dashboard Opens the metrics for the same session.
     */
    readonly subscriptionAction?: (close: () => void, dashboard?: () => void) => JSX.Element
  }
  /** One session row in the main sidebar. The row can refer to an unopened session and has no mounted screen. */
  readonly "navigation.session": {
    /** The server that owns the row, as listed by `ctx.servers`. */
    readonly serverID: string
    /** The session identified by the row. */
    readonly sessionID: string
    /** The indexed location, available before the session is opened. */
    readonly location?: SessionRef["location"]
    /** The current sidebar filter, used to reveal matching conversations. */
    readonly query?: string
    /** The standalone tab key for this session, even before a tab is open. */
    readonly tab: string
    /** The area to fill: a persistent inline action, a context menu item, or content directly below the row. */
    readonly surface: "action" | "menu" | "children"
    /** Selects the row's session as if the person opened it from the sidebar. */
    open(): void
  }
  /** Items after Copy branch name in the branch submenu. Only rendered for a named branch with an owning screen. */
  readonly "session.location.branch.menu": SlotMap["session.location.menu"]
  /** Items after the host's copy and reveal actions in the session directory's path submenu. Requires an owning screen. */
  readonly "session.location.path.menu": SlotMap["session.location.menu"]
  /** After the latest result in the active conversation. */
  readonly "session.result.end": Pick<SlotMap["session.location.menu"], "session" | "screen">
  /**
   * Replaces the project menu's current location row; one contribution owns it. Without one the host shows a static
   * row.
   */
  readonly "session.location.workspace": SlotMap["session.location.menu"] & {
    /** The current worktree name, or the localized label for the local repository. */
    readonly label: string
    /** The location icon: monitor for the local repository, worktree for a worktree. */
    readonly icon: IconName
  }
  /**
   * Across the top of the side panel's New tab view, full width, above its launchers. A tab that opens in the view's
   * pane from here replaces the New tab, as a launcher's does.
   */
  readonly "session.panel.new": NewTabSlotInput
  /** In the side panel's New tab view, under its launchers and above the recently closed tabs. */
  readonly "session.panel.new.list": NewTabSlotInput
}

/** What the slots of the side panel's New tab view pass to `render`. */
export type NewTabSlotInput = SlotMap["session.panel.end"] & {
  /**
   * Makes the plugin's next tab open in this New tab's pane. Call it just before opening the tab.
   *
   * @param plugin - The plugin's id, `ctx.id`.
   */
  target(plugin: string): void
  /**
   * Hands the view the control that takes the keyboard when the person opens this New tab, such as an address field.
   * Call it once the control is in the document; the returned function takes it back, as when the control goes.
   *
   * @param control - Focuses the control.
   */
  autofocus(control: {
    /** Gives the control the keyboard. */
    focus(): void
  }): () => void
}

/** A `Slot` that may also fill the slots only built-ins use. */
export type BuiltinSlot = {
  [At in keyof BuiltinSlotMap]: {
    /** The slot; see `BuiltinSlotMap`. */
    readonly at: At
    /** Slot contents render in ascending order. Defaults to 0. */
    readonly order?: number
    /**
     * Renders the content once; its own reactivity updates it.
     *
     * @param input - The slot's input.
     */
    render(input: BuiltinSlotMap[At]): JSX.Element
  }
}[keyof BuiltinSlotMap]

/**
 * The `Slot` registry, with the slots only built-ins fill. The host reads every slot through it.
 *
 * @example
 * ```ts
 * ctx.add(BuiltinSlot, { at: "session.location.workspace", render: (input) => <Row {...input} /> })
 * ```
 */
export const BuiltinSlot = Registry.define<BuiltinSlot>("slot")

/**
 * An older home of a built-in's window value, imported once into a store that has no value yet: a `StoreFrom` key, or
 * a part of a shared app key, chosen by `pick`. The older home keeps its copy until the store is removed; a key it
 * picks a part of stays for its other owners, while the store keeps a marker that blocks the import.
 *
 * @example
 * ```ts
 * BuiltinStore.global(Prefs, { projectExpanded: true }, {
 *   key: "settings.v3",
 *   pick: (value: { sessionSummary?: unknown } | null) => value?.sessionSummary,
 * })
 * ```
 */
export type BuiltinStoreFrom =
  | StoreFrom
  | {
      /** The raw stored key that holds the older value. */
      readonly key: string
      /**
       * For session scope: `key` is a global key (e.g. "layout") whose field `sessions` holds every session's
       * state by the host's session key. pick receives only this session's entry, or undefined.
       */
      readonly sessions?: string
      /**
       * Returns the part of the older JSON this store keeps, or undefined for none. The store decodes it as it decodes
       * a stored value (see `StoreDeclaration.schema`). With `pick`, the older key stays for its other owners.
       *
       * @param value - The older key's parsed JSON, or null when it is missing; with `sessions`, this session's entry
       *   or undefined.
       */
      // SAFETY: the older value is stored JSON with no schema of its own; the store decodes what pick returns.
      // oxlint-disable-next-line anti-slop/no-unknown-parameters, anti-slop/no-unknown-returns -- see SAFETY above
      pick(value: unknown): unknown
    }

/** A `StoreDeclaration` whose older homes may be parts of shared app keys. Build one with `BuiltinStore`. */
export interface BuiltinStoreDeclaration<
  S extends StoreDeclaration["schema"] = StoreDeclaration["schema"],
  Scope extends "global" | "session" = "global" | "session",
> extends StoreDeclaration<S, Scope> {
  /** Older homes the value is imported from once, in place of `from`. See `BuiltinStoreFrom`. */
  readonly builtinFrom?: BuiltinStoreFrom | readonly BuiltinStoreFrom[]
  /** Apply changes from other windows. Off unless declared with `BuiltinStore.shared`. */
  readonly builtinShared?: boolean
}

/**
 * Declares a built-in's window state, as `Store` does, with older homes that may be parts of shared app keys.
 *
 * @example
 * ```ts
 * stores: { seen: BuiltinStore.global(Seen, {}, "highlights.v1") }
 * ```
 */
export const BuiltinStore = {
  /**
   * One value shared live across windows. Desktop applies committed changes in revision order.
   * Web uses BroadcastChannel when available, otherwise other windows read changes on reload.
   *
   * @param schema - Decodes the stored JSON; an object schema.
   * @param initial - The value before anything is stored.
   * @example
   * ```ts
   * stores: { alerts: BuiltinStore.shared(Alerts, { enabled: false }) }
   * ```
   */
  shared: <S extends StoreDeclaration["schema"]>(
    schema: S,
    initial: NoInfer<S["Type"]>,
  ): BuiltinStoreDeclaration<S, "global"> => ({ scope: "global", schema, initial, builtinShared: true }),
  /**
   * One value for the app, as `Store.global`.
   *
   * @param schema - Decodes the stored JSON; an object schema.
   * @param initial - The value before anything is stored.
   * @param from - Older homes to import the value from once.
   */
  global: <S extends StoreDeclaration["schema"]>(
    schema: S,
    initial: NoInfer<S["Type"]>,
    from?: BuiltinStoreFrom | readonly BuiltinStoreFrom[],
  ): BuiltinStoreDeclaration<S, "global"> => ({ scope: "global", schema, initial, builtinFrom: from }),
  /**
   * One value per session, as `Store.session`.
   *
   * @param schema - Decodes the stored JSON; an object schema.
   * @param initial - The value before anything is stored.
   * @param from - Older homes to import the value from once; `{ key, sessions, pick }` reads one session's entry of a
   *   global key.
   */
  session: <S extends StoreDeclaration["schema"]>(
    schema: S,
    initial: NoInfer<S["Type"]>,
    from?: BuiltinStoreFrom | readonly BuiltinStoreFrom[],
  ): BuiltinStoreDeclaration<S, "session"> => ({ scope: "session", schema, initial, builtinFrom: from }),
}

/** What `BuiltinStorage.store` opens: `StoreOptions` whose older homes may be parts of shared app keys. */
export interface BuiltinStoreOptions<S extends Schema.ConstraintCodec<object, unknown>>
  extends Omit<StoreOptions<S>, "from"> {
  /** Subscribe a global store to changes from other windows. Defaults to false. */
  readonly builtinShared?: boolean
  /** Older homes to import the value from once. See `BuiltinStoreFrom`. */
  readonly from?: BuiltinStoreFrom | readonly BuiltinStoreFrom[]
}

type WindowStorage = Context["storage"]

/** Window storage whose older homes may be parts of shared app keys. */
export interface BuiltinStorage extends WindowStorage {
  /**
   * Opens a store, as `Storage.store` does.
   *
   * @param key - The store's key in your namespace.
   * @param options - Its schema, initial value, scope and older homes.
   */
  store<S extends Schema.ConstraintCodec<object, unknown>>(
    key: string,
    options: BuiltinStoreOptions<S>,
  ): Persisted<S["Type"]>
  /**
   * Deletes the value, as `Storage.remove` does.
   *
   * @param key - The store's key in your namespace.
   * @param options - The store's scope and older homes.
   */
  remove(
    key: string,
    options?: {
      /** The store's scope. Defaults to `"global"`. */
      readonly scope?: StorageScope
      /** The store's `from`. */
      readonly from?: BuiltinStoreFrom | readonly BuiltinStoreFrom[]
    },
  ): void
}

/** `Desktop` with the abilities only built-ins use. */
export interface BuiltinDesktop extends Desktop {
  /**
   * Keeps the window focused for automation and debugging.
   *
   * @param enabled - Turns it on or off.
   */
  forceFocus(enabled: boolean): Promise<void>
  /**
   * Shows the native context menu for a local file. Absent when the platform has no native menu.
   * @param path - Absolute local file path.
   * @param read - Reads the original bytes only when the user requests the file contents.
   * @returns Resolves on dismissal and rejects on failure.
   */
  fileMenu?(path: string, read: () => Promise<Uint8Array>): Promise<void>
  /**
   * Hands a file row's drag to the system, so the file drops into other apps (a file manager, a browser, a chat app)
   * as the file itself. Call it from `dragstart` after setting the drag's data: a drop back into the app reads as
   * that data, as the row's own drag would. The host cancels the event's drag when it hands it over; when the file is
   * gone by then, nothing is dragged. When the system drag ends, the event's target gets the `dragend` its cancelled drag
   * never fired. Windows desktop only: returns false elsewhere, and the event's own drag goes on.
   *
   * @param event - The row's `dragstart`.
   * @param path - The file's absolute path on this computer.
   * @returns Whether the system drag started in place of the event's.
   */
  dragOut(event: DragEvent, path: string): boolean
}

/** `OpenOptions` with the placement only built-ins use. */
export interface BuiltinOpenOptions extends OpenOptions {
  /**
   * With `tab: "append"` or `"select"`, the stored tab the new tab lands directly after, as `${plugin}:${tab id}`,
   * for a tab that belongs beside the one it came from. Defaults to the end of the strip, which is also where the tab
   * lands when the strip does not store that key. A tab the strip stores already does not move.
   */
  readonly after?: string
}

/** `Layout` with the abilities only built-ins use. */
export interface BuiltinLayout extends Layout {
  /** Connected GitHub login for a chat's project and repository, if extended integration is enabled.
   * @param server Server owning the chat.
   * @param session Chat id.
   * @param name GitHub owner/repository.
   * @returns The selected login without credentials.
   */
  repositoryAccount?(server: string, session: string, name: string): Promise<string | undefined>
  /**
   * `Layout.open`, which can also place the tab after another one.
   *
   * @param key - `${plugin}:${tab id}`.
   * @param session - The session whose strip changes.
   * @param options - How the tab lands; see `BuiltinOpenOptions`.
   */
  open(key: string, session: SessionRef, options?: BuiltinOpenOptions): void
  /** Whether the current session row can fit a readable conversation beside the minimum side pane. */
  fitsSide(): boolean
  /**
   * Runs an app command as the command palette does, e.g. `mcp.toggle` (the `/mcp` dialog). Does nothing when the
   * command is unavailable or disabled. App command ids are the app's own, not a plugin contract.
   *
   * @param id - The app command's id.
   */
  command(id: string): void
}

/** `Locale` with the abilities only built-ins use. */
export interface BuiltinLocale extends Locale {
  /**
   * Overrides the writing direction.
   *
   * @param direction - `ltr` or `rtl`.
   */
  setDirection(direction: "ltr" | "rtl"): void
}

/** The window context as the app's host builds it for every plugin, with the members only built-ins use. */
export interface BuiltinContext extends Context {
  /**
   * Provides a separate implementation to each consuming plugin instance. The host supplies its identity and lifetime.
   * @param token - A contract owned by this provider.
   * @param bind - Creates the implementation the named consumer alone receives, until its signal aborts.
   * @returns Withdraws the contract early.
   */
  provideFor<T>(token: Contract<T>, bind: (consumer: string, signal: AbortSignal) => T): Cleanup
  /** Desktop-only abilities, `forceFocus` included; undefined on the web. */
  readonly desktop: BuiltinDesktop | undefined
  /** The interface language and its writing direction, which `setDirection` overrides. */
  readonly locale: BuiltinLocale
  /** The session layout, with `command`. */
  readonly layout: BuiltinLayout
  /** Stores whose older homes may be parts of shared app keys. */
  readonly storage: BuiltinStorage
}

/**
 * The members only built-ins use, on a window context from setup or `usePlugin()`.
 *
 * @param ctx - The plugin's context.
 * @returns The same object, typed with the built-in members.
 *
 * @example
 * ```ts
 * const locale = builtinContext(usePlugin()).locale
 * locale.setDirection(locale.direction() === "rtl" ? "ltr" : "rtl")
 * ```
 */
export function builtinContext(ctx: Context): BuiltinContext {
  // SAFETY: the app's window host builds every context as a `BuiltinContext` (its HostApi factories are typed by it),
  // and built-ins run only in that host.
  return ctx as BuiltinContext
}

/** Draft operations reserved for the built-in visual editors. */
export interface BuiltinComposer extends Composer {
  /** Reveals a quoted part of the parent conversation, loading older history as needed.
   * @param session - The current visit, checked again after loading.
   * @param promptID - The prompt starting the quoted exchange.
   * @param partID - The quoted message part.
   */
  revealQuote(session: MountedSession, promptID: string, partID: string): Promise<boolean>
  /** Adds the image and note together, without sending. Returns false if the destination changed or closed.
   * @param session - The visit that opened the editor.
   * @param image - The reviewed image.
   * @param note - The matching source information and comment.
   * @param signal - Aborted when the editor closes.
   */
  attachVisual(session: MountedSession, image: File, note: ComposerNote, signal: AbortSignal): Promise<boolean>
}

/** Accesses the host's built-in draft operations.
 * @param composer - The composer of the originating panel's screen.
 * @example
 * ```ts
 * const draft = builtinComposer(screen.composer)
 * ```
 */
export function builtinComposer(composer: Composer): BuiltinComposer {
  // SAFETY: the window host constructs the screen composer as BuiltinComposer.
  return composer as BuiltinComposer
}

/**
 * An older home of a built-in's main store value, imported once while the store holds nothing. Where `from` takes a
 * list, it names several, newest first, and the first that holds a value is imported. The older home keeps its copy
 * until the store is removed.
 * - `{ settings, file? }`: a key of a desktop settings file, the app's own unless `file` names another.
 * - `{ state }`: a key of another main storage namespace.
 *
 * @example
 * ```ts
 * builtinMainContext(ctx).storage.store("keepScreenActive", {
 *   schema: Schema.Boolean,
 *   initial: false,
 *   from: { state: ["opencode.settings", "keepScreenActive"] },
 * })
 * ```
 */
export type MainStoreFrom =
  | {
      /** The key in the settings file, e.g. `ssh.servers`. */
      readonly settings: string
      /** Another settings file of the desktop app, e.g. `opencode.updater`. Defaults to the app's settings file. */
      readonly file?: string
    }
  | {
      /** The storage namespace and the key in it, e.g. `["opencode.settings", "keepScreenActive"]`. */
      readonly state: readonly [namespace: string, key: string]
    }

type MainStorage = MainContext["storage"]

/** Main storage with older homes a built-in's values are imported from once. */
export interface BuiltinMainStorage extends MainStorage {
  /**
   * Opens a store, as `Storage.store` does in main.
   *
   * @param key - The store's key in your namespace.
   * @param options - The store's options.
   */
  store<S extends Schema.ConstraintCodec<unknown, unknown>>(
    key: string,
    options: {
      /** Decodes the stored JSON; any schema. */
      readonly schema: S
      /** The value before anything is stored, and after `remove`. */
      readonly initial: S["Type"]
      /** Older homes to import the value from once, while the key holds nothing. See `MainStoreFrom`. */
      readonly from?: MainStoreFrom | readonly MainStoreFrom[]
    },
  ): Persisted<S["Type"], S["Type"]>
  /**
   * Deletes the value, so opening the key again reads its `initial`. Pass the store's `from`: every older home it names
   * is deleted too, so none is imported again.
   *
   * @param key - The store's key in your namespace.
   * @param options - The store's options.
   */
  remove(
    key: string,
    options?: {
      /** The store's `from`. */
      readonly from?: MainStoreFrom | readonly MainStoreFrom[]
    },
  ): void
}

/** The app process's lifetime. */
export interface Lifecycle {
  /**
   * Marks the app as quitting and disposes every plugin but the caller, then runs handoff (e.g. quitAndInstall) or
   * relaunches. The caller outlives shutdown until the handoff settles, and keeps running when it fails: the other
   * plugins start again, then the promise rejects, so the caller can retry at once. It also rejects when a restart is
   * already in progress or the app is quitting.
   *
   * @param handoff - Runs once the others are disposed; omit it to relaunch.
   *
   * @example
   * ```ts
   * await builtinMainContext(ctx).lifecycle.restart(() => updater.quitAndInstall())
   * ```
   */
  restart(handoff?: () => void | Promise<void>): Promise<void>
}

/** The main context as the desktop host builds it for every plugin, with the members only built-ins use. */
export interface BuiltinMainContext extends MainContext {
  /** Synchronous storage whose stores may import older homes. */
  readonly storage: BuiltinMainStorage
  /** Restarts the app, keeping this plugin through a handoff. */
  readonly lifecycle: Lifecycle
}

/**
 * The members only built-ins use, on a main context.
 *
 * @param ctx - The plugin's main context.
 * @returns The same object, typed with the built-in members.
 *
 * @example
 * ```ts
 * const lifecycle = builtinMainContext(ctx).lifecycle
 * ```
 */
export function builtinMainContext(ctx: MainContext): BuiltinMainContext {
  // SAFETY: the desktop host builds every main context as a `BuiltinMainContext` (it types the context it builds by
  // it), and built-ins run only in that host.
  return ctx as BuiltinMainContext
}

/**
 * A built-in's copy by locale: English inline, and other locales inline or as a loader the host calls when the user
 * picks that locale, so a built-in's translations load only when used. A loader that fails leaves English.
 *
 * @example
 * ```ts
 * i18n: builtinCatalog({ en, de: () => import("./i18n/de") })
 * ```
 */
export type BuiltinCatalog = {
  /** English, the source copy and the fallback for every key. */
  readonly en: Messages
} & {
  readonly [locale: string]:
    | Messages
    | (() => Promise<{
        /** The locale's messages. */
        readonly default: Messages
      }>)
}

/**
 * Declares a built-in's catalog with lazily loaded locales. Both hosts load a locale's loader when the user picks it;
 * a plugin bundle's catalog is checked to be inline.
 *
 * @param catalog - English inline, other locales inline or as loaders.
 * @returns The catalog, as `Plugin.define` takes it.
 */
export function builtinCatalog(catalog: BuiltinCatalog): Catalog {
  // SAFETY: both hosts read a catalog as `BuiltinCatalog` and call a locale's loader; only built-ins pass one.
  return catalog as Catalog
}
