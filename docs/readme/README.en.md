<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

**Two tasks, one window. Each chat keeps its own draft.**

While your AI agent fixes search, open a second chat beside it to find gaps in the tests. Curious about one line of the reply? Highlight it and ask in a side chat. Bring just the quote you need back to your draft without interrupting the agent.

Codeberth is an independent fork of OpenCode Desktop for Apple silicon Macs. See your remaining quota in the chat and choose what happens when you hit a limit. Switch to an available model or wait for the quota to renew.

[Codeberth works with the OpenCode mobile app.](../guide.en.md#mobile)

**[Download for macOS · Apple Silicon (DMG)](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.23/Codeberth-2.5.0-23-arm64.dmg)** · [Codeberth 2.5.0 (23)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.23) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.23/SHA256SUMS) · **[Install and start a chat](#start)**

[Русский](../../README.md) · English · [All languages](README.md) · [Import chats](#migration) · [Documentation](../README.md#english) · [Run from source](../build.md#english)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/split.gif">
  <img src="../images/split.png" alt="Two chats in Atlas, each with a separate draft for search and routing">
</picture>

*Atlas is a sample project. Try this in any folder with two chats.*

[Two tasks](#tasks) · [Review](#review) · [Strategies](#limits) · [Quota charts](#quota) · [Resets](#resets) · [Recovery](#recovery) · [Chat folders](#folders) · [More tools](#more) · [Comparison](#compare) · [FAQ](#faq)

<a name="tasks"></a>

## Ask a question while your agent works

1. **Open two tasks side by side.** In Catalog search, type “Add a test for an empty query.” From the Catalog routes chat menu, choose “Open beside” and type “Check the link in a new tab.” Check the recipient above each editor. Drag the divider or switch between chats in a narrow window. The layout returns when you reopen the window. Each chat keeps its own browser tabs.
2. **Ask about one line.** Select “Keep the query in the page URL”, choose “Ask about selection” and type “What if it’s just spaces?” In the side reply, select “Show the full catalog” and choose “Add to main chat draft”. The quote appears above your test request. Nothing is sent until you send it. Use `/btw` to ask a side question without quoting a passage.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/side-chat.gif">
  <img src="../images/side-chat.png" alt="Side conversation about an empty query next to the original search task">
</picture>

3. **Find a task that needs you.** Check the work list for active jobs and unread results. Filter for pending decisions to find permission requests, including those from agents working on subtasks.
4. **Verify the fix.** Check the actual test command and result below the reply. View changes shows the branch, comparison base and changes across the working copy (the project folder on disk), including your own edits. Open the other chat’s GitHub pull request (PR) card from the sidebar. A merged PR does not tell you whether GitHub’s automated checks passed.

[Separate working copies](../guide.en.md#git) · [Attachments and side chat history](../guide.en.md#btw)

<a name="review"></a>

## Check a fix against what a reader sees

Suppose search works until you open a book and go back. The catalog then forgets your query. Ask the agent in the first chat to fix it. Give the second chat a separate task:

> Don’t change any files. Find the search tests and check what happens when I return from a book page. Show me the command, the actual result and any cases the tests miss.

Compare the report with a few examples. Here’s what we expect in Atlas:

1. Search for “ocean”, open a book and go back. The field still says “ocean” and the list contains only matching books.
2. Open the results link in a new tab. You get the same search without relying on browser history.
3. Replace the query with spaces. All books appear and the URL no longer contains the old query.

If the tests pass but the second case fails, share the URL and describe which books appear. In the [session browser](../guide.en.md#browser), leave a comment on the search field. That helps distinguish a broken link from a filtering bug.

![Atlas review showing the branch and changes to the search file alongside the chat](../images/review.png)

**Before committing**, check the branch and changed files. If the diff includes your unfinished edits to the help page, ask the agent to exclude them. Use separate Git working copies when two tasks need to edit code concurrently. A chat reviewing the fix needs access to the copy containing it.

<details>
<summary>Check a pull request from another chat without switching tasks</summary>

Open the PR card next to the session in the list. Check the repository and PR number, then follow the GitHub link for checks and review comments. Local edits you haven’t pushed won’t appear in the PR.

![A pull request card for a different session in the chat list](../images/pull-requests.png)

</details>

<a name="limits"></a>

## What if a model hits its limit mid-task?

The tests ran, but the model refuses the next request before starting its answer. For a recognized quota refusal, Codeberth can send the history and test result to a compatible model without rerunning the tests. The next request starts with your primary model again. If another provider must not receive the context, select Manual and choose to wait.

Open **Settings → Subscriptions and limits → Subscription strategies**. Start with Balanced for all projects. Switch to Economy to try a free model first, or Manual to decide each time a request hits a limit. Changes save immediately. The example returns to Balanced with resets still off.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/subscription-strategies.gif">
  <img width="545" src="../images/subscription-strategies.png" alt="Switching between Balanced, Economy and Manual strategies with automatic resets off.">
</picture>

The table shows the full order after the primary model refuses a request. Codeberth skips unavailable or disabled actions.

| Strategy | Order of actions | Choose it to… |
|---|---|---|
| Economy | Free model → subscription → wait → reset | Run a low-priority task |
| Balanced (default) | Subscription → free model → reset → wait | Save cards when a model is available |
| Continuous | Reset → subscription → free model → wait | Stay on the same model if possible |
| Manual | Pick an available model, reset, wait or cancel | Decide each time |
| Custom | Example: wait → subscription → free model → reset | Wait up to five minutes before switching |

Scheduled renewal happens over time. A saved reset card can restore access sooner on supported plans. **Automatic resets start off for each strategy separately.** Without them, Balanced and Continuous behave alike. Switching models uses no card but the new request may cost money.

<a name="quota"></a>

## Quota & Usage: reading the charts

Hover over a ring in the chat header or focus it with the keyboard. In this example, Codex has exhausted its five-hour allowance but still has 58% of its weekly quota. Claude has separate limits. Each percentage belongs to a specific plan and time window, so they don’t add up to a shared balance.

<img width="455" src="../images/quota-limits.png" alt="Codex has 0% left for five hours and 58% for the week. Claude has 72% and 43% respectively.">

In the side panel, choose **+ → Quota & Usage**, then **Analytics → 7 days**. Models process text in small pieces called tokens. Each bar shows daily token usage: blue for cache reads, purple for input and green for output. Read the yellow cache hit rate line against the right axis. In this example, December 12 had the highest usage and the lowest cache hit rate.

![Sample week with 772,600 tokens and an API-equivalent estimate of about $2.60](../images/quota-usage.png)

<details>
<summary>Compare remaining quotas and usage by provider</summary>

**Quota.** Compare rows for the same time window. The OpenAI card also shows two available resets.

![OpenAI and Anthropic quota cards showing five-hour and weekly balances](../images/quota-overview.png)

**Models.** Group usage by provider or model. Colors now identify providers and the yellow line estimates the dollar cost at API rates. This isn’t a subscription bill. Two providers can process the same number of tokens at different prices.

![OpenAI and Anthropic each processed about 386,000 tokens over seven days](../images/quota-models.png)

</details>

<a name="resets"></a>

### Review a reset before confirming

Click the sliders in the chat header and expand **Quota & Usage**. Find the saved resets and select **Codex resets** for your account. Verify the window and expiry date. The fictional Atlas account has two resets available. You can close the dialog without spending one. We stopped before selecting “Use one reset” in this demo.

<img width="510" src="../images/quota-reset.png" alt="Codex confirmation for Atlas showing a five-hour window, two available resets and the expiry date.">

You can use the last card manually. Automatic and agent-triggered resets each require at least two eligible free cards so one stays in reserve. These actions have separate permissions. Across all methods, the service allows one reset per account in any 24-hour period. [Verify the outcome](../subscriptions.en.md#cards)

[How fallback works](../subscriptions.en.md#fallback) · [Providers and cards](../subscriptions.en.md#providers) · [Settings and alerts](../subscriptions.en.md)

<a name="recovery"></a>

## A reply stopped. What should I check first?

**The window disconnected.** Check the last step after reconnecting. The local service runs tasks in the background on your Mac. It may have finished the command while the window was offline. If the output is already in the chat, ask the agent to interpret it. If the request was interrupted and you see Continue, use it instead of sending the message again.

**A `/btw` question went unanswered.** Choose Continue in the side chat to retry with the attachments. The question appears only once in the history. If the discussion needs its own task, choose Continue as a separate session. Sent messages and files are copied to a new tab. Your draft stays in the side chat, and subsequent replies stay in their respective chats.

**The provider returned HTTP 429.** A temporary rate limit can also cause this response. Normal retries apply unless the provider indicates quota exhaustion. If the provider rejected your key, check the connection and active account. A quota reset won’t fix a sign-in error.

**One indicator says 58% left and another says 0%.** Check both renewal times. You may have weekly quota left but no allowance for the current five-hour window. If your strategy allows a five-minute wait and the provider reports ten minutes until renewal, Codeberth moves to the next permitted action. [Configure waiting and check reset usage](../subscriptions.en.md)

<a name="folders"></a>

## Organize project chats into folders

Folders group chats without moving files or changing Git branches. Use [separate working copies](../guide.en.md#git) to isolate code changes.

In Atlas, the search guide sits alongside interface tasks. Move it into a new folder and give that folder its own subscription strategy.

1. In Projects, open the Atlas menu → **New chat folder**. Enter “Documentation” and choose Save.
2. Drag Search guide from Interface onto Documentation. Alternatively, open the chat menu → **Move to folder** → Documentation.
3. In the Documentation menu, open **Folder settings**. Expand “Model · Agent · Strategy”, choose Economy and save. Interface still inherits the project strategy.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/chat-folders.gif" width="760">
  <img width="295" src="../images/chat-folders.png" alt="Create Documentation, move Search guide from Interface and choose Economy for the new folder.">
</picture>

Folders only group chats until you opt in. In folder settings, set a goal like “Update search help”, add a rule like “Use sentence case” and pin a glossary path. Select “Empty searches show all books” in a reply and save it to folder memory. Enabled instructions and notes accompany subsequent requests. Ask the agent to read the glossary when needed. Conversations keep separate histories.

To use the project strategy again, select the inherited setting and save. Individual chats can override the folder strategy. Agent and model defaults apply only to new chats created from the folder menu. [Inheritance, moves and deletion](../guide.en.md#folders)

<a name="migration"></a>

## Bring over conversations and choose which rules to keep

Open the folder containing your code and select it as the import destination. The wizard brings over conversations. Obtain the repository itself separately if it isn’t on your Mac yet.

1. Open the import wizard at first launch or find the import command in the command palette later. Choose Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, Antigravity or portable JSON.
2. Check the destination project and select the conversations you need. For Atlas, start with the search discussion and the decision about empty queries. Open an imported chat and check its latest messages. The wizard skips conversations it recognizes on a repeat import.
3. Review rules and notes separately. Remove obsolete commands and references to the old working copy. Saving a note doesn’t automatically enable sending it to the model.

![Import wizard showing the destination folder and two conversations selected for import](../images/chat-import.png)

### Where to put a decision

- **One request:** keep “Just check the tests for now” in the message.
- **Help writers:** save “An empty query shows all books” in the Documentation folder’s memory.
- **The whole team:** use the project editor to add the test command to `AGENTS.md`. Review the file before committing it.
- **Personal preferences:** save “Start with a short summary” in Personalization. Personal and project memory require the experimental `personal_memory` flag. Folder memory works independently.

[More about importing data and managing memory](../guide.en.md#import)

<a name="more"></a>

## More tools

- [Track a goal](../guide.en.md#agents). Inspect plans, tasks, background jobs and output files. Schedule a recurring check.
- [Point out a problem on a website](../guide.en.md#browser). Comment on a page or element and return to the source.

<details>
<summary>Test an iPhone gesture beside a chat</summary>

Run the app in the simulator, tap a book and swipe up. To have the agent repeat the check, grant control of the selected device separately. Open the resulting screenshot in chat. The experimental pane needs macOS, full Xcode, an iOS runtime and simulator tools. [Set up iOS Simulator](../guide.en.md#setting-up-the-ios-simulator)

![The Atlas reading app running beside a chat about testing gestures](../images/ios-simulator.png)

</details>

### What’s new in Codeberth 2.5.0 (23)

Open the list at the top of a chat to see the plan, tasks and shared files. Go to **Settings → Permissions** to check macOS access and test notifications. [Release notes in Russian](../releases/2.5.0-codeberth.23.md)

### In the previous release

Drag project and folder headings to reorder the sidebar. The order survives a restart. You can also color folders and find side chats in search.

Mark up screenshots in the browser or iOS Simulator, start a chat from a GitHub issue or PR, and add CI failures or review comments to a draft. [Release notes in Russian](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.22)

<a name="start"></a>

## Install and try it

1. Check Apple menu → About This Mac. The installer is for **macOS on Apple silicon (arm64)** only. [Download the DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.23/Codeberth-2.5.0-23-arm64.dmg) and [verify SHA-256](../guide.en.md#sha).
2. Drag Codeberth to Applications and open it there. The app has no Developer ID signature or Apple notarization. If blocked after the first launch attempt, allow Codeberth specifically in System Settings → Privacy & Security.
3. Skip import and open a test folder with a few files. If the model list is empty, [connect a service](../guide.en.md#provider) in **Settings → Providers**, then return to the chat. Choose a model. Codeberth requires no subscription. Cloud providers may require an account, API key or payment.
4. Ask **“Explain what’s in this folder and which file to start with. Don’t change anything.”** Compare the answer with the file list.

Chatting requires no GitHub account, terminal or separate OpenCode installation. The guide uses Terminal to verify the download checksum.

<a name="compare"></a>

## What Codeberth adds to OpenCode

[OpenCode v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0) provides agents, models, tools, permissions and MCP, a protocol for connecting external tools. Codeberth adds side-by-side editors, extends side questions, ties context to folders and handles quota refusals according to your strategy. The Codeberth service tracks usage and applies your recovery strategy.

<a name="faq"></a>

## FAQ

**Can two chats edit the same file?** Yes. Use separate Git working copies to isolate changes.

**What leaves my Mac?** With the local service, history stays on your Mac. A cloud model receives the request and its context, including supplied files, instructions and tool results. Permission rules can allow edits and commands immediately, ask you first or block them.

**Will I keep my chats?** Replace the app and keep the profile and service. When connecting to the same compatible OpenCode service, you don’t need to reimport its history. [Update instructions](../guide.en.md#updating-the-app)

<a name="dev"></a>

## Documentation and contributions

[Documentation](../README.md#english) · [Code map](../architecture.en.md#map) · [Build and test](../build.md#english) · [Contribute](../../CONTRIBUTING.md) · [Report a bug](https://github.com/therealacaii/codeberth/issues/new/choose) · [Report a vulnerability privately](../../SECURITY.md)

Fork by [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). [Original OpenCode and contributors](https://github.com/anomalyco/opencode) · [MIT license](../../LICENSE)
