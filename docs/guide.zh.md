# 安装与首次启动

**[Codeberth 2.5.0 (23) · macOS · Apple Silicon](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.23)** · [SHA256SUMS](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.23/SHA256SUMS)

<a id="mobile"></a>

Codeberth 兼容 OpenCode 移动应用。在 Mac 上打开 Codeberth 的设备配对设置，用手机上的 OpenCode 扫描二维码。

未使用 Developer ID 签名，也未经 Apple 公证。云服务可能需要账号、密钥或付费。无需 GitHub。 历史保存在本机。云服务会收到请求和上下文。权限规则可能要求确认。

1. 在选定的发行版本中，下载形如 `Codeberth-2.5.0-23-arm64.dmg` 的文件。*源代码*压缩包不是安装程序。
2. 打开磁盘映像，将 Codeberth 拖到“应用程序”文件夹。推出磁盘映像，然后从“应用程序”中启动 Codeberth。
3. 如果 macOS 阻止首次启动，请核实下载来源。允许特定应用运行的选项位于“系统设置 → 隐私与安全性”。
4. 打开项目文件夹，选择可用的服务提供商和模型。你可以新建空白聊天，也可以迁移已有对话。

## 配置 iOS 模拟器

打开聊天旁的模拟器面板。如果尚未安装 Xcode，请点击“从 App Store 安装 Xcode”，然后启动 Xcode 并完成设置。如果当前仅选用了 Command Line Tools，请在 Xcode → 设置 → 位置中选择完整的 Xcode。在 Codeberth 中点击“刷新设备列表”，再点击“安装模拟器工具”。如有需要，可在面板中下载 iOS 运行时并选择设备。

[Google AI Ultra · Usage](subscriptions.en.md#providers) · [订阅与限额](readme/README.en.md#limits)

## 工作窗口

[聊天文件夹](readme/README.en.md#folders) · `/btw` — 可添加附件、在网络出错后重试或转为独立会话。草稿保留在侧边聊天中。

在导航栏中选择项目，然后描述任务。如果你只想针对回复中的某一段提问，请选中该片段并发起侧边提问。要并行处理另一项任务，请在对应会话中选择“并排打开”。这会打开一个独立的对话，但两个任务可能会操作同一批文件：修改前请确认分支和目录。

智能体完成任务后，打开检查摘要并选择“查看变更”。本地 diff 反映的是工作副本中的变更，而 PR 列表来自所选会话中的链接。两者的数据来源不同：有 PR 不代表所有本地变更都已推送到 GitHub。

<a name="import"></a>

## 数据迁移

在首次启动向导中，或通过命令面板中的迁移命令，选择来源和目标项目。历史记录迁移支持 Claude Code、Codex、Kimi Code CLI、OpenCode、Gemini CLI、Cursor、Antigravity 和可移植 JSON 格式。向导会读取受支持的本地格式。重复导入时，已识别的对话不会被再次添加。

迁移聊天、记忆笔记和项目规则是三项不同的操作。请在上下文预览中勾选所需条目；保存前可以编辑笔记。导入笔记本身不会启用向模型发送这些笔记的功能。

- **仓库规则：**“设置 → 项目 → 所需项目 → 基本设置”。变更会保存到项目规则文件中，并可能被提交到 Git。
- **个人记忆和项目记忆：**位于设置中的个性化部分。请核对条目的作用范围，仅为你希望发送给模型的笔记启用记忆功能。
- **OpenCode 共享历史记录：**连接到同一个本地服务时，无需手动迁移该服务的会话。历史记录归该服务所有，而 Codeberth 使用自己的界面配置文件。

## 更新应用

在 Codeberth 的本地实现中，若已启用自动检查，应用会在启动时检查自己的 GitHub Releases，之后每 10 分钟检查一次。手动检查路径：**设置 → 通用 → 更新**。

如果有提供适用磁盘映像的新版本发布，请选择**“下载更新”**。下载完成后，退出 Codeberth，并替换“应用程序”文件夹中的旧版应用。首个版本不支持自动安装并重启。更新原版 OpenCode 也不会更新 Codeberth.app：此应用需要使用 Codeberth 单独发布的版本。

[返回 Codeberth 概览](readme/README.en.md)
