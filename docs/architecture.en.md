# How Codeberth works

The app window is separate from task execution. The interface displays sessions and sends commands; a local service stores history and calls models and tools. This lets two open panes maintain independent drafts while using the same service.

| Layer | Responsibilities | Location in the working tree |
|---|---|---|
| Desktop shell | Electron windows, macOS and Finder integration, starting and connecting to the service, and app packaging | `packages/desktop` |
| Interface | Projects, navigation, message editor, multi-session layout, settings, and localization | `packages/app` |
| Timeline and components | Messages, tool results, controls, and theme | `packages/session-ui`, `packages/ui` |
| Window tools | Side chat, browser, files, terminal, Git review, context, goal, simulator, and updates | `packages/gui-plugins` |
| Client and API | Schemas, protocol, HTTP API, client requests, and events that update the interface | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| Runtime | Sessions, models, permissions, MCP, tools, message queue, and SQLite migrations | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | Executable bundled with the app that can start the service | `packages/cli` |

<a name="map"></a>

## Find the code

A typical request in the desktop app follows this path:

```text
desktop → app / gui-plugins → client → HTTP → server → core → ai / SQLite
```

These are request stages, not import dependencies. `schema` defines data structures and `protocol` defines API contracts. `server` connects handlers to `core`. [Regenerate the client](build.md#tests) when the API changes. At runtime `client` imports neither `server` nor `core`. The [SDK](../packages/sdk/README.md) combines all three for in-process use.

| Change | Start here |
|---|---|
| Projects and folders | [`packages/app/src/shell/navigation`](../packages/app/src/shell/navigation/) |
| Subscription settings | [`packages/app/src/settings/providers`](../packages/app/src/settings/providers/) |
| Quota handling | [`packages/core/src/quota`](../packages/core/src/quota/) |
| Side chat | [`packages/gui-plugins/src/btw`](../packages/gui-plugins/src/btw/) |
| Browser and PR cards | [`packages/gui-plugins/src/browser`](../packages/gui-plugins/src/browser/) |
| App translations | [`packages/app/src/runtime/i18n`](../packages/app/src/runtime/i18n/) |
| Shared components | [`packages/ui/src`](../packages/ui/src/) |
| Chat timeline | [`packages/session-ui/src`](../packages/session-ui/src/) |
| macOS windows | [`packages/desktop/src/main`](../packages/desktop/src/main/) |
| Bundled Quota GUI | [`script/quota-gui-staging`](../script/quota-gui-staging/) |

## From message to result

1. The user selects a model and sends a message from a particular pane. Drafts in other panes stay in place.
2. The client sends the request to the service with a session ID. The service queues the request and saves its state.
3. The core selects the model, instructions, and tools permitted for the task. Manually entered memory is used according to the settings.
4. Events from the service update the timeline. From the result, the user can jump to a file, view the checks, or review the working copy. They can also ask a separate question about a quoted passage in the side chat.

## Where data is stored

Sessions and managed memory belong to the service. Attachments are linked to database records and file storage. Project rules are stored in the repository itself. The Codeberth shell has its own UI profile. When connected to a compatible shared OpenCode service, the user can see that service’s history. Storing history locally does not mean responses are generated offline: request processing depends on the selected model provider.

## Build and checks

[Build, test and contribute (EN)](build.md#english) · [Русский](build.md)

The working tree is a TypeScript monorepo with Bun workspaces. The baseline Bun version is 1.4.4. Vite builds the SolidJS interface, electron-vite builds the desktop app components, and electron-builder produces the macOS package and DMG image. The desktop distribution bundles the CLI, so users don’t need to build it separately.

<a name="compare-with-opencode"></a>

## How to check what differs from OpenCode

The base is OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), and the fork snapshot is `3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e`. Codeberth’s public history starts with its own commit, so the comparison uses two trees:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

[CLI](../packages/cli/script/build.ts) · [Desktop](../packages/desktop/electron-builder.config.ts) · [Quota GUI](../script/quota-gui-staging/README.md) · [Tests](build.md#tests)

[Back to the Codeberth overview](readme/README.en.md)
