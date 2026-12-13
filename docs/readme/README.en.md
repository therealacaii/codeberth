<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

**Codeberth is an independent fork of OpenCode Desktop for working on projects with AI.** Keep two tasks in one window, each with its own chat and draft. While your AI assistant (the agent) checks the code, ask about a line in its answer without interrupting the task.

If the model hits a usage limit mid-task, the agent can continue on a compatible model. Decide when to switch, how long to wait for renewal and whether to spend saved reset cards. Automatic resets are off by default.

**[Download for macOS · Apple Silicon (DMG)](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg)** · [Codeberth 2.5.0 (21)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/SHA256SUMS)

[Русский](../../README.md) · English · [All languages](README.md)

![Two chats in Atlas, each with a separate draft for search and routing](../images/split.png)

[Two tasks](#tasks) · [Limits](#limits) · [Chat folders](#folders) · [More tools](#more) · [Install](#start) · [Comparison](#compare) · [FAQ](#faq) · [Contribute](#dev)

<a name="tasks"></a>

## Check a search fix without losing your draft

1. **Open two tasks side by side.** Ask the agent to keep the search filter when a reader returns from a book page. Open a second chat beside it and draft a test for an empty search. Check the recipient above each editor. Drag the divider or switch between chats in a narrow window. The layout returns when you reopen the window. Each chat keeps its own browser tabs.
2. **Ask about one line.** Select “save the query in the URL” and ask “What if the query is all spaces?” in a side chat (`/btw`). Attach a screenshot or follow up. Quote just “Show the entire catalog” back into your original draft. Your text stays in place until you send it.

![Side conversation about an empty query next to the original search task](../images/side-chat.png)

3. **Find a task that needs you.** Check the work list for active jobs and unread results. Filter for pending decisions to find permission requests, including those from agents working on subtasks.
4. **Verify the fix.** Check the actual test command and result below the reply. View changes shows the branch, comparison base and changes across the working copy, including your own edits. Open the other chat’s GitHub pull request (PR) card from the sidebar. A merged PR does not tell you whether GitHub’s automated checks passed.

[Separate working copies](../guide.en.md#git) · [Attachments and side chat history](../guide.en.md#btw)

<a name="limits"></a>

## What if a model hits its limit mid-task?

The tests ran, but the model refuses the next request before starting its answer. For a recognized quota refusal, Codeberth can send the history and test result to a compatible model without rerunning the tests. The next request starts with your primary model again. If another provider must not receive the context, select Manual and choose to wait.

Open **Settings → Subscriptions and limits → Subscription strategies**. Here, Balanced applies to all projects. Resets are off, so they don’t appear in the action sequence.

<img width="545" src="../images/subscription-strategies.png" alt="Balanced strategy: try another subscription, a free model, then wait for renewal. Resets are off.">

The table shows the full order after the primary model refuses a request. Codeberth skips unavailable or disabled actions.

| Strategy | Order of actions | Choose it to… |
|---|---|---|
| Economy | Free model → subscription → wait → reset | Run a low-priority task |
| Balanced (default) | Subscription → free model → reset → wait | Save cards when a model is available |
| Continuous | Reset → subscription → free model → wait | Stay on the same model if possible |
| Manual | Pick an available model, reset, wait or cancel | Decide each time |
| Custom | Example: wait → subscription → free model → reset | Wait up to five minutes before switching |

Scheduled renewal happens over time. A saved reset card can restore access sooner on supported plans. **Automatic resets start off for each strategy separately.** Without them, Balanced and Continuous behave alike. Switching models uses no card but the new request may cost money.

In **Quota & analytics**, check remaining allowance and renewal times where reported. A percentage is not a request count. API pricing estimates are not subscription charges.

[How fallback works](../subscriptions.en.md#fallback) · [Providers and cards](../subscriptions.en.md#providers) · [Settings and alerts](../subscriptions.en.md)

<a name="folders"></a>

## One project, multiple workspaces

In Projects, open the project menu → **New chat folder**. Drag related chats into Interface and Documentation. A collapsed group still signals when a chat needs your input. Open two chats side by side or restore archived conversations from the folder menu. Files and Git branches stay put.

<img width="295" src="../images/chat-folders.png" alt="Atlas project: three catalog chats in Interface, and a search guide, glossary and getting started chat in Documentation.">

Folders only group chats until you opt in. In folder settings, set a goal like “Update search help”, add a rule like “Use sentence case” and pin a glossary path. Select “Empty searches show all books” in a reply and save it to folder memory. Enabled instructions and notes accompany subsequent requests. Ask the agent to read the glossary when needed. Conversations keep separate histories.

Keep the project strategy for Interface, choose Economy for Documentation and override it in one chat. Agent and model defaults apply only to new chats created from the folder menu. [Inheritance, moves and deletion](../guide.en.md#folders)

<a name="more"></a>

## More tools

- [Bring over chats and rules](../guide.en.md#import). Preview conversations, then choose separately which notes to share with a model.
- [Track a goal](../guide.en.md#agents). Inspect plans, tasks, background jobs and output files. Schedule a recurring check.
- [Recover after a disconnect](../guide.en.md#btw). Reconnecting the window, retrying a request and switching models are different actions.
- [Point out a problem on a website](../guide.en.md#browser). Comment on a page or element and return to the source.

<details>
<summary>Test an iPhone gesture beside a chat</summary>

Run the app in the simulator, tap a book and swipe up. To have the agent repeat the check, grant control of the selected device separately. Open the resulting screenshot in chat. The experimental pane needs macOS, full Xcode, an iOS runtime and simulator tools. [Set up iOS Simulator](../guide.en.md#setting-up-the-ios-simulator)

![The Atlas reading app running beside a chat about testing gestures](../images/ios-simulator.png)

</details>

### What’s new in Codeberth 2.5.0 (21)

Since (20): subscription strategies, bundled Quota GUI, chat folders with shared references, and attachments, network retry and independent sessions in `/btw`. Browser tabs now belong to each chat. Enlarge screenshots in the conversation.

This release improves window recovery and fixes context changes when switching chats quickly. Release checks covered performance, memory use and long-running tasks with simulated providers. Russian and English copy was revised. The interface supports 14 languages. [Release history](https://github.com/therealacaii/codeberth/releases)

<a name="start"></a>

## Install and try it

1. Check Apple menu → About This Mac. The installer is for **macOS on Apple silicon (arm64)** only. [Download the DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg) and [verify SHA-256](../guide.en.md#sha).
2. Drag Codeberth to Applications and open it there. The app has no Developer ID signature or Apple notarization. If blocked after the first launch attempt, allow Codeberth specifically in System Settings → Privacy & Security.
3. Skip import, open a test folder with a few files and choose a provider and model. No GitHub account, terminal or separate CLI installation is required. Codeberth requires no subscription. Cloud providers may require an account, API key or payment.
4. Ask **“Explain what’s in this folder and which file to start with. Don’t change anything.”** Compare the answer with the file list.

<a name="compare"></a>

## What Codeberth adds to OpenCode

[OpenCode v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0) provides agents, models, tools, permissions and external integrations through MCP. Codeberth adds side-by-side editors, extends side questions, ties context to folders and handles quota refusals according to your strategy. The bundled third-party Quota GUI plugin supplies usage analytics. The Codeberth service makes recovery decisions.

<a name="faq"></a>

## FAQ

**Can two chats edit the same file?** Yes. Use separate Git working copies to isolate changes.

**What leaves my Mac?** With the local service, history stays on your Mac. A cloud model receives the request and its context, including supplied files, instructions and tool results. Permission rules can allow edits and commands immediately, ask you first or block them.

**Will I keep my chats?** Replace the app and keep the profile and service. When connecting to the same compatible OpenCode service, you don’t need to reimport its history. [Update instructions](../guide.en.md#updating-the-app)

<a name="dev"></a>

## Documentation and contributions

[Guide](../guide.en.md) · [Architecture](../architecture.en.md) · [Build, test and contribute](../build.md#english) · [Codeberth help and bug reports](https://github.com/therealacaii/codeberth/issues/new/choose)

Fork by [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). [Original OpenCode and contributors](https://github.com/anomalyco/opencode) · [MIT license](../../LICENSE)
