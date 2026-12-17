# Subscriptions and limits

[Overview and strategy table](readme/README.en.md#limits) · [Русский](subscriptions.md) · [Fallback](#fallback) · [Cards](#cards) · [Providers](#providers)

## Set a policy

1. Open **Settings → Subscriptions and limits → Subscription strategies**. The service-wide default is Balanced. Picking a profile makes no model request.
2. Select a project and override the default if needed. For example, use Economy for a documentation project. In Projects, use the folder menu to refine the strategy for a folder.
3. Use the sliders in the chat header or open the session strategy from the quota indicator preview. Check the chat name and the sources of the profile and reset permission separately. Choose Manual for this chat. Changes save automatically.
4. Choose **Use inherited setting** to remove an individual override. Explicitly switching a setting off overrides an inherited permission.

Precedence, from general to specific: **service → project → folder → parent session → child session**. A profile supplied by a folder disables automatic and agent-triggered resets. Display and notification preferences apply across the app.

<a name="fallback"></a>

## How fallback works

The strategy gets one attempt on a recognized quota refusal before the response starts. For example, OpenCode Go refuses a request after tests finish. With a fresh positive allowance and a compatible Z.ai model, the service can send the history and test output to Z.ai. This is a new request to another provider. Your next message starts with the primary model again.

- Candidates must be active, support tools and text output, fit the history with room for output and handle the required input formats when media is present. Ambiguous account bindings disqualify a provider.
- Subscription candidates require fresh Google AI Ultra, Z.ai or Zhipu AI readings. Both GLM plans also require explicit zero model rates. Free fallback is restricted to explicitly free OpenCode `-free` models and excluded with Go. Missing rates do not mean free. A dashboard indicator alone does not qualify a model.
- In Custom, drag actions or use the arrows. Put waiting first, enable waiting and set five minutes. A three-minute provider delay means one retry three minutes from refusal. A ten-minute or unknown delay skips waiting. Waiting defaults to on with a 15-minute ceiling, adjustable from 1 to 10,080 whole minutes. Changing the number does not enable waiting.
- In Manual, choose an offered action or cancel. A reset in this prompt requires profile permission and eligible reserves. If no action fits, check the account and renewal time before retrying.
- Temporary throttling (such as HTTP 429 without a quota signal) uses ordinary retries. A network interruption, bad key or unavailable model does not itself trigger a reset.

New `general` and `explore` subagents can use a cheaper eligible model for search, project structure or documentation. Architecture and difficult debugging stay on the primary model. Explicit selections and existing children are preserved. Advanced settings separately control reading usage, suggesting alternatives and requesting a reset. Tool permissions still apply.

<a name="cards"></a>

## Check an allowance and use a card

Open the chat indicator or **Settings → Subscriptions and limits → Quota & analytics**. Hover or focus a ring to match its number to the active account. A five-hour window can show 0% while the week shows 58%. Unknown is not zero. Check when the data was refreshed. For stale readings or errors, refresh, check sign-in and retry, then consult the provider dashboard.

Suppose a demo account has two eligible free cards. Scheduled renewal uses neither. A card restores a supported limit early. Switching models uses a different allowance.

1. Open saved resets and check status. Review eligibility, type, expiry and count. Unknown expiry differs from no expiry. Checking spends nothing.
2. For a manual reset, select a row where offered, verify the account and effect, then confirm spending one reset within two minutes. Review again after a timeout or account change. Manual confirmation can spend the last card.
3. Enable **Allow resets** only for the chosen strategy. Automatic continuation defaults to on: the request retries after a confirmed reset and restored access. Turn it off to resume manually. Agent requests have a separate permission. Disable both reset permissions to block both paths.
4. Automatic and agent-triggered paths require two eligible free cards and reserve one. The service limits all paths to one reset per account in a rolling 24-hour period. An unavailable reset can be skipped.
5. Check recent operations. An uncertain result blocks further resets until reconciled. Check status on the original connection. Restored access alone does not prove a card was spent. Chats on the same service and account share one recovery operation; peers refresh access after the result. Not every request will necessarily resume.

<a name="providers"></a>

## Provider support

| Connection | Reported data, when available | Reset or next step |
|---|---|---|
| OpenAI / Codex | Five hours, week, month, code review | Review and apply via an installed Codex App Server signed into the right account |
| GLM: Z.ai / Zhipu AI | Five hours, week, MCP with the regional key | Select a card in the app. A weekly card also restores five hours. Paid cards excluded; unknown price is manual only. Unknown expiry is not unlimited |
| Claude / Claude Agent | Available windows, Fable and extra credits separately | Claude dashboard. Credits are not cards |
| Google AI Ultra | Monthly OAuth allowance, renewal and model usage shares | Google One, no in-app reset. Gemini API keys and CLI data do not measure this plan |
| OpenCode Go | Five hours, week and month for the selected workspace | Wait or check Console, no in-app cards |
| GitHub Copilot | AI Credits and extra budget separately | Copilot settings, no cards |
| SubQ | No built-in balance feed | Account Overview, pay per use, no cards |

Release validation read a real OpenAI Pro plan, weekly window and a Codex status indicating no reset was needed. Other connections and card operations used emulators or fixtures. No actual redemption or restoration with a real card was verified. APIs, regional availability and GLM card pricing depend on the provider.

## Analytics and alerts

Choose a period in Quota & analytics, compare projects, open a session and check its model breakdown. Tokens measure processed data, not requests. API-rate estimates are not subscription charges.

In Quota alerts, set a threshold such as 15% remaining and a repeat interval. Select low allowance, exhaustion, renewal windows and provider errors. For background alerts enable Agent and Errors under Settings → Notifications and check macOS permissions.

## FAQ

- **Can a card be spent without permission?** No. Manual confirmation, automatic resets and agent access are separate. Check inherited grants.
- **Keep the last card?** Do not confirm it manually. Both automated paths reserve one.
- **Only wait?** Choose Manual and wait if offered. Otherwise cancel and return after renewal. Putting waiting first in Custom still allows fallback.
- **Which model answered?** Check the completed step in session analytics. The composer can still show the primary model.
- **Other chats?** They share the account allowance and refresh after recovery without spending one card per chat.

## Importing Quota GUI settings

Open the usage panel settings and preview the Quota GUI import. Review the matches and skipped items before applying it. Display and notification preferences apply across the app, custom sources apply to the server, and polling and recovery apply to this directory. The original file stays in place. If settings change before you confirm, preview the import again.
