<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/codeberth-wordmark-dark.gif">
    <img src="docs/images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

<p align="center">Codeberth is an <a href="https://github.com/anomalyco/opencode">OpenCode Desktop</a> fork for running several tasks in one project.</p>

<p align="center">
  <a href="https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.20/Codeberth-2.5.0-20-arm64.dmg">Codeberth 2.5.0 (20) · DMG · Apple Silicon</a> ·
  <a href="https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.20">Release and SHA-256</a>
</p>

<p align="center">
  <a href="README.md">English</a> |
  <a href="README.zh.md">简体中文</a> |
  <a href="README.zht.md">繁體中文</a> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.de.md">Deutsch</a> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.it.md">Italiano</a> |
  <a href="README.da.md">Dansk</a> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.pl.md">Polski</a> |
  <a href="README.ru.md">Русский</a> |
  <a href="README.bs.md">Bosanski</a> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.no.md">Norsk</a> |
  <a href="README.br.md">Português (Brasil)</a> |
  <a href="README.th.md">ไทย</a> |
  <a href="README.tr.md">Türkçe</a> |
  <a href="README.uk.md">Українська</a> |
  <a href="README.bn.md">বাংলা</a> |
  <a href="README.gr.md">Ελληνικά</a> |
  <a href="README.vi.md">Tiếng Việt</a>
</p>

![Two independent Codeberth sessions with different recipients and drafts in one window](docs/images/split.png)

One session is updating search while another is checking routes. Open them side by side, keep a separate draft in each, and view the other task’s PR without leaving your current session.

## What’s changed since OpenCode v2.5.0

| When you need it | What Codeberth adds |
|---|---|
| You’re working on two tasks in parallel | Full sessions side by side. Each has its own message editor, recipient, and sidebar tabs. Panel widths and drafts are saved. |
| You need a detail from a reply, but you’ve already drafted your main question | A side conversation about a quote you select. You can bring just the snippet you need back into your main draft without copying the whole conversation. |
| The other task has a pull request ready | A PR card right next to the session entry, with its status and a link. No need to switch chats. |
| You’re moving from another tool | A wizard brings selected chats from multiple sources into one project. Rules and notes are imported separately, with a preview. |
| Multiple models need to know the project rules | An instruction file editor and managed memory with personal and project scopes. You choose what to save and what to share with models. |
| You’re testing an iOS app with an agent | An experimental simulator panel shows the live screen next to the conversation. Handing control over to the agent is a separate action. |

OpenCode provides model selection, tool execution, permissions, and MCP. The fork remains compatible with the shared local history. Most of its changes are in the workspace, data migration, and context management.

![A side conversation about an empty search query next to the main task in the Atlas project](docs/images/side-chat.png)

## Documentation

| What you want to do | Where to look |
|---|---|
| Get started, install, or update the app | [Installation and first launch](docs/guide.en.md) |
| Learn how to use the workspace tools | [Features](#features) · [Gallery](#gallery) |
| Import conversations, rules, and notes | [Import and memory](docs/guide.en.md#import) |
| Find out where history, settings, and tools live | [Architecture, stack, and project structure](docs/architecture.en.md) |
| See planned features and future directions | [Codeberth roadmap](docs/desktop-preview/ROADMAP.md) (Russian) |

## For code reviewers

The fork is based on [OpenCode v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0). At the [reviewed `main` snapshot](https://github.com/therealacaii/codeberth/tree/1d3c5c7a5883dcb66238f23be636a6bc8253f95a), the diff spans **408 files, +15,235 / −10,693 lines**. The count includes documentation, tests, the generated client, and removed upstream workflows.

The CLI is built from this fork’s source and bundled with the app. The public repository has no GitHub Actions workflows for Codeberth. Linters, type checks, and selected tests are run locally. No coverage percentage has been published.

[Overview of changes, comparison commands, and links to tests](docs/architecture.en.md#compare-with-opencode)

<a name="features"></a>

## Features

### Projects and parallel tasks

- Use search to find a session, reopen a recent one, or pin a project. The “In Progress” section brings together active tasks and results you haven’t viewed. The “Needs a Response” filter helps you find requests that are waiting for a decision.
- Open a session next to your current one. Each panel has its own chat, input field, draft, and sidebar tabs. Drag the divider to adjust the width. In a narrow window, you can still switch between open panels. Widen the window to restore the layout.
- Check who will receive your message right next to the editor. The branch and working copy help you tell two tasks apart in the same repository. Opening a chat side by side doesn’t create a new Git working copy on its own.

### Conversations, goals, and follow-ups

- Chat with the agent in your main conversation, choose a model, and attach context. To set a task as a goal, turn on the toggle before sending. You can pause, resume, or clear the goal.
- Select text in a reply and ask a question about the quote, or open a side chat with `/btw`. Side chats have their own history and drafts. You can copy the part of a reply you need into your main draft without losing what you’ve already typed. Nothing is sent until you send it.
- After a reply, you can accept a suggested next message. If the connection drops, “Continue” picks up where the request left off without resending the same text.
- Follow progress in the feed, including interim comments. Open the plan, tasks, context, and artifacts when you need them so they don’t take up space next to the editor all the time.

### Files, checks, and GitHub

- Jump from the result summary to the changes in your working copy. The review shows the branch, comparison base, file list, and added and deleted lines. A comment on a line stays linked to the source file and the diff.
- The check summary next to the reply shows commands and their results. It helps you tell which checks actually ran and which ones the agent merely suggested running.
- Pull request links are grouped **by session**. View the other task’s PR right from the navigation pane. Duplicate links are shown only once. When metadata is available, you can see whether the PR is open, closed, or merged.
- For local files, you can jump to the source or use Finder actions. Open a file, terminal, or browser in the sidebar. Links to files in GitHub Releases support downloads.

### Instructions, memory, and migration from other tools

- The project editor lets you open an existing `AGENTS.md`, use `CLAUDE.md` as a supported alternative, or create rules. If the file changes outside the editor, you’ll see a conflict notification.
- Memory notes can be personal or project-specific. You can turn off sharing notes with the model. You can edit, accept, or dismiss a suggestion from the conversation. A suggestion on its own saves nothing.
- The migration wizard accepts chat history from Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, and Antigravity, as well as supported portable JSON. Select memory and instructions separately in the preview. [How migration works →](docs/guide.en.md#import)

**Chat migration wizard.** Two conversations are selected for the Atlas project, one from Claude Code and one from Codex. The Cursor chat won’t be imported.

![Chat migration wizard showing the destination folder, three sources, and two selected conversations](docs/images/chat-import.png)

**Project memory.** The Atlas preview shows one shared note and two project notes. The “Included in the preview” label shows which notes the model will receive.

![Memory settings showing the selected Atlas project and the scope of each note](docs/images/project-memory.png)

### Developer tools and iOS Simulator

- The client uses OpenCode’s model providers, agents, tools, permissions, plugins, and MCP servers. The availability of each integration depends on how the service is configured.
- The experimental iOS Simulator panel puts a device next to the chat. You can choose a device and iOS version, see the live screen, and tap or swipe. It requires macOS, Xcode, and a simulator runtime. Agent control is enabled separately for the selected device and requires a configured integration.
- Codeberth features are available in Russian and English, with keyboard controls and layouts for narrow windows.

**Simulator next to the chat.** On the left, a conversation about testing gestures in the Atlas project. On the right, an iPhone 17 running the test app. The “Give agent control” button is visible above the device screen.

![Codeberth in the Dusty Rose theme, with a chat about testing touch input and an iPhone 17 simulator running iOS 27.2 in the adjacent panel](docs/images/ios-simulator.png)

<a name="gallery"></a>

## Gallery

The screenshots were taken in Codeberth’s default Dusty Rose theme using a fictional project called Atlas. The main session is about catalog search, and the session next to it is about routes. The first screenshot in the README shows both editors; the screenshot above shows a side conversation with its own input field.

**PR for the other task.** The PR card for the “Catalog Routes” session is open, while the draft question about search stays in the current session.

![Viewing the pull request for a neighboring chat from the session list](docs/images/pull-requests.png)

**Main session.** The agent’s reply, the result of its work, and the next question still in draft.

![Catalog Search chat with a plan for the changes and an unsent message](docs/images/session.png)

**Working copy review.** The reply stays on the left. The branch, comparison base, and changed file are shown on the right.

![Git changes panel for src/catalog/search.ts next to the task discussion](docs/images/review.png)

## Technologies

| Component | Implementation |
|---|---|
| Desktop app | Electron, electron-vite, electron-builder |
| User interface | TypeScript, SolidJS, Vite, shared OpenCode components |
| Service and tools | Bun, Effect, OpenCode CLI with Codeberth changes |
| Local data | SQLite, Drizzle ORM; UI settings are stored in the app profile |
| Checks | Bun Test, Playwright, isolated Chromium and Electron scenarios |
| Distribution | DMG image for Apple Silicon; Codeberth releases are published on GitHub Releases |

[More about the app layers and checks →](docs/architecture.en.md)

## Origins and license

The fork was created by [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). It is based on OpenCode `v2.5.0`; later fixes are brought over separately. Original project and contributors: [anomalyco/opencode](https://github.com/anomalyco/opencode). [MIT License](LICENSE).
