<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

Codeberth 是 OpenCode Desktop 的獨立分支。在同一視窗與 AI 同時處理兩項工作，各自保留草稿，隨時在側邊追問，不中斷主要工作。

額度用完時，可由相容的模型繼續處理。你可以預先決定何時切換、等候多久，以及是否允許使用重設卡。

**[下載 · macOS · Apple Silicon (arm64) · DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg)** · [Codeberth 2.5.0 (21)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/SHA256SUMS) · **[安裝與首次啟動](#start)**

[Русский](../../README.md) · [English](README.en.md) · 繁體中文 · [所有語言](README.md)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/split.gif">
  <img src="../images/split.png" alt="同一個視窗中並排顯示兩個獨立的 Codeberth 工作階段，各有不同的訊息接收對象與草稿">
</picture>

[訂閱與用量限制](#limits) · [聊天資料夾](#folders) · [功能](#features) · [安裝與首次啟動](#start) · [文件](#docs)

一個工作階段在修改搜尋功能，另一個在檢查路由：把兩者並排開啟，各自保留草稿，不必離開目前的工作階段，就能查看隔壁任務的 PR。

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/side-chat.gif">
  <img src="../images/side-chat.png" alt="「阿特拉斯」專案中，針對空白搜尋查詢的側邊追問顯示在主要任務旁">
</picture>

`/btw` · `+` / `⌘U` · 20 MB — 可附加檔案、在網路錯誤後重試或轉為獨立工作階段。草稿會留在側邊聊天中。

<a name="limits"></a>

## 訂閱與用量限制

僅適用於開始回答前因額度不足而被拒絕的請求。等候時間必須已知，預設最多 15 分鐘。僅 Codex 和 GLM 支援重設卡，每個帳號 24 小時內限用一張。用卡流程僅在模擬環境中驗證。

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/subscription-strategies.gif">
  <img width="545" src="../images/subscription-strategies.png" alt="所有專案均使用平衡策略，重設已關閉。系統會略過無法使用或未授權的操作。">
</picture>

- **節省**: 免費模型 → 其他訂閱 → 等候 → 重設
- **平衡**: 其他訂閱 → 免費模型 → 重設 → 等候
- **持續**: 重設 → 其他訂閱 → 免費模型 → 等候
- **手動**: 免費模型 / 其他訂閱 / 等候 / 重設
- **自訂**: ↕ 等候 → 其他訂閱 → 免費模型 → 重設

預設採用平衡策略。每種策略預設都停用重設卡。你可以手動選擇或取消；自動模式會保留一張卡。切換時會傳送上下文，可能產生費用。依 API 費率估算的金額並非實際帳單。

可為應用程式、專案、資料夾或聊天選擇策略。資料夾策略不允許自動重設。切換後的下一次請求仍從主要模型開始。

[Quota GUI · English](../subscriptions.en.md#providers) · [Русский](../subscriptions.md#providers)

<a name="quota"></a>

### 額度與用量範例

Codex 的五小時額度剩餘 0%，每週額度剩餘 58%。

<img width="455" src="../images/quota-limits.png" alt="Codex 的五小時額度剩餘 0%，每週額度剩餘 58%。">

七天內的每日權杖用量。黃線表示快取命中率。

![七天內的每日權杖用量。黃線表示快取命中率。](../images/quota-usage.png)

<details>
<summary>OpenAI 和 Anthropic 的剩餘額度比較。</summary>

![OpenAI 和 Anthropic 的剩餘額度比較。](../images/quota-overview.png)

各服務商的用量，黃線表示依 API 費率估算的費用。

![各服務商的用量，黃線表示依 API 費率估算的費用。](../images/quota-models.png)

</details>

Atlas 有兩次重設機會。直接關閉視窗而不確認，不會消耗次數。

<img width="510" src="../images/quota-reset.png" alt="Atlas 有兩次重設機會。直接關閉視窗而不確認，不會消耗次數。">

<a name="folders"></a>

## 聊天資料夾

整理聊天不會移動檔案或合併歷史紀錄。可以選擇共用指示、目標、筆記和參考連結。模型和代理程式設定只適用於新聊天，每個聊天都能變更策略。

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/chat-folders.gif" width="760">
  <img width="295" src="../images/chat-folders.png" alt="建立文件資料夾，從介面資料夾移入搜尋指南對話，並為新資料夾選擇節省策略。">
</picture>

[English](../guide.en.md#folders) · [Русский](../guide.md#folders)

## Codeberth 2.5.0 (21)

查看服務供應商提供的訂閱額度和重設時間。每段對話都有獨立的瀏覽器，可在對話中放大螢幕截圖。介面支援 14 種語言。

`/btw` · 聊天資料夾 · 訂閱與用量限制 · Quota GUI

改善了視窗復原功能，並校訂了俄語和英語文案。 [版本紀錄](https://github.com/therealacaii/codeberth/releases)

<a name="start"></a>

## 安裝與首次啟動

未使用 Developer ID 簽署，也未經 Apple 公證。雲端服務可能需要帳號、金鑰或付費。無須 GitHub。 歷史紀錄儲存在本機。雲端服務會收到請求與上下文。權限規則可能要求確認。

開啟磁碟映像檔，將 Codeberth 拖到「應用程式」資料夾。退出磁碟映像後，從「應用程式」資料夾啟動 Codeberth。 開啟專案資料夾，選擇可用的服務供應商與模型。你可以開啟空白聊天，也可以移轉現有對話。

> 說明這個資料夾裡有什麼，建議我先讀哪個檔案。不要修改任何內容。

[安裝與首次啟動](../guide.zht.md)

## 相較於 OpenCode 有哪些變更 [v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0)

| 使用情境 | Codeberth 新增的功能 |
|---|---|
| 兩項任務同時進行 | 將完整的工作階段並排顯示。每個工作階段都有自己的編輯器、訊息接收對象和側邊分頁；面板寬度與草稿都會保留。 |
| 想追問回覆中的細節，但主要問題已經打好了 | 選取一段引文，就能開啟側邊對話。你可以只將其中一段內容帶回主要草稿，不必搬過整串對話。 |
| 隔壁任務的 pull request 已經準備好了 | PR 卡片就顯示在工作階段項目旁，不必切換目前的聊天，就能查看狀態和連結。 |
| 要從其他工具搬過來 | 移轉精靈可將多個來源中選取的聊天匯入同一個專案。規則和筆記可另外移轉，並在移轉前預覽。 |
| 多個模型都需要了解專案規則 | 提供指示檔編輯器，以及可管理的個人和專案記憶。你可以自行決定要保留哪些內容、提供哪些內容給模型。 |
| 要和代理程式一起檢查 iOS App | 實驗性的模擬器面板會在對話旁顯示即時畫面。若要讓代理程式操作，需另外交出控制權。 |

模型選擇、工具執行、權限和 MCP 都由 OpenCode 提供。這個分支仍與共用的本機歷程相容，主要變更集中在工作視窗、資料移轉和脈絡管理。

PR 狀態並不代表 GitHub 的自動檢查結果。

個人與專案記憶需要實驗性選項： `personal_memory` ([English](../guide.en.md#import) · [Русский](../guide.md#перенос-данных))

<a name="docs"></a>

## 文件

| 想做什麼 | 到哪裡看 |
|---|---|
| 開始使用、安裝或更新應用程式 | [安裝與首次啟動](../guide.zht.md) |
| 了解工作視窗中的工具 | [功能](#features) · [畫面集錦](#gallery) |
| 移轉對話、規則和筆記 | [匯入與記憶](../guide.zht.md#import) |
| 了解歷程、設定和工具存放在哪裡 | [架構、技術堆疊與專案結構](../architecture.zht.md) |

[GitHub Issues · Codeberth](https://github.com/therealacaii/codeberth/issues/new/choose) · [Build (EN)](../build.md#english) · [Сборка (RU)](../build.md)

## 程式碼審查

CLI 由同一個分支的原始碼建置，並隨應用程式一併提供。公開儲存庫沒有供 Codeberth 使用的 GitHub Actions；程式碼靜態檢查、型別檢查和選定的測試都在本機執行。測試覆蓋率未公開。

[變更一覽、比對指令與測試連結](../architecture.zht.md#compare-with-opencode)

<a name="features"></a>

## 功能

### 專案與並行任務

- 透過搜尋找出工作階段、開啟最近使用的工作階段，或釘選專案。「進行中」區塊會彙整進行中的任務和尚未查看的結果；「需要回覆」篩選器可協助找出等待你決定的請求。
- 在目前的工作階段旁開啟另一個工作階段。每個面板都有自己的聊天、輸入欄、草稿和側邊分頁。拖曳分隔線即可調整寬度。視窗較窄時，仍可在已開啟的面板間切換；拉寬視窗後，就會恢復原本的版面。
- 在編輯器旁確認訊息要送給誰。分支和工作副本資訊有助於區分同一個儲存庫中的兩項任務。單純並排開啟聊天，不會建立新的 Git 工作副本。

### 對話、目標與追問

- 在主要對話中與代理程式交談、選擇模型並附上脈絡。若要將任務設為目標，請在送出前開啟切換開關。目標可以暫停、繼續或清除。
- 選取回覆中的文字，針對引文提問，或用 `/btw` 指令開啟側邊聊天。追問有獨立的歷程和草稿。你可以將回覆中需要的片段移到主要草稿：已輸入的文字會保留，是否送出仍由你決定。
- 收到回覆後，可以採用系統建議的下一則訊息。網路中斷後，使用「繼續」即可回到原本的請求，不必重新送出相同的文字。
- 在動態訊息中查看工作進度，包括過程中的留言。計畫、任務、脈絡和產出物可在需要時開啟，不會一直占用編輯器旁的空間。

### 檔案、檢查與 GitHub

- 從結果摘要前往工作副本的變更。總覽會顯示分支、比較基準、檔案清單，以及新增和刪除的行。針對特定行留下的註解，會保留與原始檔案及 diff 的關聯。
- 回覆旁的檢查摘要會顯示指令及其執行結果，讓你分辨哪些檢查確實執行過，哪些只是代理程式建議執行。
- Pull request 連結會**依工作階段**彙整。你可以直接從導覽列查看隔壁任務的 PR。相同連結不會重複顯示；若有可用的中繼資料，就能看出 PR 是開啟、關閉，還是已合併。
- 本機檔案可直接跳到來源，也可使用 Finder 相關操作。側邊區域可開啟檔案、終端機或瀏覽器；GitHub Releases 的檔案連結支援下載。

### 指示、記憶與從其他工具移轉

- 專案編輯器可開啟現有的 `AGENTS.md`、使用支援的替代檔案 `CLAUDE.md`，或建立新規則。如果檔案在編輯器外遭到修改，編輯器會提示有衝突。
- 記憶筆記分為個人和專案兩種。你可以關閉將筆記提供給模型的功能。對話中提出的記憶建議可以修改、接受或拒絕；光是提出建議，不會寫入任何內容。
- 移轉精靈支援匯入 Claude Code、Codex、Kimi Code CLI、OpenCode、Gemini CLI、Cursor、Antigravity 的歷程，以及受支援的可攜式 JSON。記憶和指示可在預覽時分別選取。[了解移轉方式 →](../guide.zht.md#import)

**聊天移轉精靈。** 已為「阿特拉斯」專案選取兩段對話，分別來自 Claude Code 和 Codex。Cursor 的聊天不會匯入。

![聊天移轉精靈：目的地資料夾、三個來源，以及兩段已勾選的對話](../images/chat-import.png)

**專案記憶。** 「阿特拉斯」的預覽顯示一則共用筆記和兩則專案筆記。「將納入請求」標記表示哪些筆記會提供給模型。

![記憶設定畫面，已選取「阿特拉斯」專案，並顯示各則筆記的適用範圍](../images/project-memory.png)

### 開發者工具與 iOS 模擬器

- 用戶端運用 OpenCode 的功能，包括模型供應商、代理程式、工具、權限、外掛程式和 MCP 伺服器。各項整合能否使用，取決於服務設定。
- 實驗性的 iOS Simulator 面板會在聊天旁顯示裝置，可選擇裝置和 iOS 版本、查看即時畫面，並進行點按和滑動操作。需要 macOS、Xcode 和模擬器執行環境。若要讓代理程式操作，必須針對選定的裝置另外啟用控制權，並先完成整合設定。

**聊天旁的模擬器。** 左邊是「阿特拉斯」專案中關於手勢測試的討論，右邊是執行著測試 App 的 iPhone 17。裝置畫面上方可看到「將控制權交給代理程式」按鈕。

![採用「灰玫瑰」主題的 Codeberth：觸控測試聊天旁的面板顯示執行 iOS 27.2 的 iPhone 17 模擬器](../images/ios-simulator.png)

<a name="gallery"></a>

## 畫面集錦

這些截圖使用 Codeberth 的標準主題「灰玫瑰」，以虛構的「阿特拉斯」專案為例。主要工作階段在討論目錄搜尋，隔壁的工作階段則在討論路由。README 開頭的畫面可看到兩個編輯器，上方的另一張截圖則展示有獨立輸入欄的側邊追問。

**隔壁任務的 PR。** 畫面開啟了「目錄路由」工作階段的 PR 卡片，而關於搜尋的問題草稿仍留在目前的工作階段。

![從工作階段清單查看隔壁聊天的 pull request](../images/pull-requests.png)

**主要工作階段。** 畫面顯示代理程式的回覆、工作結果，以及尚在草稿中的下一個問題。

![「目錄搜尋」聊天，內有變更計畫和尚未送出的訊息](../images/session.png)

**工作副本審查。** 回覆留在左側，右側顯示分支、比較基準和變更的檔案。

![任務討論旁顯示 src/catalog/search.ts 的 Git 變更面板](../images/review.png)

## 技術

| 項目 | 實作方式 |
|---|---|
| 桌面應用程式 | Electron、electron-vite、electron-builder |
| 介面 | TypeScript、SolidJS、Vite、OpenCode 共用元件 |
| 服務與工具 | Bun、Effect、經 Codeberth 修改的 OpenCode CLI |
| 本機資料 | SQLite、Drizzle ORM；介面設定存放在應用程式的設定檔中 |
| 檢查 | Bun Test、Playwright、獨立執行的 Chromium 和 Electron 測試情境 |
| 發布 | 適用於 Apple Silicon 的 DMG 映像檔；Codeberth 透過 GitHub Releases 發布 |

[進一步了解應用程式的分層與檢查方式 →](../architecture.zht.md)

## 專案來源與授權

此分支由 [Maksim Ziryanov (ACAII)](https://github.com/therealacaii) 建立。原始基礎為 OpenCode；後續修正會另外移植。原始專案及其貢獻者：[anomalyco/opencode](https://github.com/anomalyco/opencode)。[MIT 授權條款](../../LICENSE)。
