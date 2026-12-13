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

## From message to result

1. The user selects a model and sends a message from a particular pane. Drafts in other panes stay in place.
2. The client sends the request to the service with a session ID. The service queues the request and saves its state.
3. The core selects the model, instructions, and tools permitted for the task. Manually entered memory is used according to the settings.
4. Events from the service update the timeline. From the result, the user can jump to a file, view the checks, or review the working copy. They can also ask a separate question about a quoted passage in the side chat.

## Where data is stored

Sessions and managed memory belong to the service. Attachments are linked to database records and file storage. Project rules are stored in the repository itself. The Codeberth shell has its own UI profile. When connected to a compatible shared OpenCode service, the user can see that service’s history. Storing history locally does not mean responses are generated offline: request processing depends on the selected model provider.

## Build and checks

The working tree is a TypeScript monorepo with Bun workspaces. The baseline Bun version is 1.4.4. Vite builds the SolidJS interface, electron-vite builds the desktop app components, and electron-builder produces the macOS package and DMG image. The desktop distribution bundles the CLI, so users don’t need to build it separately.

<a name="compare-with-opencode"></a>

## How to check what differs from OpenCode

The base is OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), and the fork snapshot is `1d3c5c7a5883dcb66238f23be636a6bc8253f95a`. Codeberth’s public history starts with its own commit, so the comparison uses two trees:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=1d3c5c7a5883dcb66238f23be636a6bc8253f95a # или HEAD для текущего среза
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

| Area | Files | Where to start the review |
|---|---:|---|
| `packages/app` | 149 | Navigation, session layout, editor, and settings |
| `packages/gui-plugins` | 60 | Side chat, Git review, simulator, and notifications |
| `packages/desktop` | 44 | Import, app profile, service startup, and packaging |
| `packages/core` | 23 | Memory, instructions, sessions, and providers |
| `packages/client`, `packages/protocol`, `packages/schema`, `packages/server` | 22 | HTTP contracts, handlers, error schema, and generated client |
| `packages/session-ui`, `packages/ui` | 20 | Timeline, components, and theme |
| `packages/cli`, `packages/plugin`, `packages/util` | 3 | Simulator helper, plugin contract, and version format |
| Outside `packages/` | 87 | Documentation, images, build settings, and removed upstream workflows |

**CLI.** Codeberth is a fork of the OpenCode monorepo. Its [CLI build script](../packages/cli/script/build.ts) builds the binary from the same tree as the app. Electron bundles `opencode-cli` and `opencode-cli.version` in the [app resources](../packages/desktop/electron-builder.config.ts). In this snapshot, `packages/cli/src` matches upstream. The only difference in `packages/cli` is the [simulator helper plugin](../packages/cli/script/preview-simulator-agent/index.ts). The built service incorporates the core and server changes; the distribution needs neither a patch to a prebuilt binary nor a wrapper around an installed copy of OpenCode.

**Tests.** The comparison shows 10 added, 42 modified, and 1 deleted `*.test.*` / `*.spec.*` files. These are file counts; no coverage percentage has been published. Examples include [side-by-side chats and draft recovery](../packages/app/e2e/regression/new-navigation.spec.ts), [side-question isolation](../packages/app/e2e/regression/btw-sidebar.spec.ts), [continuing after a provider error](../packages/app/e2e/regression/timeline-stream.spec.ts), [resize handle component test](../packages/app/component-tests/resize-handle.spec.ts), [project memory](../packages/core/test/personal-memory.test.ts), [chat import](../packages/desktop/src/main/files/chat-import.test.ts), and [update checks](../packages/gui-plugins/src/updater/codeberth.test.ts).

**Linting, type checking, and CI.** From the repository root, run `bun install --frozen-lockfile`, then `bun run check` (which runs Oxlint, ast-grep, and package type checks via Turbo) and `bun run lint:changed "$base"` for changed GUI TypeScript files. Run unit tests from the package directories, for example `cd packages/core && bun test test/personal-memory.test.ts`. The public repository has no GitHub Actions configured. With Husky installed, the [pre-push hook](../.husky/pre-push) lints changed files and runs the overall check. Release builds and launch tests from the DMG in a separate profile are performed locally. Results from a full run of the upstream test suite have not been published.

[Back to the Codeberth overview](readme/README.en.md)
