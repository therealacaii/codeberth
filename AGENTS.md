- After changing the public Protocol or Server `HttpApi`, run `bun run generate` from `packages/client`. Do not edit generated client files directly.
- Keep runtime dependencies directed from Schema to Core and Protocol, then from Core and Protocol to Server. Client runtime code may depend on Schema and Protocol but never Core or Server; `sdk` composes Client, Core, and Server.
- This repository does not use Changesets. Do not add `.changeset` files; follow the existing release workflow instead.

## Репозиторий и база изменений

- Для Codeberth базовая ветка — публичная `main` в [`therealacaii/codeberth`](https://github.com/therealacaii/codeberth). От неё создавай ветки и worktree, в неё направляй PR этого форка и с ней сравнивай изменения. Для задач в оригинальном [`anomalyco/opencode`](https://github.com/anomalyco/opencode) используй `dev` того репозитория.
- Перед выбором базы или публикацией сверяй URL remote. В рабочей копии с историей OpenCode и в копии для выпуска имя `origin` может указывать на разные репозитории. Remote с оригинальным OpenCode в копии для выпуска необязателен.

## Продолжение работы в новой сессии

Всегда продолжай работу с последней рабочей версией Codeberth, включая ещё не опубликованные улучшения. Это правило действует для всех выпусков. Текущее место работы указывай в [PLAN.md](docs/desktop-preview/PLAN.md#активная-рабочая-версия).

1. Перед началом или возобновлением задачи сверь запись в плане с `git worktree list`, `git status --short --branch` и `git log -1` в указанной копии. Проверь, где находятся последние изменения: учитывай локальные коммиты, незакоммиченные правки и новые файлы. Номер релиза, дата коммита или совпадение `HEAD` с `main` сами по себе не определяют актуальную версию.
2. Если улучшения есть только в рабочей копии, продолжай именно в ней. Если указатель устарел, проверь планы и изменения в других рабочих копиях Codeberth. При нескольких расходящихся вариантах уточни у пользователя, какой продолжать, прежде чем объединять или заменять работу.
3. Сверь найденную версию с публичной `main` Codeberth. Если `main` продвинулась, учти её изменения с сохранением локальной работы. Если все улучшения уже вошли в `main` и продолжения в другой копии нет, начинай от актуальной `main`. Для проверки собирай приложение из выбранных исходников. Старые сборки используй для сравнения, воспроизведения ошибок и проверки обновления.
4. При смене рабочей копии, слиянии, выпуске и перед завершением задачи проверь и при необходимости обнови раздел «Активная рабочая версия» в `PLAN.md`: путь, ветка, базовый коммит, какие улучшения ещё не вошли в `main` и где они сохранены. При переносе работы оставь указатель на новую копию и в прежнем плане. Не привязывай эти инструкции к конкретному выпуску, пути или ветке разработки.

## Удобство Codeberth для нового пользователя

При каждой разработке функции проверяй и логику, и удобство с позиции человека, который только что скачал Codeberth и не знает устройства проекта. Не полагайся на настройки, данные и привычки разработчика.

- До реализации пройди путь от задачи пользователя до нужного действия. Проверь, где человек будет искать функцию, как выберет нужный объект и поймёт, на что повлияет изменение. Не предлагай действие там, где нельзя выбрать или однозначно определить его цель.
- После реализации пройди этот путь в изолированном чистом профиле. Проверь первый запуск, пустое состояние, понятность значений по умолчанию, видимый результат, восстановление после ошибки и возможность отменить изменение или вернуться к наследуемым настройкам, где это применимо.
- Используй понятные названия вместо внутренних идентификаторов. Проверяй, что важная часть названия и действия доступны в узком окне и на поддерживаемых языках. Исправляй найденные затруднения до сдачи. Отдельно указывай, какие сценарии проверить не удалось.

## Playwright и проверки без лишних повторов

- Для сайтов и локальных серверов используй встроенный браузер Codeberth (`browser.tabs.open`), для интерфейса Desktop — изолированный Electron. Не запускай системный Chrome, в том числе через внешний Playwright MCP или Strobe, без отдельного согласия. `--headless` скрывает окно, но не меняет браузер.

- До запуска выбери кратчайший пользовательский сценарий и определи, по какому результату поймёшь, что он пройден. Проверь готовые сценарии и результаты предыдущих прогонов. Переиспользуй подготовку и не дублируй проверки, которые пользователь уже выполняет сам.
- Интерфейс проверяй через Playwright в чистом изолированном профиле, по умолчанию без видимого окна. Для Desktop используй `_electron.launch` с отдельными каталогами профиля, временной БД и тестовыми подключениями. Не запускай циклы ввода, поиска и кликов в рабочем окне пользователя.
- За одно открытие экрана собери нужные проверки, состояние DOM, ошибки консоли, сетевые статусы и скриншот. Не проходи заново всю навигацию ради каждого утверждения. Для разных языков и состояний используй автоматизированные сценарии с тестовыми данными, а основной путь проверь в самом приложении.
- Жди конкретный элемент, ответ или событие вместо фиксированных пауз. При тайм-ауте сначала выясни, что уже произошло: проверь состояние страницы, локатор, консоль и сеть. Не повторяй вслепую клики, ввод и отправку форм. Если результат действия неясен, проверь, применилось ли оно, до следующей попытки.
- Повторяй успешную проверку только после относящегося к ней изменения, при обнаруженной ошибке или для проверки конкретной новой гипотезы. После исправления сначала воспроизведи проблемный сценарий. Выполняй обязательные проверки из раздела Checks.
- По мере работы показывай пользователю скриншоты значимых изменений и разных состояний интерфейса на демонстрационных данных. Скрывай личные сведения. Держи снимки в памяти, не записывай их в файлы, логи и коммиты. В отчёте различай результаты эмуляторов и реальных подключений.
- В `finally` закрывай запущенные для проверки браузеры, серверы, демо и дочерние процессы, в том числе при ошибке. Проверяй освобождение портов и отсутствие оставленных процессов. Не держи сервер ради уже показанного скриншота. Не останавливай пользовательские процессы.
- Для обычной локальной сборки и DMG используй актуальные исходники, штатный CLI и встроенную панель Usage 2.1. Отдельный Quota GUI нужен только для сравнения со старыми версиями. Диагностические сборки с эмуляторами и подменами адресов оставляй только для изолированных проверок.

## Сборки и временные файлы

- Для локальных прототипов Codeberth собирай только `.app`. DMG создавай при выпуске.

- При сборке и тестировании применяй `build-cleanup`. Запоминай выходные пути, используй один временный каталог на задачу и сохраняй готовое приложение отдельно. Если навык недоступен, выполни проверки ниже вручную.
- В конце задачи, в том числе после сбоя, проверь свои выходные каталоги. Покажи одним списком лишние копии и их размер. Не считай весь `dist` или временный каталог мусором. Сохраняй исходники, зависимости, профили, базы, отчёты, релизные файлы и нужные версии для отката.
- Удаляй только согласованный в этом диалоге набор. Перед удалением повторно проверь пути, содержимое, Git, открытые файлы, процессы и подключённые тома. При изменении набора запроси новое согласие. После очистки проверь оставшиеся копии и сообщи фактическое изменение свободного места.

## Локализация Codeberth

- Новая функция или изменение интерфейса готовы только с переводом в том же изменении на все 14 языков: en, ru, es, fr, de, it, zh, zht, ja, ko, ar, hi, tr, uk. Обновляй английский исходник и переводы сразу, не откладывай до релиза.
- Правило распространяется на приложение, общие компоненты, нативный интерфейс Desktop и встроенные плагины. Для сторонних плагинов, включённых в сборку, переводи также содержимое панелей, настроек, графиков и всплывающих подсказок.
- Переводи весь новый и изменённый текст интерфейса: названия, описания, меню, подсказки, ошибки, уведомления, статусы, пустые состояния и подписи для программ чтения с экрана. Сохраняй параметры, идентификаторы и названия продуктов; добавляй нужные каждой локали формы множественного числа.
- Перед сдачей проверь наличие переводов и подключение словарей для всех локалей, совпадение параметров с исходником и отображение текста в затронутых состояниях. Английский запасной текст не считается переводом.

## Live TUI Testing

- Run `bun run dev:live` from a development worktree to test its TUI against the currently elected `opencode` background server and live sessions.
- Pass a directory after the script when needed, for example `bun run dev:live /path/to/project`.
- The script discovers the server with `opencode service status`, injects its private local credential from `opencode service get password`, and uses the `dev` TUI storage channel so tabs and other client-local state match the installed client.
- Prefer `dev:live` over plain `bun run dev` for this workflow. An implicit managed-service connection may replace the live server when the worktree client version differs; explicit `--server` warns and continues without replacing it.

## Live Desktop Diagnostics

- When attaching Playwright to a running desktop app, use `chromium.connectOverCDP(endpoint, { noDefaults: true })`.
- Without `noDefaults`, Playwright applies light-mode media emulation during attachment. An app following the system theme then flashes light until the connection closes. The option also preserves the existing focus and other media preferences.
- Do not emulate a color scheme or reduced-motion preference on the user's live window unless explicitly requested; use an isolated test context for those scenarios.

## TUI Stories

- When a user asks for a TUI story, add a fixture-driven story under `packages/tui/src/feature-plugins/system/storybook` and register it in `index.tsx`.
- Render the real production component rather than a visual copy. Keep submissions and other side effects local to the story so it is safe to explore repeatedly.
- Expose the meaningful state dimensions through story keybindings and list them in `StoryFooter`; include a reset command when combinations can leave the fixture in a confusing state.
- Run a specific story with `OPENCODE_STORY=<story-id> bun run dev:live` from the development worktree, and exercise narrow and wide terminal sizes when layout is relevant.

## TUI Theme Tokens

- Choose theme tokens by semantic role, not by their current color. Do not use raw `theme.hue` values or borrow an unrelated semantic token to achieve a preferred appearance.
- Use `text.feedback` and `background.feedback` only for outcome or status feedback such as errors, warnings, success messages, and informational messages. Use `formfield` states for form-control text, ordinals, and selection markers, and `action` states for actions.
- If the theme does not expose a token for the required semantic role, extend the theme schema, defaults, resolution, and types with that role before using it in a component. Do not repurpose the nearest-looking existing token.
- When changing the public theme token surface, verify the built-in light and dark defaults and the custom-theme fallback path in addition to the affected TUI component.

## Branch Names

Use a short branch name of at most three words, separated by hyphens. Do not use slashes or type prefixes such as `feat/` or `fix/`.

Examples: `session-recovery`, `fix-scroll-state`, `regenerate-sdk`.

## Commits and PR Titles

Use conventional commit-style messages and PR titles: `type(scope): summary`.

Valid types are `feat`, `fix`, `docs`, `chore`, `refactor`, and `test`. Scopes are optional and must be a single `[a-zA-Z0-9-]+` package or area name (for example `core`, `opencode`, `tui`, `app`, `desktop`, `sdk`, or `plugin`). Do not use comma-separated or multi-package scopes such as `feat(app,desktop):` — pick the primary package or omit the scope.

Examples: `fix(tui): simplify thinking toggle styling`, `docs: update contributing guide`, `chore(sdk): regenerate types`.

## Pull Requests

- Before opening or updating a PR, read the `pull-request` skill from `.opencode/skills/pull-request/SKILL.md` if present, or from [OpenCode `dev`](https://github.com/anomalyco/opencode/blob/dev/.opencode/skills/pull-request/SKILL.md). Follow this file for the target repository and branch.
- Keep all six `###` headings in `.github/pull_request_template.md`, including `### Screenshots / recordings` (write `N/A` for non-UI changes). Select at least one type and check both checklist items after verification. Keep the write-up brief.
- `fix`, `chore`, and `test` PRs must reference an existing issue (`Closes #<number>` or `Fixes #<number>`) under `### Issue for this PR`; `feat`, `docs`, and `refactor` PRs are exempt.
- Keep each PR focused on one logical change. Split large or multi-feature diffs before opening.
- For UI changes, include before/after screenshots or a short recording when practical.

## Style Guide

### General Principles

- Keep things in one function unless composable or reusable
- Validate unknown values once at the boundary that owns them. Pass typed values inward instead of repeating `typeof value === "object"` and property-existence checks. Do not defensively revalidate values already guaranteed by a schema, constructor, or internal type.
- Do not extract single-use helpers preemptively. Inline the logic at the call site unless the helper is reused, hides a genuinely complex boundary, or has a clear independent name that improves the caller.
- Before adding complexity for a speculative or vanishingly unlikely race or security edge case, explain the concrete failure mode, likelihood, and complexity cost to the user and get their buy-in. Do not silently expand scope for theoretical robustness.
- Avoid `try`/`catch` where possible
- Avoid using the `any` type
- Use Bun APIs when possible, like `Bun.file()`
- Rely on type inference when possible; avoid explicit type annotations or interfaces unless necessary for exports or clarity
- Prefer functional array methods (flatMap, filter, map) over for loops; use type guards on filter to maintain type inference downstream
- In `src/config`, follow the existing self-export pattern at the top of the file (for example `export * as ConfigAgent from "./agent.js"`) when adding a new config module.
- In Effect generators, bind services to named variables before calling methods. Do not use nested service yields such as `yield* (yield* Foo.Service).bar()`.

Reduce total variable count by inlining when a value is only used once.

```ts
// Good
const journal = await Bun.file(path.join(dir, "journal.json")).json()

// Bad
const journalPath = path.join(dir, "journal.json")
const journal = await Bun.file(journalPath).json()
```

### Destructuring

Avoid unnecessary destructuring. Use dot notation to preserve context.

```ts
// Good
obj.a
obj.b

// Bad
const { a, b } = obj
```

### Imports

- Never alias imports. Do not use `import { foo as bar } from "..."` or renamed imports like `resolve as pathResolve`.
- Never use type-position `import("...")` references such as `Schema.declare<import("@opencode/plugin/effect/plugin").Plugin["effect"]>`. Only when two imports genuinely collide on a name and no other option exists, an aliased type import (`import type { Plugin as PluginDefinition } from "..."`) is permitted as a last resort — still strongly preferred not to.
- Never use star imports. Do not use `import * as Foo from "..."` or `import type * as Foo from "..."`.
- If a namespace-style value is needed, import the module's own exported namespace by name, for example `import { Project } from "@opencode/core/project"`, then reference `Project.ID`.
- Prefer dynamic imports for heavy modules that are only needed in selected code paths, especially in startup-sensitive entrypoints. Destructure dynamic import bindings near the top of the narrowest scope that needs them so they read like normal imports. Avoid inline chains such as `await import("./module").then((mod) => mod.value())` or `(await import("./module")).value()`. Keep branch-specific imports inside the branch that needs them to preserve lazy loading.

### Variables

Prefer `const` over `let`. Use ternaries or early returns instead of reassignment.

```ts
// Good
const foo = condition ? 1 : 2

// Bad
let foo
if (condition) foo = 1
else foo = 2
```

### Control Flow

Avoid `else` statements. Prefer early returns.

```ts
// Good
function foo() {
  if (condition) return 1
  return 2
}

// Bad
function foo() {
  if (condition) return 1
  else return 2
}
```

### Complex Logic

When a function has several validation branches or supporting details, make the main function read as the happy path and move supporting details into small helpers below it.

```ts
// Good
export function loadThing(input: unknown) {
  const config = requireConfig(input)
  const metadata = readMetadata(input)
  return createThing({ config, metadata })
}

function requireConfig(input: unknown) {
  ...
}
```

- Keep helpers close to the code they support, below the main export when that improves readability.
- Do not over-abstract simple expressions into many single-use helpers; extract only when it names a real concept like `requireConfig` or `readMetadata`.
- Do not return `Effect` from helpers unless they actually perform effectful work. Synchronous parsing, validation, and option building should stay synchronous.
- Prefer Effect schema helpers such as `Schema.UnknownFromJsonString` and `Schema.decodeUnknownOption` over manual `JSON.parse` wrapped in `Effect.try` when parsing untrusted JSON strings.
- Add comments for non-obvious constraints and surprising behavior, not for obvious assignments or control flow.

### Schema Definitions (Drizzle)

Use snake_case for field names so column names don't need to be redefined as strings.

```ts
// Good
const table = sqliteTable("session", {
  id: text().primaryKey(),
  project_id: text().notNull(),
  created_at: integer().notNull(),
})

// Bad
const table = sqliteTable("session", {
  id: text("id").primaryKey(),
  projectID: text("project_id").notNull(),
  createdAt: integer("created_at").notNull(),
})
```

### Experimental API

- An experimental endpoint lives at `/api/experimental/<group>/...`, its OpenAPI identifier is `experimental.<group>.<method>`, and it lands in the SDK as `client.experimental.<group>.<method>`. Its description says "Experimental: may change without compatibility guarantees."
- `packages/protocol/test/experimental-identifiers.test.ts` enforces the path and identifier match in both directions; the SDK namespace follows from the path.
- An experimental field or parameter on a stable endpoint goes under an `experimental` key (`experimental.<name>`), the same way config does (`config.experimental.*`).
- New endpoints and new default behaviors start experimental.
- To graduate one, move the route out of `/api/experimental`, drop the `experimental.` prefix, and note it in `CHANGELOG.md`.
- Experimental HTTP routes change without aliases: rename or remove the route, then update the callers.
- A breaking move of shipped SDK or plugin API (including moving it under `experimental`) keeps the old path and type names as deprecated aliases of the new ones until the next minor, each marked `@deprecated` with the replacement and "Removed in the next minor". Generated SDK moves get them from the codegen (`compile(..., { aliases: true })` in `packages/client/script/generate.ts`), not by hand.
- Experimental plugin hooks are named `experimental.*` (`experimental.ws.handshake`).

### Feature Flags

- When you open a PR, decide whether the change needs a flag: new user-visible behavior, risky core changes, and anything not ready to release get one; fixes, refactors, docs and tests do not.
- Gate risky behavior, or behavior that lands over several PRs, with a key and a description in `packages/schema/src/config/flag.ts`, and read it with `Flag.enabled("<key>")` from `@opencode/core/flag`.
- Flags default to on in local and dev builds and off in releases, except `optInOnly` flags (such as `todo`), which require an explicit `OPENCODE_FLAGS=<key>` or `experimental.<key>: true` in every build.
- Say in the PR body which flag guards the change. The reserved switches `OPENCODE_FLAGS=all` and `experimental.all_flags: true` skip opt-in-only flags; use `all,-<key>` or `experimental.<key>: false` to opt out within the respective source.
- Ship a feature by deleting its flag and the checks that read it.

## Testing

- Avoid mocks as much as possible, you shouldn't be using globalThis.\* at all unless it's the only option.
- Test actual implementation, do not duplicate logic into tests
- Tests cannot run from repo root (guard: `do-not-run-tests-from-root`); run from package directories such as `packages/core`.
- Before writing or changing tests, read the matching skill: `unit-tests` (Bun), `tui-tests` (OpenTUI), `app-e2e-tests` (Playwright in `packages/app/e2e`) or `component-tests` (Playwright on Lab pages). Use `.opencode/skills/<name>/SKILL.md` if present, or the [skills directory on OpenCode `dev`](https://github.com/anomalyco/opencode/tree/dev/.opencode/skills).

## Checks

- Run `bun run check` from the repository root as the canonical full lint and type-check verification.
- When changing files in GUI packages (`packages/app`, `packages/desktop`, `packages/gui-plugins`, `packages/plugin/src/gui`, `packages/ui`, `packages/session-ui`), also run `bun run lint:changed <base-commit>`. For Codeberth use the public `main` commit on which the work is based; use `v2.5.0` only when auditing the fork against that upstream snapshot. `bun run check` does not include this lint. Run it explicitly: the pre-push hook may skip it in a clone without a `dev` ref.
- During focused iteration, run `bun typecheck` from the affected package directory (for example, `packages/core`). Never run `tsc` directly.
- Local `typecheck` scripts use `bun check`. Upstream CI and package publishing run `typecheck:tsc`, which uses the official TypeScript compiler (`@typescript/native`). Codeberth's public repository does not run GitHub Actions; verify locally. When the compilers disagree, `tsc` is the source of truth; reproduce with `bun run typecheck:tsc` from the package directory.
- `bun check` aims to match TypeScript 7.1, not the `7.0.2` that `process.versions.typescript` reports (oven-sh/bun#46536). When `bun check` and `tsc` from the pinned `@typescript/native` report different errors, file a minimal, dependency-free repro at https://github.com/oven-sh/bun/issues, with the output of both. `bun check` writes no declaration files, so declaration-emit errors such as TS5088 or TS2883 are expected to appear only in `tsc`; do not report those.

## Plugin Loading

- Plugins load asynchronously. Server handlers never wait for them (`Plugin.awaitActivation`), never retry until something appears, and never turn slow plugins into a timeout or 503. This applies to reads and to actions such as `generate.*`, `rpc.call`, `vcs.init` and `websearch.query`.
- The server answers with what is loaded now: lists may be empty or partial on a cold Location, and an action whose model, provider or RPC hasn't loaded yet fails with not-found. That is expected, not a bug to fix on the server.
- Clients are responsible for making sure what they need is loaded before they call. Long-lived clients refresh on the matching `*.updated` event (`model.updated`, `agent.updated`, `skill.updated`, `integration.updated`, `plugin.updated`, ...). One-shot clients (CLI commands, ACP, SDK callers) wait on their side, for example by polling `plugin.list` or the entry they need. See `packages/cli/src/services/plugin-startup.ts`.
- Running the hooks that are registered and waiting for their result is fine (for example `hooks.trigger("session", "http.request", ...)`). What is not allowed is waiting for plugins to load first: if the plugin that adds a hook hasn't loaded yet, the call runs without that hook.

## Session Core

- Keep durable events minimal: record irreducible new facts and do not repeat state derivable by folding the ordered aggregate history. Enrich projections and read models with previous or derived state when consumers need self-contained views.
- Keep durable prompt admission separate from model execution. `Session.prompt(...)` publishes `session.inbox.enqueued`, whose projection inserts one durable `session_inbox` row, before scheduling advisory `SessionExecution.wake(sessionID)` unless `resume: false` requests admit-only behavior. Delivery publishes `session.inbox.delivered`; its projection consumes the inbox row and inserts the visible message in the same transaction. `session_inbox` stores only unconsumed work.
- Reusing a Session ID adopts the existing Session. Reusing a user or synthetic inbox item ID is idempotent when Session and type match: the first admission wins and the retried payload, metadata, and delivery mode are ignored, whether the item is still pending or already delivered (reconciled from the projected message without retained enqueue history). Cross-Session or cross-type reuse fails. Control items keep their operation-specific conflict behavior.
- Keep `SessionExecution` process-global and Session-ID based. Its local implementation owns the process-local Session coordinator and discovers placement through `SessionStore` plus `LocationServiceMap.get(session.location)` only when a drain starts; no layer should take a Session ID. Interruption targets the active process-local ownership chain for that Session; interruption of a known but idle or locally unowned Session is a no-op, while the public API rejects an unknown Session.
- Keep `SessionRunner`, model resolution, tool registry, permissions, and filesystem Location-scoped. Omitted `Location.workspaceID` means implicit-local placement; explicit workspace identity remains reserved for future placement semantics.
- Each step is one explicit `llm.stream` call that continues from reloaded history. Do not add an in-memory tool loop.
- Keep local Session drains process-local until clustering is implemented. `SessionRunCoordinator` joins explicit same-Session resumes, coalesces prompt wakeups, and allows different Sessions to run concurrently. A write-ahead execution claim marks a process-local busy period for restart recovery: terminal completion, failure, or user interruption releases it, while shutdown interruption and process death preserve it. Startup recovery resumes claimed Sessions with durable per-execution attempt accounting. Running subagent Jobs own recovery of the children they represent. The claim is a recovery marker, not clustered ownership, fencing, or an exactly-once guarantee.
- Keep delivery vocabulary explicit. Prompts steer by default. At safe step boundaries, steered compaction takes priority up to the first steered move control; other steers retain enqueue order. At an idle boundary, steers take priority; otherwise exactly one queued item delivers before the runner reevaluates continuation. Inbox items may be cancelled or changed between queue and steer before delivery. Promoting new user input resets the selected agent's step allowance; a batch of steers resets it once.
- One step is one logical LLM call; its durable record covers only the model-visible span. Do not write "provider turn", and do not use bare "turn" for a single call: "turn" is reserved for the future assistant-turn unit containing all steps from prompt promotion until the session would go idle.
- Keep event replay ownership separate from clustered Session execution ownership.

## Выпуск Codeberth

По договорённости с владельцем штатные локальные и релизные сборки Codeberth собирай без `--google-plan-stdin`. Не запрашивай пару Google Desktop OAuth и не считай её отсутствие препятствием для выпуска. Не извлекай её из старых сборок. Проверяй, какие способы входа доступны в готовом CLI, и указывай ограничения в описании выпуска.

Формат: заголовок `Codeberth X.Y.Z (N)`, тег `X.Y.Z-codeberth.N` без v, единственный образ `Codeberth-X.Y.Z-N-arm64.dmg`. В README и уведомлениях указывай этот образ. Во всех пользовательских текстах, включая сообщения и окно «О программе», называй выпуск только `Codeberth X.Y.Z (N)`; технические идентификаторы оставляй в ссылках, именах файлов и сравнении версий.

Команды пользователя «выкатывай», «выкладывай в релиз», «выпускай» и равнозначные формулировки в контексте релиза означают полный выпуск в `therealacaii/codeberth`, включая GitHub Release и установщик. Вопрос, цитата, запрет или явное ограничение «только в main» не являются командой выпустить релиз.

1. Проверь изменения в оригинальном OpenCode. Перенеси только нужные исправления и проверь их в Codeberth. Сверь уже завершённые исправления с публичным `main` Codeberth; если нужное исправление осталось в рабочей копии, проверь и включи его до сборки.
2. Обнови `main` в `therealacaii/codeberth` и ссылки на выпуск в README. Из чистого дерева одного коммита собери приложение и CLI следующей версии. Проверь запуск из DMG в отдельном профиле.
3. До публикации проверь обновлятор последнего публичного выпуска на тестовом ответе GitHub с планируемым тегом и фактическими именами файлов. Убедись, что он находит единственный DMG и `SHA256SUMS` содержит только одну строку с его суммой и именем.
4. Перед публикацией сверь коммит тега и сборки с актуальным публичным `main` Codeberth. Если `main` продвинулся, пересобери. Приложи один arm64 DMG и `SHA256SUMS`. Уже опубликованные версии не заменяй.
5. До отправки тега определи последний публичный выпуск через `gh api repos/therealacaii/codeberth/releases/latest --jq .tag_name`. Сохрани этот тег как исходный. Сверь SHA-256 исходного DMG с GitHub и проверь обновление с него до новой сборки в отдельном профиле, включая сохранение истории и настроек. Только после успешной проверки передай `CODEBERTH_UPGRADE_VERIFIED="$latest:$(git rev-parse HEAD)"` команде отправки тега. При смене исходного выпуска или коммита повтори проверку. Проверки совместимости старых обновляторов не заменяют эту проверку.
6. Скачай опубликованный основной образ, сверь SHA-256 с GitHub и повтори проверку обновления с того же сохранённого исходного выпуска. Пришли страницу релиза, прямую ссылку, сумму и короткую инструкцию первого запуска без Developer ID.
