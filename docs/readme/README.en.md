<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

**Keep two tasks open, each with its own chat and draft.** Codeberth is an independent fork of [OpenCode](https://github.com/anomalyco/opencode) for developers working on several tasks in one project.

**[Download for macOS · Apple Silicon (DMG)](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg)** · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/SHA256SUMS)

[Русский](../../README.md) · English · [All languages](README.md)

![Two chats in Atlas, each with a separate draft for search and routing](../images/split.png)

While the agent checks routing, draft a question about search. Select a line in the reply and ask a follow-up with `/btw`. Bring just the useful excerpt back to your draft. When the routing change is ready, check its pull request from the chat list.

## What’s new in Codeberth 2.5.0 (21)

- **Chat folders.** In Projects, open a project menu and choose New chat folder. Drag a chat into it or choose Move to folder. Review the list before archiving and restore chats from the folder menu.
- **Folder settings.** Folders simply group chats by default. You can add instructions, a goal, notes and references without merging chat histories. Model and agent defaults apply to new chats. Sessions can override the folder’s subscription strategy. Choosing a strategy does not call a model.
- **Side chats (`/btw`).** Attach files with `+` or `⌘U`. Retry a question with the same files after a network error. Continue as a separate session copies the conversation to a new tab and keeps your draft in the side chat.

- Check remaining quota and reset times where your provider reports them.
- Choose what happens when you reach a limit. Projects and agents can inherit or override model selection rules.
- Each chat keeps its own browser tabs even with a shared side panel. Enlarge screenshots in the conversation and press Escape to return.
- The interface, built-in panels and quota reports support 14 languages.

## What Codeberth adds to OpenCode

- Open two chats side by side with independent recipients, drafts and panel widths.
- Keep follow-ups about a quote outside the main conversation.
- Find pending questions and unread results in the work list.
- Review a diff against a chosen base and run local checks. A conversation’s PR card shows PR status, not GitHub CI results.
- Set project and agent rules for using subscriptions. Your provider determines access and pricing.

![A follow-up about a selected quote beside the original reply](../images/side-chat.png)

## Get started

1. On an Apple Silicon Mac, download the `arm64` DMG from the [latest release](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21) and drag Codeberth into Applications. The CLI is bundled.
2. The app has no Developer ID signature or Apple notarization. If macOS blocks it, verify the SHA-256 against `SHA256SUMS`, then allow Codeberth in System Settings → Privacy & Security.
3. Import your history or skip import. Open a project folder, connect a provider and choose a model. Cloud models typically require an account or API key.
4. Ask “Where does this project handle search requests? Don’t change anything yet.” Select part of the answer and ask a side question.

<details>
<summary>Browser, iOS Simulator and extensions</summary>

Comment on a web page or a specific element. iOS Simulator requires Xcode and an iOS runtime. Grant the agent control separately. Providers, tools, permissions and MCP come from OpenCode. The quota panel uses the Quota GUI plugin.

![An iPhone simulator beside a chat about testing gestures](../images/ios-simulator.png)

</details>

[Guide](../guide.en.md) · [Architecture and build](../architecture.en.md) · [Report a bug or suggest a change](https://github.com/therealacaii/codeberth/issues/new/choose) · [Releases](https://github.com/therealacaii/codeberth/releases)

Fork by [Maksim Ziryanov (ACAII)](https://github.com/therealacaii), based on [OpenCode](https://github.com/anomalyco/opencode/tree/v2.5.0). [MIT license](../../LICENSE).
