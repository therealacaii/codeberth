# Installation and first launch

The first release of Codeberth is designed for **Macs with Apple silicon**. The installer and checksum are available under [Releases](https://github.com/therealacaii/codeberth/releases). You won’t need to install Git, Bun, or a separate OpenCode CLI.

1. From the release you choose, download the file named `Codeberth-<версия>-arm64.dmg`. The *Source code* archives are not installers.
2. Open the disk image and drag Codeberth into Applications. Eject the disk image and launch the app from Applications.
3. Apple notarization is not planned for the first release. If macOS blocks the app on first launch, verify where you downloaded it from. You can allow the specific app in System Settings → Privacy & Security.
4. Open a project folder and select an available provider and model. You can start with an empty chat or import existing conversations.

## Setting up the iOS simulator

Open the simulator pane next to the chat. If Xcode isn’t installed yet, click “Install Xcode from the App Store,” then launch Xcode and finish setup. If only Command Line Tools are selected, select the full Xcode installation in Xcode → Settings → Locations. In Codeberth, click “Refresh Device List,” then “Install Simulator Tools.” If needed, download an iOS runtime from the pane and select a device.

For Gemini, use an API key: signing in with a Google AI Plan is not supported in this release.

## Workspace

Choose **Projects** in the sidebar and create a chat folder from the project menu. To move a chat using the keyboard, open its context menu, select **Move to folder** and press the right arrow. **Project root** removes the chat from its folder. Folders belong to your Codeberth profile. Moving a chat does not move project files or change the chat’s working directory.

To compare answers, open one chat and use the other chat’s menu to open it beside the first. Review the chat list before archiving a folder. You can restore those chats from the same folder menu.

Type `/btw` followed by a question. Attach images, PDFs or text files to a follow-up with `+` or `⌘U` in the side editor. New attachments can total up to 20 MB. After a network failure, **Continue** requests a fresh answer without duplicating the question in history. A separate session copies sent messages and files. Later messages do not sync between the two chats.

Select a project in the navigation pane and describe the task. If you have a question about a specific part of a response, select it and ask a side question. To work on another task in parallel, choose “Open Side by Side” for its session. This opens a separate conversation, but both tasks can work on the same files: check the branch and directory before making edits.

When the agent finishes, open the checks summary and “View Changes.” The local diff reflects your working copy, while the PR list comes from links in the selected session. These are separate sources: seeing a PR does not mean all local changes have already been pushed to GitHub.

<a name="import"></a>

## Migrating data

In the first-launch wizard or via the migration command in the command palette, select a source and a destination project. You can import history from Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, Antigravity, and portable JSON. The wizard reads supported local formats. If you import again, conversations it recognizes are not added a second time.

Importing chats, memory notes, and project rules are separate operations. In the context preview, select the entries you want. You can edit a note before saving it. Importing notes does not, by itself, enable sharing them with the model.

- **Repository rules:** Settings → Projects → select the project → General. Changes are saved to the project’s rules file and can be committed to Git.
- **Personal and project memory:** If your service supports experimental memory, open Personalization in Settings. Check each note’s scope and enable memory use only for notes you want to share with the model.
- **Shared OpenCode history:** If you connect to the same local service, you don’t need to import its sessions manually. The service owns the history, while Codeberth has its own UI profile.

## Updating the app

In the local implementation, Codeberth checks its own GitHub Releases at startup and every 10 minutes thereafter if automatic checks are enabled. To check manually, go to **Settings → General → Updates**.

When a newer release with a compatible disk image is published, select **“Download Update.”** Once the download finishes, quit Codeberth and replace the app in Applications. Automatic installation and restart are not included in the first release. Updating the original OpenCode does not update Codeberth.app either: the app requires a separate release of the fork.

[Back to the Codeberth overview](readme/README.en.md)
