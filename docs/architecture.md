# Как устроен Codeberth

Окно приложения и выполнение задачи разделены. Интерфейс показывает сессии и отправляет команды; локальная служба хранит историю и вызывает модели и инструменты. Поэтому две открытые панели могут иметь независимые черновики и работать с одной службой.

| Слой | За что отвечает | Где находится в рабочем дереве |
|---|---|---|
| Настольная оболочка | Окна Electron, интеграция с macOS и Finder, запуск и подключение к службе, упаковка приложения | `packages/desktop` |
| Интерфейс | Проекты, навигация, редактор сообщения, раскладка нескольких сессий, настройки и локализация | `packages/app` |
| Лента и компоненты | Сообщения, результаты инструментов, элементы управления и тема | `packages/session-ui`, `packages/ui` |
| Инструменты окна | Боковой чат, браузер, файлы, терминал, ревью Git, контекст, цель, симулятор и обновления | `packages/gui-plugins` |
| Клиент и API | Схемы, протокол, HTTP API, клиентские запросы и события для обновления интерфейса | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| Исполнение | Сессии, модели, разрешения, MCP, инструменты, очередь сообщений и миграции SQLite | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | Исполняемый файл, который поставляется с приложением и позволяет запустить службу | `packages/cli` |

<a name="map"></a>

## Где искать код

Путь запроса в обычном настольном приложении:

```text
desktop → app / gui-plugins → client → HTTP → server → core → ai / SQLite
```

Это путь сообщения, а не схема импортов. `schema` задаёт структуры данных, `protocol` — контракты API. `server` связывает обработчики с `core`. При изменении API [перегенерируйте клиент](build.md#tests). Во время работы `client` не импортирует `server` или `core`. Для запуска внутри одного процесса [SDK](../packages/sdk/README.md) объединяет все три пакета.

| Что изменить | С чего начать |
|---|---|
| Проекты и папки | [`packages/app/src/shell/navigation`](../packages/app/src/shell/navigation/) |
| Стратегии подписок | [`packages/app/src/settings/providers`](../packages/app/src/settings/providers/) |
| Обработка лимитов | [`packages/core/src/quota`](../packages/core/src/quota/) |
| Боковой чат | [`packages/gui-plugins/src/btw`](../packages/gui-plugins/src/btw/) |
| Браузер и карточки PR | [`packages/gui-plugins/src/browser`](../packages/gui-plugins/src/browser/) |
| Переводы приложения | [`packages/app/src/runtime/i18n`](../packages/app/src/runtime/i18n/) |
| Общие компоненты | [`packages/ui/src`](../packages/ui/src/) |
| Лента чата | [`packages/session-ui/src`](../packages/session-ui/src/) |
| Окна macOS | [`packages/desktop/src/main`](../packages/desktop/src/main/) |
| Квоты и аналитика | [`packages/gui-plugins/src/usage`](../packages/gui-plugins/src/usage/) |

## От сообщения до результата

1. Пользователь выбирает модель и отправляет сообщение из конкретной панели. Черновики других панелей остаются на месте.
2. Клиент передаёт запрос службе с идентификатором сессии. Служба принимает его в очередь и сохраняет состояние.
3. Ядро подбирает модель, инструкции и разрешённые для задачи инструменты. Ручная память учитывается в соответствии с настройками.
4. События службы обновляют ленту. Из результата можно перейти к файлу, проверкам или обзору рабочей копии, а вопрос по цитате задать отдельно через боковой чат.

## Где остаются данные

Сессии и управляемая память принадлежат службе. Вложения связаны с записями в базе и файловым хранилищем. Правила проекта хранятся в самом репозитории. У оболочки Codeberth свой профиль интерфейса; при подключении к совместимой общей службе OpenCode пользователю видна её история. Локальное хранение истории не означает автономной генерации: обработка запросов зависит от выбранного провайдера модели.

## Сборка и проверки

[Сборка, проверки и вклад в проект](build.md)

Рабочее дерево — монорепозиторий TypeScript с рабочими пространствами Bun. Базовая версия Bun — 1.4.4. Vite собирает интерфейс SolidJS, electron-vite — части настольного приложения, electron-builder — пакет macOS и образ DMG. В настольную поставку включается CLI. Пользователю не нужно собирать её отдельно.

## Как проверить отличия от OpenCode

База — OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), срез Codeberth — `3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e`. Публичная история Codeberth начинается с собственного коммита, поэтому сравниваются два дерева:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

[CLI](../packages/cli/script/build.ts) · [Desktop](../packages/desktop/electron-builder.config.ts) · [Usage](../packages/core/src/usage/) · [Tests](build.md#tests)

[К обзору Codeberth](readme/README.ru.md)
