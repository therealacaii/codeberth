<p align="center">
  <img src="docs/images/codeberth-wordmark.svg" width="254" alt="Codeberth">
</p>

<p align="center">Codeberth 是 <a href="https://github.com/anomalyco/opencode">OpenCode Desktop</a> 的分支，方便在同一项目中并行处理多项任务。</p>

<p align="center">
  <a href="https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.19/Codeberth-2.5.0-19-arm64.dmg">Codeberth 2.5.0 (19) · DMG · Apple Silicon</a> ·
  <a href="https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.19">发行说明与 SHA-256</a>
</p>

<p align="center">
  <a href="README.en.md">English</a> |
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
  <a href="README.md">Русский</a> |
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

![Codeberth](docs/images/split.png)

Codeberth 是 [OpenCode Desktop](https://github.com/anomalyco/opencode) 的分支，方便在同一项目中并行处理多项任务。可以并排打开会话、分别保存草稿，并在不离开当前聊天的情况下查看各会话的拉取请求。

使用 `/btw` 在独立聊天中追问，导入聊天记录和项目指令，并选择向模型提供哪些记忆笔记。实验性的 iOS 模拟器面板需要 Xcode。

## 首次启动

打开 DMG，将 Codeberth 拖到「应用程序」，然后从那里启动。如果 macOS 阻止首次启动，请前往「系统设置 → 隐私与安全性 → 仍要打开」。

[安装与导入指南（俄语）](docs/guide.md)

## 代码审查

分支基于 OpenCode v2.5.0。随应用分发的 CLI 由同一份源码构建。仓库未配置 GitHub Actions，也没有公开的覆盖率报告。

[改动、对比命令和测试（俄语）](docs/architecture.md#как-проверить-отличия-от-opencode) · [MIT](LICENSE)
