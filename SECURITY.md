# Codeberth security

**Нашли уязвимость?** [Сообщите о ней приватно в Codeberth](https://github.com/therealacaii/codeberth/security/advisories/new). Не публикуйте детали в Issues. Укажите версию приложения и macOS, последствия и шаги воспроизведения на тестовых данных. Не прикладывайте ключи, токены или личные переписки.

## Reporting security issues

For Codeberth or if you are unsure where the issue belongs, [send a private report to Codeberth](https://github.com/therealacaii/codeberth/security/advisories/new). Include the app and OS versions, impact and minimal steps using synthetic data. Omit credentials and private conversations. Avoid public issues for vulnerability details.

If you can reproduce the issue in unmodified OpenCode, also follow [upstream’s security policy](https://github.com/anomalyco/opencode/security/policy).

## Threat Model

### Overview

Codeberth is an AI-powered coding assistant that runs locally on your machine. It provides an agent system with access to powerful tools including shell execution, file operations, and web access.

### No Sandbox

Codeberth does **not** sandbox the agent. The permission system exists as a UX feature to help users stay aware of what actions the agent is taking - it prompts for confirmation before executing commands, writing files, etc. However, it is not designed to provide security isolation.

If you need true isolation, use an isolated environment such as a VM.

### Server Mode

Server mode is opt-in only. When enabled, set `OPENCODE_SERVER_PASSWORD` to require HTTP Basic Auth. Without this, the server runs unauthenticated (with a warning). It is the end user's responsibility to secure the server - any functionality it provides is not a vulnerability.

### Out of Scope

| Category                        | Rationale                                                               |
| ------------------------------- | ----------------------------------------------------------------------- |
| **Server access when opted-in** | If you enable server mode, API access is expected behavior              |
| **Sandbox escapes**             | The permission system is not a sandbox (see above)                      |
| **LLM provider data handling**  | Data sent to your configured LLM provider is governed by their policies |
| **MCP server behavior**         | External MCP servers you configure are outside our trust boundary       |
| **Malicious config files**      | Users control their own config; modifying it is not an attack vector    |
