<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

Codeberth 是 OpenCode Desktop 的独立分支。在同一窗口与 AI 并行处理两项任务，分别保留草稿，随时在侧边追问，不打断主任务。

额度用完时，可由兼容模型继续处理。你可以预先决定何时切换、等待多久，以及是否允许使用重置卡。

**[下载 · macOS · Apple Silicon (arm64) · DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg)** · [Codeberth 2.5.0 (21)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/SHA256SUMS) · **[安装与首次启动](#start)**

[Русский](../../README.md) · [English](README.en.md) · 简体中文 · [所有语言](README.md)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/split.gif">
  <img src="../images/split.png" alt="同一窗口中的两个独立 Codeberth 会话，各有自己的消息接收方和草稿">
</picture>

[订阅与限额](#limits) · [聊天文件夹](#folders) · [功能](#features) · [安装与首次启动](#start) · [文档](#docs)

一个会话修改搜索功能，另一个会话检查路由。把它们并排打开，各自保留草稿，还能在不离开当前会话的情况下查看另一项任务的 PR。

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/side-chat.gif">
  <img src="../images/side-chat.png" alt="在“阿特拉斯”项目的主任务旁，通过侧边对话追问空搜索查询的问题">
</picture>

`/btw` · `+` / `⌘U` · 20 MB — 可添加附件、在网络出错后重试或转为独立会话。草稿保留在侧边聊天中。

<a name="limits"></a>

## 订阅与限额

仅适用于开始回答前因额度不足而被拒绝的请求。等待时长须已知，默认最多 15 分钟。仅 Codex 和 GLM 支持重置卡，每个账号 24 小时内限用一张。用卡流程仅在模拟环境中验证。

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/subscription-strategies.gif">
  <img width="545" src="../images/subscription-strategies.png" alt="所有项目均使用均衡策略，重置已关闭。不可用或未经允许的操作会被跳过。">
</picture>

- **节约**: 免费模型 → 其他订阅 → 等待 → 重置
- **均衡**: 其他订阅 → 免费模型 → 重置 → 等待
- **连续**: 重置 → 其他订阅 → 免费模型 → 等待
- **手动**: 免费模型 / 其他订阅 / 等待 / 重置
- **自定义**: ↕ 等待 → 其他订阅 → 免费模型 → 重置

默认采用均衡策略。每种策略默认都禁用重置卡。你可以手动选择或取消；自动模式会保留一张卡。切换时会发送上下文，可能产生费用。按 API 价格估算的金额不是实际账单。

可为应用、项目、文件夹或聊天选择策略。文件夹策略不允许自动重置。切换后的下一次请求仍从主模型开始。

[Quota GUI · English](../subscriptions.en.md#providers) · [Русский](../subscriptions.md#providers)

<a name="quota"></a>

### 额度与用量示例

Codex 的五小时额度剩余 0%，每周额度剩余 58%。

<img width="455" src="../images/quota-limits.png" alt="Codex 的五小时额度剩余 0%，每周额度剩余 58%。">

七天内的每日令牌用量。黄线表示缓存命中率。

![七天内的每日令牌用量。黄线表示缓存命中率。](../images/quota-usage.png)

<details>
<summary>OpenAI 和 Anthropic 的剩余额度对比。</summary>

![OpenAI 和 Anthropic 的剩余额度对比。](../images/quota-overview.png)

各服务商的用量，黄线表示按 API 费率估算的费用。

![各服务商的用量，黄线表示按 API 费率估算的费用。](../images/quota-models.png)

</details>

Atlas 有两次重置机会。直接关闭窗口而不确认，不会消耗次数。

<img width="510" src="../images/quota-reset.png" alt="Atlas 有两次重置机会。直接关闭窗口而不确认，不会消耗次数。">

<a name="folders"></a>

## 聊天文件夹

整理聊天不会移动文件或合并历史。可以选择共享指令、目标、笔记和参考链接。模型和智能体设置仅适用于新聊天，策略可在单个聊天中更改。

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/chat-folders.gif" width="760">
  <img width="295" src="../images/chat-folders.png" alt="创建文档文件夹，从界面文件夹移入搜索指南聊天，并为新文件夹选择节省策略。">
</picture>

[English](../guide.en.md#folders) · [Русский](../guide.md#folders)

## Codeberth 2.5.0 (21)

查看服务商提供的订阅额度和重置时间。每个对话都有独立的浏览器，可在对话中放大截图。界面支持 14 种语言。

`/btw` · 聊天文件夹 · 订阅与限额 · Quota GUI

改善了窗口恢复功能，并校订了俄语和英语文案。 [版本记录](https://github.com/therealacaii/codeberth/releases)

<a name="start"></a>

## 安装与首次启动

未使用 Developer ID 签名，也未经 Apple 公证。云服务可能需要账号、密钥或付费。无需 GitHub。 历史保存在本机。云服务会收到请求和上下文。权限规则可能要求确认。

打开磁盘映像，将 Codeberth 拖到“应用程序”文件夹。推出磁盘映像，然后从“应用程序”中启动 Codeberth。 打开项目文件夹，选择可用的服务提供商和模型。你可以新建空白聊天，也可以迁移已有对话。

> 解释这个文件夹里有什么，建议我先读哪个文件。不要修改任何内容。

[安装与首次启动](../guide.zh.md)

## 相比 OpenCode 有哪些变化 [v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0)

| 使用场景 | Codeberth 新增的功能 |
|---|---|
| 两项任务并行推进 | 并排显示完整会话。每个会话都有自己的编辑器、消息接收方和侧边标签页；面板宽度和草稿都会保留。 |
| 想追问回复中的细节，但主要问题已经写好 | 选中要引用的文字，即可开启侧边对话。你可以只把其中一个片段带回主草稿，无需复制整段对话。 |
| 另一项任务的 pull request 已经准备好 | PR 卡片就显示在对应的会话条目旁，无需切换当前聊天即可查看状态和链接。 |
| 从其他工具迁移 | 迁移向导把从多个来源选中的聊天汇入同一个项目。规则和笔记单独迁移，并可提前预览。 |
| 多个模型都需要了解项目规则 | 提供指令文件编辑器，以及分个人和项目范围管理的记忆。由你决定保存哪些内容、向模型传递哪些内容。 |
| 和智能体一起测试 iOS 应用 | 实验性模拟器面板在对话旁实时显示设备画面。将控制权交给智能体需要单独操作。 |

模型选择、工具执行、权限和 MCP 均由 OpenCode 提供。这个分支仍与共用的本地历史记录兼容，主要改动集中在工作窗口、数据迁移和上下文管理。

PR 状态并不代表 GitHub 的自动检查结果。

个人和项目记忆需要实验性选项： `personal_memory` ([English](../guide.en.md#import) · [Русский](../guide.md#перенос-данных))

<a name="docs"></a>

## 文档

| 想做什么 | 去哪里看 |
|---|---|
| 上手使用、安装或更新应用 | [安装与首次启动](../guide.zh.md) |
| 了解工作窗口中的工具 | [功能](#features) · [截图展示](#gallery) |
| 迁移聊天记录、规则和笔记 | [导入与记忆](../guide.zh.md#import) |
| 了解历史记录、设置和工具分别放在哪里 | [架构、技术栈与项目结构](../architecture.zh.md) |

[GitHub Issues · Codeberth](https://github.com/therealacaii/codeberth/issues/new/choose) · [Build (EN)](../build.md#english) · [Сборка (RU)](../build.md)

## 代码审查

CLI 由同一分支的源代码构建，并随应用一同分发。公开仓库中没有用于 Codeberth 的 GitHub Actions；代码检查、类型检查和选定的测试均在本地运行。测试覆盖率未公布。

[变更分布、对比命令和测试链接](../architecture.zh.md#compare-with-opencode)

<a name="features"></a>

## 功能

### 项目与并行任务

- 通过搜索查找会话、打开最近的会话，或置顶项目。“进行中”区域汇集正在处理的任务和尚未查看的结果；“需要回复”筛选项便于找到等待你作出决定的请求。
- 在当前会话旁打开另一个会话。每个面板都有独立的聊天、输入框、草稿和侧边标签页。拖动分隔线即可调整宽度。窗口较窄时，仍可在已打开的面板之间切换；窗口加宽后会恢复原布局。
- 在编辑器旁确认消息发给谁。分支和工作副本信息有助于区分同一仓库中的两项任务。并排打开聊天本身不会创建新的 Git 工作副本。

### 对话、目标与追问

- 在主会话中与智能体交流、选择模型、附加上下文。要将任务设为目标，请在发送前打开开关。目标可以暂停、继续或清除。
- 选中回复中的文字，引用这段内容提问，也可以用 `/btw` 命令打开侧边聊天。追问有独立的历史记录和草稿。你可以把回复中需要的片段移入主草稿：已输入的文字会保留，是否发送仍由你决定。
- 收到回复后，可以采用系统建议的下一条消息。遇到网络故障后，点击“继续”即可回到原请求，无需重新发送相同的文字。
- 在消息流中查看工作进度，包括过程中的评论。计划、任务、上下文和产出物都可以按需打开，不会一直占用编辑器旁的空间。

### 文件、检查与 GitHub

- 从结果摘要跳转到工作副本的变更。概览会显示分支、比较基准、文件列表，以及新增和删除的行。针对某一行添加的评论会保留与源文件和 diff 的关联。
- 回复旁的检查摘要会显示命令及其结果，便于区分哪些检查确实执行过，哪些只是智能体建议运行。
- pull request 链接**按会话**归集。直接从导航区就能查看另一项任务的 PR。重复的链接不会重复显示；如果能获取元数据，还会显示 PR 是打开、关闭还是已合并。
- 对于本地文件，可以跳转到源文件并使用 Finder 操作。侧边区域可以打开文件、终端或浏览器；GitHub Releases 中的文件链接支持下载。

### 指令、记忆与从其他工具迁移

- 在项目编辑器中，可以打开现有的 `AGENTS.md`，使用受支持的替代文件 `CLAUDE.md`，或者新建规则。如果文件被外部修改，编辑器会提示冲突。
- 记忆笔记分为个人笔记和项目笔记。可以关闭向模型传递记忆条目的功能。对话中提出的记忆建议可以修改、接受或拒绝；仅提出建议不会写入任何内容。
- 迁移向导支持导入 Claude Code、Codex、Kimi Code CLI、OpenCode、Gemini CLI、Cursor、Antigravity 的历史记录，以及受支持的可移植 JSON 格式。可在预览中分别选择要迁移的记忆和指令。[了解迁移流程 →](../guide.zh.md#import)

**聊天迁移向导。** 为“阿特拉斯”项目选中了两段对话，分别来自 Claude Code 和 Codex。来自 Cursor 的聊天不会导入。

![聊天迁移向导：目标文件夹、三个来源和两段已勾选的对话](../images/chat-import.png)

**项目记忆。** “阿特拉斯”的预览显示一条通用笔记和两条项目笔记。“将纳入请求”标记表示哪些条目会传给模型。

![记忆设置：已选中“阿特拉斯”项目，并显示笔记的适用范围](../images/project-memory.png)

### 开发者工具与 iOS 模拟器

- 客户端使用 OpenCode 提供的功能，包括模型提供商、智能体、工具、权限、插件和 MCP 服务器。具体集成能否使用取决于服务配置。
- 实验性的 iOS Simulator 面板在聊天旁显示设备：可以选择设备和 iOS 版本、查看实时画面，并进行点击和滑动操作。需要 macOS、Xcode 和模拟器运行时。要让智能体控制设备，需先配置相关集成，再为选定的设备单独启用控制权限。

**聊天旁的模拟器。** 左侧是“阿特拉斯”项目中关于手势测试的讨论，右侧是一台正在运行测试应用的 iPhone 17。设备画面上方可以看到“将控制权交给智能体”按钮。

![使用“灰粉玫瑰”主题的 Codeberth：一个面板是关于触控测试的聊天，相邻面板显示运行 iOS 27.2 的 iPhone 17 模拟器画面](../images/ios-simulator.png)

<a name="gallery"></a>

## 截图展示

截图使用 Codeberth 的标准主题“灰粉玫瑰”，以虚构项目“阿特拉斯”为例。主会话讨论目录搜索，相邻会话讨论路由。README 首屏可以看到两个编辑器，上文还展示了带独立输入框的侧边追问。

**相邻任务的 PR。** “目录路由”会话的 PR 卡片已打开，关于搜索的提问草稿仍保留在当前会话中。

![从会话列表查看相邻聊天的 pull request](../images/pull-requests.png)

**主会话。** 智能体的回复、工作结果，以及还在草稿中的下一个问题。

![“目录搜索”聊天，包含变更计划和一条未发送的消息](../images/session.png)

**工作副本审查。** 回复仍显示在左侧，右侧显示分支、比较基准和已修改的文件。

![任务讨论旁的 Git 变更面板，显示 src/catalog/search.ts 的变更](../images/review.png)

## 技术栈

| 组成部分 | 实现 |
|---|---|
| 桌面应用 | Electron、electron-vite、electron-builder |
| 界面 | TypeScript、SolidJS、Vite、OpenCode 共用组件 |
| 服务与工具 | Bun、Effect、经 Codeberth 修改的 OpenCode CLI |
| 本地数据 | SQLite、Drizzle ORM；界面设置存储在应用配置文件中 |
| 检查 | Bun Test、Playwright、在 Chromium 和 Electron 中隔离运行的测试场景 |
| 分发 | 面向 Apple Silicon 的 DMG 镜像；Codeberth 通过 GitHub Releases 发布 |

[了解应用分层和检查机制 →](../architecture.zh.md)

## 项目来源与许可证

此分支由 [Maksim Ziryanov (ACAII)](https://github.com/therealacaii) 创建。它基于 OpenCode；后续修复单独移植。原项目及其贡献者：[anomalyco/opencode](https://github.com/anomalyco/opencode)。[MIT 许可证](../../LICENSE)。
