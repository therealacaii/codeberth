# Сборка и участие в разработке

[English](#english) · [Обзор](../README.md) · [Архитектура и сравнение с OpenCode](architecture.md)

Для работы над Codeberth клонируйте `therealacaii/codeberth`, проверьте `git remote -v` и начинайте от публичной `main`. Для воспроизведения Codeberth 2.5.0 (22) используйте отдельную копию тега `2.5.0-codeberth.22`. Из корня нужны Git, Bun версии из `packageManager` (1.4.4 для этого выпуска), Node.js и npm. Для сборки приложения нужен Mac с Apple Silicon и Xcode.

<a name="dev"></a>

## Как проверить первую правку

- **Текст или ссылка.** Откройте предпросмотр Markdown, пройдите по изменённым ссылкам и выполните `git diff --check`. Установка зависимостей не нужна.
- **Окно приложения.** Команды ниже запускают интерфейс и службу из исходников. Данные Google и сборка DMG не нужны.
- **Готовое приложение.** Чтобы проверить комплектный CLI, встроенный Quota GUI и первый запуск, перейдите к [сборке macOS](#mac).

Из корня репозитория:

```sh
bun install --frozen-lockfile
OPENCODE_CODEBERTH_PREVIEW=1 bun run dev:desktop
```

В окне разработки откройте тестовую папку и найдите изменённый экран. Остановите процесс через `Ctrl+C`. Этот режим может использовать имеющиеся данные. Для проверки с пустой историей используйте [отдельный профиль](#isolated).

При запуске из исходников только вход по плану Google AI Ultra требует `CODEBERTH_GOOGLE_CLIENT_ID` и `CODEBERTH_GOOGLE_CLIENT_SECRET`. [Где искать код](architecture.md#map) · [Какие проверки выбрать](#tests)

Изменения направляйте в `main` форка. Опишите задачу, приложите минимальный пример и результаты локальных проверок. Для изменений интерфейса обновите все 14 локалей и проверьте узкое окно. [Сообщить об ошибке или предложить функцию](https://github.com/therealacaii/codeberth/issues/new/choose) · [Шаблон PR](../.github/pull_request_template.md)

<a name="english"></a>

## Build and contribute

[Overview](readme/README.en.md) · [Architecture and upstream comparison](architecture.en.md)

Clone `therealacaii/codeberth`, verify `git remote -v` and base changes on the fork’s public `main`. To reproduce Codeberth 2.5.0 (22), use a separate checkout of `2.5.0-codeberth.22`. Install Git, the Bun version in `packageManager` (1.4.4 for this release), Node.js and npm. Packaging requires an Apple silicon Mac and Xcode.

For docs, preview Markdown, follow changed links and run `git diff --check`. For the desktop UI, run `bun install --frozen-lockfile` and then `OPENCODE_CODEBERTH_PREVIEW=1 bun run dev:desktop` from the root. Open a test folder and check your change. Stop with `Ctrl+C`. Development can reuse existing data. For a clean first launch, use the [packaged app](#isolated).

Only Google AI Ultra sign-in from source needs `CODEBERTH_GOOGLE_CLIENT_ID` and `CODEBERTH_GOOGLE_CLIENT_SECRET`. [Packaging](#mac) includes the CLI and Quota GUI. See the [package map](architecture.en.md#map) and [checks](#tests).

Target the fork’s `main`. Describe the problem, minimal reproduction and local checks. Update all 14 UI locales and check narrow windows for UI changes. [Codeberth issues](https://github.com/therealacaii/codeberth/issues/new/choose) · [PR template](../.github/pull_request_template.md)

<a name="tests"></a>

## Локальные проверки / Local checks

После установки зависимостей проверяйте код из корня. Тесты запускайте внутри изменённого пакета. Для изменений публичного API перегенерируйте клиент из `packages/client`. Для переводов сверяйте все 14 языков и параметры строк.

After installing dependencies, run the general checks at the root and tests inside the affected package. Regenerate the client for public API changes. Check all 14 UI languages and placeholders for translation changes.

```sh
bun run check
git diff --check
```

Примеры по задаче / Choose the relevant examples:

```sh
# Public Protocol or Server HttpApi only
(cd packages/client && bun run generate)
# App
(cd packages/app && bun run test:unit)
# Quotas
(cd packages/core && bun test test/quota-strategies.test.ts test/quota-recovery.test.ts test/quota-app-server.test.ts test/quota.test.ts)
# Side chat and browser
(cd packages/gui-plugins && bun test src/btw/machine.test.ts src/browser/github-pr.test.ts src/browser/session-links.test.ts)
```

Для GUI дополнительно выполните команду ниже. Нужен `origin/main` из `therealacaii/codeberth`. Если `origin` указывает на ваш форк, подставьте имя remote Codeberth. Хук `pre-push` может пропустить эту проверку без ветки `dev`.

For GUI changes, run this separately. Use the remote for `therealacaii/codeberth` in place of `origin` if needed. The pre-push hook can skip this check without a `dev` ref.

```sh
bun run lint:changed "$(git merge-base HEAD origin/main)"
```

Примеры / Examples: [navigation](../packages/app/e2e/regression/new-navigation.spec.ts), [side chat](../packages/app/e2e/regression/btw-sidebar.spec.ts), [network recovery](../packages/app/e2e/regression/timeline-stream.spec.ts), [panel resizing](../packages/app/component-tests/resize-handle.spec.ts), [memory](../packages/core/test/personal-memory.test.ts), [import](../packages/desktop/src/main/files/chat-import.test.ts), [updates](../packages/gui-plugins/src/updater/codeberth.test.ts).

<a name="mac"></a>

## macOS arm64 · Codeberth.app

Работайте в одном терминале из корня. На шаге `--google-plan-stdin` передайте через стандартный ввод две строки: ID разрешённого публичного настольного OAuth-клиента Google и его клиентский секрет, затем конец ввода. Оба значения попадут в бинарник. Не используйте конфиденциальный веб-клиент. Без пары сборка CLI с версией Codeberth остановится. Если её нет, используйте [режим разработки](#dev). Пользователю DMG эта пара не нужна.

Use one shell from the root. Supply the authorized Google public desktop OAuth client ID and client secret on separate lines via standard input to `--google-plan-stdin`, followed by EOF. Both are embedded in the binary. Never use confidential web credentials. Codeberth packaging requires this pair; development and using the DMG do not.

Новый временный каталог обязателен: сборщик очищает `--outdir`. Команды создают локальное приложение без публикации. Проверяйте его в отдельном профиле.

Use a fresh temporary directory: the CLI builder clears `--outdir`. These commands build an unpacked local app without publishing. Test in an isolated profile.

```sh
set -e
export OPENCODE_VERSION=2.5.0-codeberth.22
stage=$(mktemp -d)
export OPENCODE_CODEBERTH_CLI_DIR="$stage/resources"
mkdir "$OPENCODE_CODEBERTH_CLI_DIR"
(cd packages/cli && OPENCODE_CHANNEL=latest bun script/build.ts --single --skip-install --google-plan-stdin --outdir="$stage/cli")
cp "$stage/cli/cli-darwin-arm64/bin/opencode" "$OPENCODE_CODEBERTH_CLI_DIR/opencode-cli"
printf '%s\n' "$OPENCODE_VERSION" > "$OPENCODE_CODEBERTH_CLI_DIR/opencode-cli.version"
node script/stage-quota-gui.mjs "$stage/quota"
export OPENCODE_CODEBERTH_PREVIEW=1 OPENCODE_CHANNEL=local OPENCODE_QUOTA_GUI_STAGE="$stage/quota"
cd packages/desktop
bun script/copy-icons.ts dev
bun script/copy-metainfo.ts dev
bunx --no-install electron-vite build
./node_modules/.bin/electron-builder --mac --arm64 --dir --publish never \
  --config electron-builder.config.ts -c.mac.identity=null \
  -c.directories.output="$stage/desktop"
```

<a name="isolated"></a>

### Первый запуск в отдельном профиле / Isolated first launch

В том же терминале запустите собранный файл напрямую. Временная папка отделяет профиль окна и данные службы от обычной установки. Должен открыться мастер первого запуска без вашей истории. Пропустите импорт и проверьте настройки. Завершите через `⌘Q`.

In the same shell, launch the packaged executable directly. Expect onboarding without your usual history. Skip import, check Settings and quit with `⌘Q`. A fresh profile separates app data, not access to files you open.

```sh
app="$stage/desktop/mac-arm64/Codeberth.app"
profile=$(mktemp -d)
OPENCODE_DESKTOP_TEST_ROOT="$profile" OPENCODE_TEST_HOME="$profile" \
  OPENCODE_DESKTOP_DISABLE_PROTOCOL_REGISTRATION=1 \
  "$app/Contents/MacOS/Codeberth"
```

[CLI](../packages/cli/script/build.ts) · [Electron](../packages/desktop/electron-builder.config.ts) · [Quota GUI: packaging and verification](../script/quota-gui-staging/README.md)
