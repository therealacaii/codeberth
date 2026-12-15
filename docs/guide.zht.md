# 安裝與首次啟動

**[Codeberth 2.5.0 (22) · macOS · Apple Silicon](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.22)** · [SHA256SUMS](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.22/SHA256SUMS)

<a id="mobile"></a>

Codeberth 與 OpenCode 行動版相容。在 Mac 上開啟 Codeberth 的裝置配對設定，使用手機上的 OpenCode 掃描 QR 碼。

未使用 Developer ID 簽署，也未經 Apple 公證。雲端服務可能需要帳號、金鑰或付費。無須 GitHub。 歷史紀錄儲存在本機。雲端服務會收到請求與上下文。權限規則可能要求確認。

1. 在選定的發行版本中，下載檔名格式為 `Codeberth-2.5.0-22-arm64.dmg` 的檔案。「*原始碼*」壓縮檔並不是安裝程式。
2. 開啟磁碟映像檔，將 Codeberth 拖到「應用程式」資料夾。退出磁碟映像後，從「應用程式」資料夾啟動 Codeberth。
3. 如果 macOS 阻擋首次啟動，請先確認下載來源。若要允許執行這個特定 App，請前往「系統設定 → 隱私權與安全性」。
4. 開啟專案資料夾，選擇可用的服務供應商與模型。你可以開啟空白聊天，也可以移轉現有對話。

## 設定 iOS 模擬器

開啟聊天旁的模擬器面板。如果尚未安裝 Xcode，請按一下「從 App Store 安裝 Xcode」，接著啟動 Xcode 並完成設定。如果目前只選用了 Command Line Tools，請在「Xcode → Settings → Locations」選用完整版的 Xcode。在 Codeberth 中，先按一下「重新整理裝置清單」，再按一下「安裝模擬器工具」。如有需要，可從面板下載 iOS 執行環境並選擇裝置。

[Google AI Ultra · Quota GUI](subscriptions.en.md#providers) · [訂閱與用量限制](readme/README.zht.md#limits)

## 操作視窗

[聊天資料夾](readme/README.zht.md#folders) · `/btw` — 可附加檔案、在網路錯誤後重試或轉為獨立工作階段。草稿會留在側邊聊天中。

在導覽區選擇專案，然後描述要處理的任務。如果只想針對回覆中的某一段提問，請選取該段文字，再從側邊聊天提問。若要同時處理另一項任務，請在該任務的工作階段選擇「並排開啟」。這會開啟獨立的對話，但兩項任務可能會操作同一批檔案，因此修改前請先確認分支和目錄。

代理程式完成後，請開啟檢查摘要，並選擇「檢視變更」。本機 diff 顯示的是工作副本的變更，PR 清單則來自所選工作階段中的連結。兩者的資料來源不同：有 PR 不代表所有本機變更都已推送到 GitHub。

<a name="import"></a>

## 資料移轉

在首次啟動精靈中，或從命令選擇區執行移轉指令後，選擇來源和目標專案。對話記錄支援從 Claude Code、Codex、Kimi Code CLI、OpenCode、Gemini CLI、Cursor、Antigravity 和可攜式 JSON 匯入。精靈會讀取支援的本機格式。重複匯入時，已辨識出的對話不會再加入一次。

移轉聊天、記憶筆記和專案規則是三項不同的操作。請在上下文預覽中勾選需要的項目；筆記可在儲存前編輯。匯入筆記並不會自動將筆記傳給模型。

- **儲存庫規則：**「設定 → 專案 → 選取所需專案 → 基本設定」。變更會儲存到專案規則檔，也可能納入 Git 版本控制。
- **個人與專案記憶：**位於設定中的個人化區段。請確認每則筆記的適用範圍，只對想傳給模型的筆記啟用記憶功能。
- **OpenCode 共用記錄：**連線到同一個本機服務時，不需要手動移轉該服務的工作階段。對話記錄由服務管理，Codeberth 則有自己的介面設定檔。

## 更新應用程式

在本機版本中，如果已啟用自動檢查，Codeberth 會在啟動時檢查自己的 GitHub Releases，之後每隔 10 分鐘檢查一次。若要手動檢查，請前往 **設定 → 一般 → 更新**。

如果有較新的發行版本，且提供相容的磁碟映像檔，請選擇 **「下載更新」**。下載完成後，請關閉 Codeberth，並替換「應用程式」資料夾中的 App。第一個版本不支援自動安裝後重新啟動。更新原版 OpenCode 也不會更新 Codeberth.app：這個 App 必須透過分支專案另行發行的版本更新。

[返回 Codeberth 概覽](readme/README.zht.md)
