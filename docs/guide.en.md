# Installation and first launch

Codeberth 2.5.0 (23) is available for **Macs with Apple silicon**. You do not need Git, Bun or a separate installation of the OpenCode command-line interface (CLI) for a first chat. [Русский](guide.md) · [Subscriptions and limits](subscriptions.en.md) · [Folders](#folders)

<a id="mobile"></a>

Codeberth works with the OpenCode mobile app. On your Mac, open **Settings → Pairing** in Codeberth and select **Pair device**. Scan the QR code with the OpenCode app on your phone.

<a name="sha"></a>

1. Download `Codeberth-2.5.0-23-arm64.dmg` and `SHA256SUMS` from the [release](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.23). Codeberth 2.5.0 (18) and Codeberth 2.5.0 (19) require a manual download. In Terminal run `shasum -a 256 ~/Downloads/Codeberth-2.5.0-23-arm64.dmg`. Compare all 64 characters with the checksum in `SHA256SUMS`. Do not open a mismatched file.
2. Open the disk image and drag Codeberth into Applications. Eject the disk image and launch the app from Applications.
3. The app has no Developer ID signature or Apple notarization. If macOS blocks the app on first launch, verify where you downloaded it from. You can allow the specific app in System Settings → Privacy & Security.
4. Skip import or [bring over your chats](#import). Open a project folder.

<a name="provider"></a>

## Connect your first model

1. Open **Settings → Providers**. A provider is a service that gives you access to models. If yours is connected, go to step 3.
2. Select your service and sign in. For Gemini, an API key and Google AI Ultra plan sign-in are separate connections.
3. Return to the chat and choose a model from the list. Ask “What’s in this folder? Don’t change anything.” Compare the answer with your files.

**Empty list?** Check that the service appears under connected providers, that you selected the right account and that your plan includes the model. Your provider sets access and prices.

## Setting up the iOS simulator

Open the simulator pane next to the chat. If Xcode isn’t installed yet, click “Install Xcode from the App Store,” then launch Xcode and finish setup. If only Command Line Tools are selected, select the full Xcode installation in Xcode → Settings → Locations. In Codeberth, click “Refresh Device List,” then “Install Simulator Tools.” If needed, download an iOS runtime from the pane and select a device.

The installer uses Xcode’s Python 3 to download `idb_companion` and install `fb-idb` in a separate environment. It needs a network connection. Run your test app on the selected device, tap and swipe in the pane. Grant control to bind the device to this session, then ask the agent to repeat the gesture and show a screenshot. Check the binding when switching chats. Browser comments work separately.

<a name="folders"></a>

## Workspace

Choose **Projects** in the sidebar and create a chat folder from the project menu. To move a chat using the keyboard, open its context menu, select **Move to folder** and press the right arrow. **Project root** removes the chat from its folder. Folders belong to your Codeberth profile. Moving a chat does not move project files or change the chat’s working directory.

To compare answers, open one chat and use the other chat’s menu to open it beside the first. Review the chat list before archiving a folder. You can restore those chats from the same folder menu.

Use the folder menu to reorder folders or open folder settings. Agent and model defaults only affect new chats created here. The [subscription profile](subscriptions.en.md) is inherited unless overridden. The folder goal supplements the chat goal. Instructions add to project rules. Enabled sections, including notes and reference addresses, accompany each submission, including `/btw`. They share a budget of 512 estimated tokens per call, not a billing measurement.

Select a passage and choose folder memory. Asking for a suggested note sends the selection to the model. Edit the note and save settings or disable it. Pin a relative project path or HTTP(S) link. The folder stores no copy and does not poll the source. Ask the agent to read the file with normal permissions. A deleted file cannot be recovered from the folder.

Moving a chat affects future submissions. Earlier replies remain and queued requests keep their original context. Restore archived chats before deleting a folder. Confirming deletion moves the remaining chats to the project root without merging conversations.

<a name="btw"></a>

## Side questions and recovery

Select a passage to start a side question. Return to the quote’s source to check the context, revisit the side history or quote a reply into your main draft without sending it. Unsent drafts and attachments stay in the side chat when you create a separate session.

Type `/btw` followed by a question. Attach images, PDFs or text files to a follow-up with `+` or `⌘U` in the side editor. New attachments can total up to 20 MB. After a network failure, **Continue** requests a fresh answer without duplicating the question in history. A separate session copies sent messages and files. Later messages do not sync between the two chats.

Suppose your connection drops while testing search and there is a draft in the second chat. After the window reconnects, check the last step: the service may still be working. For a confirmed interruption, use Continue when offered instead of sending the text twice. The second draft can be sent separately. [Quota recovery](subscriptions.en.md#fallback) follows different rules.

<a name="git"></a>

## Working copies and review

Select a project in the navigation pane and describe the task. If you have a question about a specific part of a response, select it and ask a side question. To work on another task in parallel, choose “Open Side by Side” for its session. This opens a separate conversation, but both tasks can work on the same files: check the branch and directory before making edits.

When the agent finishes, open the checks summary and “View Changes.” The local diff reflects your working copy, while the PR list comes from links in the selected session. These are separate sources: seeing a PR does not mean all local changes have already been pushed to GitHub.

For independent edits, create another Git working copy (`git worktree add -b search-test ../search-test HEAD` in a repository with a commit) and open that directory for the second task. Check each path and branch. In review, choose the comparison base and open a changed line. A line comment links to the source file. Each chat collects its own PR links and can show open, closed or merged status when metadata is available. Check CI on GitHub.

![Reviewing the search file and branch next to the conversation](images/review.png)

<a name="agents"></a>

## Goals and agents

Enable the goal option before asking “Check search and prepare a report.” Ask a subagent to find tests. Inspect the child task and pending permissions in navigation. Pause, resume or clear the goal. The list button in the header shows the plan, tasks and published outputs (artifacts). Check the output of background commands. Accept or replace the suggested follow-up. For repeat checks, create an automation with a schedule and a project. A schedule does not bypass permission requests or guarantee unattended completion.

<a name="browser"></a>

## Session browser

Open a site in the side pane, enter comment mode, point to an element or the whole page and add the comment to your chat. Follow its link back to the page. Other chats have separate tabs. Click a screenshot to enlarge it and press `Esc` to return. Open a local file in the pane or reveal it in Finder. Direct GitHub Releases download links open in the system browser.

<a name="import"></a>

## Migrating data

In the first-launch wizard or via the migration command in the command palette, select a source and a destination project. You can import history from Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, Antigravity, and portable JSON. The wizard reads supported local formats. If you import again, conversations it recognizes are not added a second time.

Importing chats, memory notes, and project rules are separate operations. In the context preview, select the entries you want. You can edit a note before saving it. Importing notes does not, by itself, enable sharing them with the model.

- **Repository rules:** Settings → Projects → select the project → General. Changes are saved to the project’s rules file and can be committed to Git.
- **Personal and project memory:** If your service supports experimental memory, open Personalization in Settings. Check each note’s scope and enable memory use only for notes you want to share with the model.
- **Shared OpenCode history:** If you connect to the same local service, you don’t need to import its sessions manually. The service owns the history, while Codeberth has its own UI profile.

“Keep replies short” is a personal preference, “Use Bun for tests” a repository rule and “Only analyze today” a chat instruction. Review `AGENTS.md` or the supported `CLAUDE.md` fallback in the project editor. In Personalization, edit memory entries or turn off their use. Service memory requires the experimental `personal_memory` flag. Folder notes work independently.

## Updating the app

Codeberth checks its own GitHub Releases at startup and every 10 minutes thereafter if automatic checks are enabled. To check manually, go to **Settings → General → Updates**.

When a newer release with a compatible disk image is published, select **“Download Update.”** Once the download finishes, quit Codeberth and replace the app in Applications. Automatic installation and restart are not included in this release. Updating the original OpenCode does not update Codeberth.app either: the app requires a separate release of Codeberth.

[Back to the Codeberth overview](readme/README.en.md)
