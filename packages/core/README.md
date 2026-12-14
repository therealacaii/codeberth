# @opencode/core

The [server](../server/src/) calls these services to run agents and persist sessions. Start in [session](src/session/) for prompts, the queue and model execution, [quota](src/quota/) for subscription fallback, [plugin/provider](src/plugin/provider/) for provider integrations, and [database](src/database/) for storage and migrations.

The UI reaches Core through the client and HTTP API. See the [package map](../../docs/architecture.en.md#map) and [local checks](../../docs/build.md#tests).
