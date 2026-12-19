# Безопасность Codeberth / Codeberth security

[Русский](#русский) · [English](#english)

## Русский

### Как сообщить об уязвимости

[Отправьте приватный отчёт в Codeberth](https://github.com/therealacaii/codeberth/security/advisories/new), даже если пока неясно, где возникла проблема. Не публикуйте подробности в Issues, комментариях или pull request.

Укажите в отчёте:

- версию Codeberth с номером сборки и версию macOS;
- какие настройки нужны и как воспроизвести проблему на тестовых данных;
- что вы ожидали, что произошло и к каким последствиям это может привести.

Перед отправкой удалите из текста, журналов и снимков экрана пароли, ключи API, токены, личную переписку и закрытый код.

Если проблема воспроизводится и в оригинальном OpenCode, сообщите о ней также [разработчикам OpenCode](https://github.com/anomalyco/opencode/security/policy).

### К чему у агента есть доступ

Агент работает на вашем компьютере. Он может выполнять команды, читать и изменять файлы, обращаться к сети. **Codeberth не изолирует агента в песочнице.** Запросы подтверждения позволяют проверить отдельные действия, но не ограничивают доступ на уровне операционной системы. Если нужна изоляция, запускайте Codeberth в виртуальной машине.

Если вы отдельно запускаете HTTP-сервер, задайте `OPENCODE_SERVER_PASSWORD` для базовой HTTP-аутентификации. Без пароля любой, кто может подключиться к серверу, может получить доступ к API. Ограничьте сетевой доступ к серверу.

### Что само по себе не считается уязвимостью Codeberth

- Клиент использует API сервера, к которому вы открыли доступ.
- Агент работает за пределами папки проекта. Запросы подтверждения не создают песочницу.
- Провайдер модели обрабатывает отправленные ему данные по своим правилам.
- Сторонний MCP-сервер, который вы подключили, выполняет действия на своей стороне.
- Пользователь меняет поведение приложения через собственный файл конфигурации.

Если Codeberth позволяет обойти включённую аутентификацию или передаёт данные не тому получателю, сообщите об этом приватно.

## English

### How to report a vulnerability

[Send a private report to Codeberth](https://github.com/therealacaii/codeberth/security/advisories/new), even if you're unsure where the problem originates. Keep the details out of public issues, comments, and pull requests.

Please include:

- Your Codeberth version and build number, along with your macOS version.
- Any required settings and the shortest steps to reproduce the problem using test data.
- What you expected, what happened, and how it could affect users.

Before submitting, remove passwords, API keys, tokens, private conversations, and confidential code from the report, logs, and screenshots.

If you can also reproduce the problem in unmodified OpenCode, please [report it to the OpenCode maintainers](https://github.com/anomalyco/opencode/security/policy) as well.

### What the agent can access

The agent runs on your computer. It can execute commands, read and modify files, and access the network. **Codeberth does not sandbox the agent.** Confirmation prompts let you review individual actions, but they don't restrict access at the operating system level. If you need isolation, run Codeberth in a virtual machine.

If you start a separate HTTP server, set `OPENCODE_SERVER_PASSWORD` to enable HTTP Basic authentication. Without a password, anyone who can reach the server may be able to use its API. Restrict network access to the server.

### What isn't a Codeberth vulnerability on its own

- A client uses the API of a server you've made accessible.
- The agent works outside the project directory. Confirmation prompts don't create a sandbox.
- A model provider handles the data you send it according to its own policies.
- A third-party MCP server you've connected performs actions on its own system.
- A user changes how the app behaves by editing their own configuration file.

If Codeberth lets someone bypass authentication you've enabled or sends data to an unintended recipient, please report it privately.
