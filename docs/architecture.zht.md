# Codeberth 的架構

應用程式視窗與任務執行各自獨立。介面負責顯示工作階段和傳送指令；本機服務則儲存對話記錄，並呼叫模型和工具。因此，兩個已開啟的面板可以各自保留草稿，同時使用同一個服務。

| 層級 | 職責 | 在工作樹中的位置 |
|---|---|---|
| 桌面殼層 | Electron 視窗、與 macOS 及 Finder 的整合、啟動並連線至服務，以及應用程式封裝 | `packages/desktop` |
| 介面 | 專案、導覽、訊息編輯器、多工作階段版面配置、設定與在地化 | `packages/app` |
| 對話串與元件 | 訊息、工具執行結果、控制項與佈景主題 | `packages/session-ui`, `packages/ui` |
| 視窗工具 | 側邊聊天、瀏覽器、檔案、終端機、Git 審查、上下文、目標、模擬器與更新 | `packages/gui-plugins` |
| 用戶端與 API | 結構描述、通訊協定、HTTP API、用戶端請求，以及用來更新介面的事件 | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| 執行層 | 工作階段、模型、權限、MCP、工具、訊息佇列與 SQLite 遷移 | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | 隨應用程式提供、可用來啟動服務的執行檔 | `packages/cli` |

## 從訊息到結果

1. 使用者選擇模型，並從特定面板送出訊息。其他面板的草稿會保留原狀。
2. 用戶端將請求連同工作階段識別碼傳給服務。服務將請求加入佇列並儲存狀態。
3. 核心會選用模型、指示和該任務獲准使用的工具。手動新增的記憶會依設定納入考量。
4. 服務發出的事件會更新對話串。你可以從結果直接前往檔案、檢查結果或工作副本概覽，也可以透過側邊聊天，另外針對引用的內容提問。

## 資料存放位置

工作階段與受管理的記憶由服務管理。附件與資料庫中的記錄及檔案儲存空間相連。專案規則儲存在儲存庫內。Codeberth 殼層有自己的介面設定檔；連線到相容的共用 OpenCode 服務時，使用者可以看到該服務的對話記錄。將對話記錄儲存在本機，不代表能離線生成回覆：請求如何處理，取決於所選的模型供應商。

## 建置與檢查

工作樹是一個採用 Bun 工作區的 TypeScript 單一儲存庫。Bun 的基準版本為 1.4.4。Vite 負責建置 SolidJS 介面，electron-vite 負責建置桌面應用程式的各個部分，electron-builder 則負責產生 macOS 套件與 DMG 磁碟映像檔。桌面版隨附 CLI，使用者不需要另外建置。

<a name="compare-with-opencode"></a>

## 如何檢查與 OpenCode 的差異

基準是 OpenCode `v2.5.0`（`e6b216fd824d02493c7696e0dd012ddead3e6135`），分支專案的快照是 `1d3c5c7a5883dcb66238f23be636a6bc8253f95a`。Codeberth 的公開歷史從自己的提交開始，因此比較時會比對兩棵樹：

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=1d3c5c7a5883dcb66238f23be636a6bc8253f95a # или HEAD для текущего среза
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

| 範圍 | 檔案數 | 審查切入點 |
|---|---:|---|
| `packages/app` | 149 | 導覽、工作階段版面配置、編輯器與設定 |
| `packages/gui-plugins` | 60 | 側邊聊天、Git 審查、模擬器與通知 |
| `packages/desktop` | 44 | 匯入、應用程式設定檔、服務啟動與封裝 |
| `packages/core` | 23 | 記憶、指示、工作階段與服務供應商 |
| `packages/client`, `packages/protocol`, `packages/schema`, `packages/server` | 22 | HTTP 契約、處理常式、錯誤結構描述與產生的用戶端 |
| `packages/session-ui`, `packages/ui` | 20 | 對話串、元件與佈景主題 |
| `packages/cli`, `packages/plugin`, `packages/util` | 3 | 模擬器輔助工具、外掛程式契約與版本格式 |
| `packages/` 以外 | 87 | 文件、圖片、建置設定與已移除的上游工作流程 |

**CLI。** Codeberth 是從 OpenCode 的單一儲存庫分支而來的專案。它的 [CLI 建置指令碼](../packages/cli/script/build.ts)從與應用程式相同的來源樹建置二進位檔。Electron 會將 `opencode-cli` 和 `opencode-cli.version` 納入[應用程式資源](../packages/desktop/electron-builder.config.ts)。在這個快照中，`packages/cli/src` 與上游完全相同。`packages/cli` 唯一的差異是[模擬器輔助外掛程式](../packages/cli/script/preview-simulator-agent/index.ts)。建置完成的服務已包含核心和伺服器的變更；發行時不需要對現成的二進位檔套用修補，也不需要為已安裝的 OpenCode 加上包裝層。

**測試。** 比對結果顯示，`*.test.*` / `*.spec.*` 檔案新增 10 個、修改 42 個、刪除 1 個。這些數字只統計檔案數量；測試覆蓋率並未公布。範例：[並排聊天與草稿還原](../packages/app/e2e/regression/new-navigation.spec.ts)、[隔離側邊提問](../packages/app/e2e/regression/btw-sidebar.spec.ts)、[供應商發生錯誤後繼續執行](../packages/app/e2e/regression/timeline-stream.spec.ts)、[分隔把手的元件測試](../packages/app/component-tests/resize-handle.spec.ts)、[專案記憶](../packages/core/test/personal-memory.test.ts)、[匯入聊天](../packages/desktop/src/main/files/chat-import.test.ts)與[檢查更新](../packages/gui-plugins/src/updater/codeberth.test.ts)。

**Linter、型別檢查與 CI。** 請從根目錄執行 `bun install --frozen-lockfile`，接著執行 `bun run check`（包含 Oxlint、ast-grep，以及透過 Turbo 執行的套件型別檢查），並對有變更的 GUI TypeScript 檔案執行 `bun run lint:changed "$base"`。單元測試要從各套件的目錄執行，例如 `cd packages/core && bun test test/personal-memory.test.ts`。公開儲存庫未設定 GitHub Actions。安裝 Husky 後，[pre-push 掛鉤](../.husky/pre-push)會對有變更的檔案執行 lint，並執行整體檢查。發行版本的建置，以及在獨立設定檔中確認 DMG 版應用程式能否啟動，都是在本機進行。完整執行所有上游測試的結果並未公布。

[返回 Codeberth 概覽](readme/README.zht.md)
