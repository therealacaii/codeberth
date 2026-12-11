<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/codeberth-wordmark-dark.gif">
    <img src="docs/images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

<p align="center">Codeberth 是 <a href="https://github.com/anomalyco/opencode">OpenCode Desktop</a> 的分支，方便在同一项目中并行处理多项任务。</p>

<p align="center">
  <a href="https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.19/Codeberth-2.5.0-19-arm64.dmg">Codeberth 2.5.0 (19) · DMG · Apple Silicon</a> ·
  <a href="https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.19">发行说明与 SHA-256</a>
</p>

<p align="center">
  <a href="README.md">English</a> |
  <a href="README.zh.md">简体中文</a> |
  <a href="README.zht.md">繁體中文</a> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.de.md">Deutsch</a> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.it.md">Italiano</a> |
  <a href="README.da.md">Dansk</a> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.pl.md">Polski</a> |
  <a href="README.ru.md">Русский</a> |
  <a href="README.bs.md">Bosanski</a> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.no.md">Norsk</a> |
  <a href="README.br.md">Português (Brasil)</a> |
  <a href="README.th.md">ไทย</a> |
  <a href="README.tr.md">Türkçe</a> |
  <a href="README.uk.md">Українська</a> |
  <a href="README.bn.md">বাংলা</a> |
  <a href="README.gr.md">Ελληνικά</a> |
  <a href="README.vi.md">Tiếng Việt</a>
</p>

![同一窗口中的两个独立 Codeberth 会话，各有自己的消息接收方和草稿](docs/images/split.png)

一个会话修改搜索功能，另一个会话检查路由。把它们并排打开，各自保留草稿，还能在不离开当前会话的情况下查看另一项任务的 PR。

## 相比 OpenCode v2.5.0 有哪些变化

| 使用场景 | Codeberth 新增的功能 |
|---|---|
| 两项任务并行推进 | 并排显示完整会话。每个会话都有自己的编辑器、消息接收方和侧边标签页；面板宽度和草稿都会保留。 |
| 想追问回复中的细节，但主要问题已经写好 | 选中要引用的文字，即可开启侧边对话。你可以只把其中一个片段带回主草稿，无需复制整段对话。 |
| 另一项任务的 pull request 已经准备好 | PR 卡片就显示在对应的会话条目旁，无需切换当前聊天即可查看状态和链接。 |
| 从其他工具迁移 | 迁移向导把从多个来源选中的聊天汇入同一个项目。规则和笔记单独迁移，并可提前预览。 |
| 多个模型都需要了解项目规则 | 提供指令文件编辑器，以及分个人和项目范围管理的记忆。由你决定保存哪些内容、向模型传递哪些内容。 |
| 和智能体一起测试 iOS 应用 | 实验性模拟器面板在对话旁实时显示设备画面。将控制权交给智能体需要单独操作。 |

模型选择、工具执行、权限和 MCP 均由 OpenCode 提供。这个分支仍与共用的本地历史记录兼容，主要改动集中在工作窗口、数据迁移和上下文管理。

![在“阿特拉斯”项目的主任务旁，通过侧边对话追问空搜索查询的问题](docs/images/side-chat.png)

## 文档

| 想做什么 | 去哪里看 |
|---|---|
| 上手使用、安装或更新应用 | [安装与首次启动](docs/guide.zh.md) |
| 了解工作窗口中的工具 | [功能](#features) · [截图展示](#gallery) |
| 迁移聊天记录、规则和笔记 | [导入与记忆](docs/guide.zh.md#import) |
| 了解历史记录、设置和工具分别放在哪里 | [架构、技术栈与项目结构](docs/architecture.zh.md) |

## 代码审查

此分支基于 [OpenCode v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0)。在[已核查的 `main` 快照](https://github.com/therealacaii/codeberth/tree/1d3c5c7a5883dcb66238f23be636a6bc8253f95a)中，差异涉及 **408 个文件，+15 235 / −10 693 行**。统计包含文档、测试、生成的客户端代码，以及已删除的上游工作流。

CLI 由同一分支的源代码构建，并随应用一同分发。公开仓库中没有用于 Codeberth 的 GitHub Actions；代码检查、类型检查和选定的测试均在本地运行。测试覆盖率未公布。

[变更分布、对比命令和测试链接](docs/architecture.zh.md#compare-with-opencode)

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
- 迁移向导支持导入 Claude Code、Codex、Kimi Code CLI、OpenCode、Gemini CLI、Cursor、Antigravity 的历史记录，以及受支持的可移植 JSON 格式。可在预览中分别选择要迁移的记忆和指令。[了解迁移流程 →](docs/guide.zh.md#import)

**聊天迁移向导。** 为“阿特拉斯”项目选中了两段对话，分别来自 Claude Code 和 Codex。来自 Cursor 的聊天不会导入。

![聊天迁移向导：目标文件夹、三个来源和两段已勾选的对话](docs/images/chat-import.png)

**项目记忆。** “阿特拉斯”的预览显示一条通用笔记和两条项目笔记。“将纳入请求”标记表示哪些条目会传给模型。

![记忆设置：已选中“阿特拉斯”项目，并显示笔记的适用范围](docs/images/project-memory.png)

### 开发者工具与 iOS 模拟器

- 客户端使用 OpenCode 提供的功能，包括模型提供商、智能体、工具、权限、插件和 MCP 服务器。具体集成能否使用取决于服务配置。
- 实验性的 iOS Simulator 面板在聊天旁显示设备：可以选择设备和 iOS 版本、查看实时画面，并进行点击和滑动操作。需要 macOS、Xcode 和模拟器运行时。要让智能体控制设备，需先配置相关集成，再为选定的设备单独启用控制权限。
- Codeberth 的功能提供俄语和英语界面，支持键盘操作和窄窗口布局。

**聊天旁的模拟器。** 左侧是“阿特拉斯”项目中关于手势测试的讨论，右侧是一台正在运行测试应用的 iPhone 17。设备画面上方可以看到“将控制权交给智能体”按钮。

![使用“灰粉玫瑰”主题的 Codeberth：一个面板是关于触控测试的聊天，相邻面板显示运行 iOS 27.2 的 iPhone 17 模拟器画面](docs/images/ios-simulator.png)

<a name="gallery"></a>

## 截图展示

截图使用 Codeberth 的标准主题“灰粉玫瑰”，以虚构项目“阿特拉斯”为例。主会话讨论目录搜索，相邻会话讨论路由。README 首屏可以看到两个编辑器，上文还展示了带独立输入框的侧边追问。

**相邻任务的 PR。** “目录路由”会话的 PR 卡片已打开，关于搜索的提问草稿仍保留在当前会话中。

![从会话列表查看相邻聊天的 pull request](docs/images/pull-requests.png)

**主会话。** 智能体的回复、工作结果，以及还在草稿中的下一个问题。

![“目录搜索”聊天，包含变更计划和一条未发送的消息](docs/images/session.png)

**工作副本审查。** 回复仍显示在左侧，右侧显示分支、比较基准和已修改的文件。

![任务讨论旁的 Git 变更面板，显示 src/catalog/search.ts 的变更](docs/images/review.png)

## 技术栈

| 组成部分 | 实现 |
|---|---|
| 桌面应用 | Electron、electron-vite、electron-builder |
| 界面 | TypeScript、SolidJS、Vite、OpenCode 共用组件 |
| 服务与工具 | Bun、Effect、经 Codeberth 修改的 OpenCode CLI |
| 本地数据 | SQLite、Drizzle ORM；界面设置存储在应用配置文件中 |
| 检查 | Bun Test、Playwright、在 Chromium 和 Electron 中隔离运行的测试场景 |
| 分发 | 面向 Apple Silicon 的 DMG 镜像；Codeberth 通过 GitHub Releases 发布 |

[了解应用分层和检查机制 →](docs/architecture.zh.md)

## 项目来源与许可证

此分支由 [Maksim Ziryanov (ACAII)](https://github.com/therealacaii) 创建。它基于 OpenCode `v2.5.0`；后续修复单独移植。原项目及其贡献者：[anomalyco/opencode](https://github.com/anomalyco/opencode)。[MIT 许可证](LICENSE)。
