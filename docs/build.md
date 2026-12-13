# Сборка и участие в разработке

[English](#english) · [Обзор](../README.md) · [Архитектура и сравнение с OpenCode](architecture.md)

Для работы над Codeberth клонируйте `therealacaii/codeberth`, проверьте `git remote -v` и начинайте от публичной `main`. Для воспроизведения Codeberth 2.5.0 (21) используйте отдельную копию тега `2.5.0-codeberth.21`. Из корня нужны Git, Bun версии из `packageManager` (1.4.4 для этого выпуска), Node.js и npm. Для сборки приложения нужен Mac с Apple Silicon и Xcode.

Сначала [проверьте дерево](#tests). Для [сборки](#mac) откройте один сеанс оболочки в корне. Ввод для `--google-plan-stdin` — две строки из разрешённой пары OAuth **настольного публичного клиента** Google: ID и клиентский секрет, затем конец ввода. Они попадут в бинарник. Не используйте конфиденциальный веб-клиент. Без пары сборка CLI с версией Codeberth остановится. Эти данные не нужны пользователю DMG. Не заменяйте комплектную CLI установленной версией OpenCode.

Изменения направляйте в `main` форка. Опишите задачу, приложите минимальный пример и результаты локальных проверок. Для изменений интерфейса обновите все 14 локалей и проверьте узкое окно. [Сообщить об ошибке или предложить функцию](https://github.com/therealacaii/codeberth/issues/new/choose) · [Шаблон PR](../.github/pull_request_template.md)

<a name="english"></a>

## Build and contribute

[Overview](readme/README.en.md) · [Architecture and upstream comparison](architecture.en.md)

Clone `therealacaii/codeberth`, verify `git remote -v` and base changes on the fork’s public `main`. To reproduce Codeberth 2.5.0 (21), use a separate checkout of `2.5.0-codeberth.21`. Install Git, the Bun version in `packageManager` (1.4.4 for this release), Node.js and npm. Packaging requires an Apple silicon Mac and Xcode.

Run the checks below. For packaging, use one shell from the repository root. Supply two lines to `--google-plan-stdin`: the authorized Google **public desktop OAuth client** ID and client secret, followed by EOF. They are embedded in the binary. Never use confidential web client credentials. A Codeberth version build requires this pair; DMG users do not. Build the bundled CLI from the same checkout.

Target the fork’s `main`. Describe the problem, minimal reproduction and local checks. Update all 14 UI locales and check narrow windows for UI changes. [Codeberth issues](https://github.com/therealacaii/codeberth/issues/new/choose) · [PR template](../.github/pull_request_template.md)

<a name="tests"></a>

## Локальные проверки / Local checks

```sh
bun install --frozen-lockfile
bun run check
(cd packages/core && bun test test/quota-strategies.test.ts test/quota-recovery.test.ts test/quota-app-server.test.ts test/quota.test.ts)
(cd packages/gui-plugins && bun test src/btw/machine.test.ts src/browser/github-pr.test.ts src/browser/session-links.test.ts)
git diff --check
```

Для изменений GUI / For GUI changes, with `origin` pointing to Codeberth:

```sh
bun run lint:changed "$(git merge-base HEAD origin/main)"
```

Примеры / Examples: [navigation](../packages/app/e2e/regression/new-navigation.spec.ts), [side chat](../packages/app/e2e/regression/btw-sidebar.spec.ts), [network recovery](../packages/app/e2e/regression/timeline-stream.spec.ts), [panel resizing](../packages/app/component-tests/resize-handle.spec.ts), [memory](../packages/core/test/personal-memory.test.ts), [import](../packages/desktop/src/main/files/chat-import.test.ts), [updates](../packages/gui-plugins/src/updater/codeberth.test.ts).

<a name="mac"></a>

## macOS arm64 · Codeberth.app

Новый временный каталог обязателен: сборщик очищает `--outdir`. Команды создают локальное приложение без публикации. Проверяйте его в отдельном профиле.

Use a fresh temporary directory: the CLI builder clears `--outdir`. These commands build an unpacked local app without publishing. Test in an isolated profile.

```sh
export OPENCODE_VERSION=2.5.0-codeberth.21
stage=$(mktemp -d)
export OPENCODE_CODEBERTH_CLI_DIR="$stage/resources"
mkdir "$OPENCODE_CODEBERTH_CLI_DIR"
(cd packages/cli && OPENCODE_CHANNEL=latest bun script/build.ts --single --skip-install --google-plan-stdin --outdir="$stage/cli")
cp "$stage/cli/cli-darwin-arm64/bin/opencode" "$OPENCODE_CODEBERTH_CLI_DIR/opencode-cli"
printf '%s\n' "$OPENCODE_VERSION" > "$OPENCODE_CODEBERTH_CLI_DIR/opencode-cli.version"
node script/stage-quota-gui.mjs "$stage/quota"
export OPENCODE_CODEBERTH_PREVIEW=1 OPENCODE_CHANNEL=local OPENCODE_QUOTA_GUI_STAGE="$stage/quota"
cd packages/desktop
bunx --no-install electron-vite build
./node_modules/.bin/electron-builder --mac --arm64 --dir --publish never \
  --config electron-builder.config.ts -c.mac.identity=null \
  -c.directories.output="$stage/desktop"
```

[CLI](../packages/cli/script/build.ts) · [Electron](../packages/desktop/electron-builder.config.ts) · [Quota GUI: packaging and verification](../script/quota-gui-staging/README.md)
