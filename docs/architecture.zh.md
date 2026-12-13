# Codeberth 的架构

应用窗口与任务执行相互分离。界面负责显示会话并发送命令；本地服务负责保存历史记录，并调用模型和工具。因此，两个打开的面板可以各自保留独立的草稿，同时连接到同一个服务。

| 层 | 职责 | 在工作树中的位置 |
|---|---|---|
| 桌面外壳 | Electron 窗口、与 macOS 和 Finder 的集成、启动并连接服务、应用打包 | `packages/desktop` |
| 界面 | 项目、导航、消息编辑器、多会话布局、设置和本地化 | `packages/app` |
| 消息流与组件 | 消息、工具运行结果、控件和主题 | `packages/session-ui`, `packages/ui` |
| 窗口工具 | 侧边聊天、浏览器、文件、终端、Git 审查、上下文、目标、模拟器和更新 | `packages/gui-plugins` |
| 客户端与 API | 数据模式、协议、HTTP API、客户端请求，以及用于更新界面的事件 | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| 执行层 | 会话、模型、权限、MCP、工具、消息队列和 SQLite 迁移 | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | 随应用分发、可用于启动服务的可执行文件 | `packages/cli` |

## 从消息到结果

1. 用户选择模型，并从指定面板发送消息。其他面板的草稿保持不变。
2. 客户端将请求连同会话 ID 一起发送给服务。服务将请求加入队列并保存状态。
3. 核心层选择模型、指令以及该任务获准使用的工具。手动添加的记忆会按设置纳入考虑。
4. 服务发出的事件会更新消息流。你可以从结果跳转到相应文件、检查结果或工作副本概览，也可以在侧边聊天中针对引用内容单独提问。

## 数据存储位置

会话和受管理的记忆归服务所有。附件与数据库记录和文件存储相关联。项目规则保存在仓库本身。Codeberth 外壳使用自己的界面配置文件；连接到兼容的共享 OpenCode 服务后，用户可以看到该服务的历史记录。历史记录保存在本地，并不意味着可以离线生成内容：请求如何处理取决于所选的模型服务提供商。

## 构建与检查

工作树是一个使用 Bun 工作区的 TypeScript 单体仓库。Bun 的基准版本为 1.4.4。Vite 构建 SolidJS 界面，electron-vite 构建桌面应用的各个部分，electron-builder 生成 macOS 软件包和 DMG 映像。CLI 随桌面应用一同分发，用户无需单独构建。

<a name="compare-with-opencode"></a>

## 如何核对与 OpenCode 的差异

基准为 OpenCode `v2.5.0`（`e6b216fd824d02493c7696e0dd012ddead3e6135`），分支快照为 `1d3c5c7a5883dcb66238f23be636a6bc8253f95a`。Codeberth 的公开历史始于自己的提交，因此这里比较的是两棵树：

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=1d3c5c7a5883dcb66238f23be636a6bc8253f95a # или HEAD для текущего среза
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

| 范围 | 文件数 | 审查切入点 |
|---|---:|---|
| `packages/app` | 149 | 导航、会话布局、编辑器和设置 |
| `packages/gui-plugins` | 60 | 侧边聊天、Git 审查、模拟器和通知 |
| `packages/desktop` | 44 | 导入、应用配置文件、服务启动和打包 |
| `packages/core` | 23 | 记忆、指令、会话和服务提供商 |
| `packages/client`, `packages/protocol`, `packages/schema`, `packages/server` | 22 | HTTP 契约、处理程序、错误模式和生成的客户端 |
| `packages/session-ui`, `packages/ui` | 20 | 消息流、组件和主题 |
| `packages/cli`, `packages/plugin`, `packages/util` | 3 | 模拟器辅助工具、插件契约和版本格式 |
| `packages/` 之外 | 87 | 文档、图片、构建配置和已移除的上游工作流 |

**CLI。** Codeberth 是 OpenCode 单体仓库的分支项目。其 [CLI 构建脚本](../packages/cli/script/build.ts)从与应用相同的源码树构建二进制文件。Electron 将 `opencode-cli` 和 `opencode-cli.version` 纳入[应用资源](../packages/desktop/electron-builder.config.ts)。在此快照中，`packages/cli/src` 与上游一致。`packages/cli` 中唯一的差异是[模拟器辅助插件](../packages/cli/script/preview-simulator-agent/index.ts)。构建出的服务包含核心层和服务器的变更；分发时无需给现成的二进制文件打补丁，也无需对已安装的 OpenCode 再做一层封装。

**测试。** 与基准相比，`*.test.*` / `*.spec.*` 文件新增 10 个、修改 42 个、删除 1 个。这些是文件数量统计；测试覆盖率未公布。示例：[并排聊天与草稿恢复](../packages/app/e2e/regression/new-navigation.spec.ts)、[侧边提问隔离](../packages/app/e2e/regression/btw-sidebar.spec.ts)、[服务提供商出错后继续运行](../packages/app/e2e/regression/timeline-stream.spec.ts)、[分隔条组件测试](../packages/app/component-tests/resize-handle.spec.ts)、[项目记忆](../packages/core/test/personal-memory.test.ts)、[导入聊天](../packages/desktop/src/main/files/chat-import.test.ts)和[检查更新](../packages/gui-plugins/src/updater/codeberth.test.ts)。

**代码检查、类型检查与 CI。** 在仓库根目录运行 `bun install --frozen-lockfile`，然后运行 `bun run check`（包含 Oxlint、ast-grep 和通过 Turbo 执行的包类型检查），并用 `bun run lint:changed "$base"` 检查有改动的 GUI TypeScript 文件。单元测试在各包的目录下运行，例如 `cd packages/core && bun test test/personal-memory.test.ts`。公开仓库未配置 GitHub Actions。安装 Husky 后，[pre-push 钩子](../.husky/pre-push)会对有改动的文件运行代码检查，并执行整体检查。发布构建以及在独立配置文件下验证 DMG 中的应用能否启动，均在本地进行。未公布完整运行所有上游测试的结果。

[返回 Codeberth 概览](readme/README.zh.md)
