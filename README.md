> **Coming soon: Codeberth 3.0.0 on Rune** · [Read the announcement](https://github.com/therealacaii/codeberth/discussions/1)

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/cover.png">
  <img width="100%" src="docs/images/cover.gif" alt="Codeberth. Many chats. One window. Based on OpenCode Desktop for Apple silicon Macs.">
</picture>

[Русский](docs/readme/README.ru.md) · English · [User guide](docs/guide.en.md) · [Build from source](docs/build.md#english)

**Codeberth** is an app for **Macs with Apple silicon (arm64)** based on OpenCode Desktop.<br>
Keep several AI chats in one window and review changes beside the replies.<br>
For your [first chat](#first-chat), open a folder, choose a model and ask it to explain the project.

## [Download for macOS · Apple silicon ↓](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.23/Codeberth-2.5.0-23-arm64.dmg)

[Codeberth 2.5.0 (23)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.23) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.23/SHA256SUMS) · **[Install and start a chat](#start)**

## Contents

- **Getting started:** [Installation](#start) · [First chat](#first-chat) · [Pair your phone](#mobile) · [Import chats](#migration)
- **Working with agents:** [Multiple chats and shared files](#tasks) · [Side questions with `/btw`](#btw) · [Folders and search](#folders) · [Plans and notifications](#more)
- **Checking changes:** [GitHub and Actions](#github) · [Built-in browser](#review)
- **Subscriptions and limits:** [Setup](#limits) · [Compare five strategies](#resets) · [Token usage](#quota) · [Interrupted replies](#recovery)
- **Reference:** [Differences from OpenCode](#compare) · [FAQ](#faq) · [Documentation](#dev)

<a name="start"></a>

## Install on your Mac

1. Open **Apple menu → About This Mac**. Look for an Apple M1 or newer chip. The installer does not run on Intel Macs.
2. [Download the DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.23/Codeberth-2.5.0-23-arm64.dmg) and [verify SHA-256](docs/guide.en.md#sha). Open the disk image and drag Codeberth to Applications.
3. Open Codeberth from Applications. The app has no Developer ID signature or Apple notarization. If macOS blocks the first launch, go to **System Settings → Privacy & Security**. Click **Open Anyway** only if the message names **Codeberth** as the blocked app.

<a name="first-chat"></a>

## Your first chat

1. You can skip permissions and import for now. Open a folder with a few familiar files.
2. Choose a model in the chat. If the list is empty, go to **Settings → Providers** and [connect a model](docs/guide.en.md#provider). Use a local model through Ollama or a cloud provider. Codeberth requires no subscription, but your provider may charge for requests.
3. Ask **“Explain what’s in this folder and which file to start with. Don’t change anything.”** Compare the answer with the file list.

You don’t need GitHub, a terminal or a separate OpenCode installation to start chatting.

<a name="mobile"></a>

## Continue a chat on your phone

The OpenCode mobile app connects to the server on your Mac. You work with the same chats and project files without copying the repository or importing your history on the phone.

1. On your Mac, open **Codeberth → Settings → Pairing** and click **Pair device**.
2. Scan the QR code with the OpenCode app on your phone. If the code expires, click **Refresh** on your Mac.
3. Open the same project on your phone and look for the reply about your files in your first chat.

The devices can use different networks. For remote access over the internet, keep your Mac online and the OpenCode server running. Wake your Mac if it goes to sleep. Turning off **Remote access** disconnects paired devices. You’ll need to pair them again after turning it back on.

<a name="tasks"></a>

## Multiple chats in one window

Atlas is the fictional book catalog in the screenshots and GIFs. Its `atlas-demo/catalog` repository, GitHub checks, agent replies and usage figures are examples. You’ll see your own project data instead.

A reader searches for “ocean”, opens a book and goes back. The search is gone. Ask one agent to keep the query in the URL. **Option-click the Filters chat** to open it on the right. You can work out how to test genres and dates while the agent works on search.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/split.png">
  <img width="100%" src="docs/images/split.gif" alt="Atlas with separate drafts for catalog search and filter tests">
</picture>

> [!IMPORTANT]
> **Each chat has its own draft, but chats in the same folder share files.** If several agents edit the same line, a later write can overwrite an earlier change. The order of replies doesn’t tell you which edit is on disk. [Give independent tasks separate Git working copies](docs/guide.en.md#git) or ask one agent to edit and the others to review only.

Closed a tab too soon? **⇧⌘T** brings back the draft and its attachments.

<details>
<summary>Navigate chats from the keyboard</summary>

| In the project session list | Shortcut |
|---|---|
| Open the selected chat | Enter |
| Open it alongside the current chat | ⌥Enter |
| Start a chat in this project | ⌘Enter |

In split view, use **⌘⌥↑** or **⌘⌥↓** to focus the other editor. **⌘W** closes the active tab and keeps the neighboring chat on screen.

</details>

<a name="btw"></a>

### Ask a side question with `/btw`

Type `/btw What if the query is just spaces?` The side chat has its own queue and stop button. Select the useful part of the answer and quote it in your main draft. Click the quote later to jump back to its source.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/side-chat.png">
  <img width="100%" src="docs/images/side-chat.gif" alt="A side question about whitespace and a draft test request in the main chat">
</picture>

<a name="github"></a>

## GitHub: from a failed check to a pull request review

Press **⌘G** and look for the red status in Repositories. In the screenshot, `atlas-demo/catalog` has a failing check. Pin frequently used repositories or add them to Favorites. Each group keeps its own pin order. Mark a result as seen to hide it until a new result arrives.

![Repository checks with shortcuts to Issues, pull requests and Actions](docs/images/github.png)

1. Open **Actions**, choose the branch and workflow run, then inspect the failed step in the job log.
2. Select the error lines and choose **Send to agent**. Pick a chat. The excerpt and link go into your draft for you to review and send.
3. Click **View changes** below the reply. Here the search function trims whitespace and returns the full catalog for an empty query.
4. Push your branch and create a pull request from the chat. Open the review queue to comment on a line, request changes or approve a PR.

![Local changes to search.ts against HEAD beside the chat](docs/images/review.png)

<details>
<summary>What works without signing in? How do I connect GitHub?</summary>

Open public pull requests and checks from chat links without signing in. For the repository catalog and actions under your own account, install [GitHub CLI](https://cli.github.com/) and use macOS Keychain. Turn on **Settings → Integrations → GitHub → Advanced integration** and choose an account.

Link an issue to a chat to get back to the fix from the discussion. You can pass along a single comment or a selection of code. Rerunning failed jobs and merging require the corresponding permissions. Check the account, branches and CI result before merging.

</details>

<a name="review"></a>

## Try the fix as a reader

When the agent starts a local server, click **Open server** in the chat. Search for “ocean”, open a book and go back. Are the query and results still there?

![The Atlas catalog open in the built-in browser beside the test steps](docs/images/browser.png)

Pick a phone preset, rotate the screen or set an exact width. If a button slips out of place, mark it on the screenshot. The agent gets the viewport size and orientation with your note. [Using the browser](docs/guide.en.md#browser)

<a name="limits"></a>

## Subscriptions and limits: choose a strategy

An overnight test run can wait. For a review that needs a particular model, you might prefer to decide each time. Set the order of your connections in **Settings → Subscriptions and limits**. A project, folder or chat can inherit your strategy or use its own.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/subscription-strategies.png">
  <img width="100%" src="docs/images/subscription-strategies.gif" alt="Manual, Economy and Balanced strategies">
</picture>

<a name="resets"></a>

### Compare the five strategies

**Balanced** is the default. Automatic resets are off. Until you enable them, Codeberth skips the reset step, so Balanced and Continuous follow the same order.

| Strategy | Order of actions | Choose it to… |
|---|---|---|
| Economy | Free model → subscription → wait → reset | Run a low-priority task |
| Balanced (default) | Subscription → free model → reset → wait | Save cards when a model is available |
| Continuous | Reset → subscription → free model → wait | Stay on the same model if possible |
| Manual | Pick an available model, reset, wait or cancel | Decide each time |
| Custom | Example: wait → subscription → free model → reset | Wait up to five minutes before switching |

A reset card can restore access before the scheduled renewal on supported plans. You can enable automatic resets separately for each strategy. Switching models uses no card, but the new request may cost money.

**Paid fallback is off by default.** With a compatible OpenAI key, you can require confirmation or set a budget for automatic fallback. Requests return to Codex when the subscription recovers. [Fallback and resets](docs/subscriptions.en.md)

<a name="quota"></a>

## Check remaining quota and trace token usage

Each ring above the chats tracks a separate limit. One subscription might have both a five-hour window and a weekly one. Click a ring to see when that limit renews.

Open **⇧⌘U → Analytics**. In Atlas, most input came from the cache. Compare days on the chart, then open Models to see which models handled the requests.

<img width="472" src="docs/images/quota-usage.png" alt="Seven days of token usage in the demo project">

Local models appear in analytics without cloud quota indicators. Token counts, API-equivalent estimates and subscription usage measure different things. If there’s no price, the estimate stays unknown.

<a name="recovery"></a>

<details>
<summary>What should I check if a reply stops?</summary>

Look for a pending question or permission request. If you hit a limit, check the renewal time and available connections. After a network failure, check whether the command already ran before retrying the last failed request in the chat.

</details>

<a name="folders"></a>

## Chat folders and search

Choose **New chat folder** in the project menu. Drag Search guide into Documentation. The writers can now use a different subscription strategy from the developers working on search.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/chat-folders.png">
  <img width="100%" src="docs/images/chat-folders.gif" alt="Moving Search guide into Documentation">
</picture>

Forgot the chat title? Search for a phrase from the conversation. Choosing a match expands the folder and highlights the message. Include archived chats to read an old decision without restoring the chat.

<a name="migration"></a>

## Bring your history with you

At first launch or via **⇧⌘P → Bring your chats over**, choose a project folder and select the conversations you want. Codeberth supports Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor and Antigravity. You can also add export files. The original chats stay where they are.

![Three OpenCode chats selected in the import dialog](docs/images/chat-import.png)

Import memory and instructions separately. Review the rules first: a convention from one project may get in the way of another. [Sources and formats](docs/guide.en.md#import)

<a name="more"></a>

## While your agent works

- Open the list in the chat header to approve the plan, see which test is running and pick up the report from Artifacts. Compare versions and save a copy.
- Enable reply notifications in **Settings → Permissions** before switching chats. A test notification checks delivery to macOS Notification Center.
- For a native app, open the [iOS simulator](docs/guide.en.md#setting-up-the-ios-simulator). The experimental panel needs Xcode with an iOS runtime.

<a name="compare"></a>

## How Codeberth differs from OpenCode Desktop

Codeberth builds on [OpenCode v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0) and keeps its models, agents, tools, permissions, Skills and MCP support.

| Area | In Codeberth |
|---|---|
| Chats | Multiple editors in one window, a separate queue for `/btw` and subscription strategies for individual folders. |
| GitHub | Send an error from an Actions log to a chat draft, then open a PR review from the chat. |
| Limits | Rings show remaining quota. You choose what happens when it runs out. |
| Build limitations | The installer is for Apple silicon Macs only. Gemini requires an API key. Google AI subscription sign-in through Google Desktop OAuth is unavailable. API usage may incur separate charges. |

[Codeberth 2.5.0 (23) release notes in Russian](docs/releases/2.5.0-codeberth.23.md)

<a name="faq"></a>

## FAQ

**Can I work without a cloud subscription?** Yes. Connect a local model and select it in the chat. Download the model ahead of time to work offline. Tools such as GitHub and web search still need an internet connection.

**How do I bring my workflow over?** Put project rules in `AGENTS.md`, write a Skill for recurring tasks and connect external tools through MCP. For example, put the test command in your project rules and use a Skill to describe how to check the catalog before each release.

**What if several agents already edited the same file?** Stop the tasks writing to that file and save a copy. Click **View changes** to compare the result with the last commit. Codeberth doesn’t automatically roll back overlapping edits. Choose which lines to keep manually. Reverting the entire file can discard your own uncommitted changes too.

**What leaves my Mac?** With the local service, history stays on your Mac. A cloud model receives the request and its context, including supplied files, instructions and tool results. Permission rules can allow edits and commands immediately, ask you first or block them.

**Will I keep my chats?** Replace the app and keep the profile and service. When connecting to the same compatible OpenCode service, you don’t need to reimport its history. [Update instructions](docs/guide.en.md#updating-the-app)

<a name="dev"></a>

## Documentation and contributions

[Documentation](docs/README.md#english) · [Code map](docs/architecture.en.md#map) · [Build and test](docs/build.md#english) · [Contribute](CONTRIBUTING.md) · [Report a bug](https://github.com/therealacaii/codeberth/issues/new/choose) · [Report a vulnerability privately](SECURITY.md)

Codeberth by [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). [Original OpenCode and contributors](https://github.com/anomalyco/opencode) · [MIT license](LICENSE)
