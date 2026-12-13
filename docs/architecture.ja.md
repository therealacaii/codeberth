# Codeberth の仕組み

アプリのウインドウとタスクの実行処理は分離されています。インターフェースはセッションを表示してコマンドを送信し、ローカルサービスは履歴を保存してモデルやツールを呼び出します。そのため、2 つのパネルを開いても、それぞれの下書きを保持しながら同じサービスを利用できます。

| レイヤー | 担当範囲 | 作業ツリー内の場所 |
|---|---|---|
| デスクトップシェル | Electron のウインドウ、macOS や Finder との連携、サービスの起動と接続、アプリのパッケージ化 | `packages/desktop` |
| インターフェース | プロジェクト、ナビゲーション、メッセージエディタ、複数セッションのレイアウト、設定、ローカライズ | `packages/app` |
| タイムラインとコンポーネント | メッセージ、ツールの実行結果、操作コントロール、テーマ | `packages/session-ui`, `packages/ui` |
| ウインドウ内のツール | サイドチャット、ブラウザ、ファイル、ターミナル、Git のレビュー、コンテキスト、目標、シミュレータ、アップデート | `packages/gui-plugins` |
| クライアントと API | スキーマ、プロトコル、HTTP API、クライアントリクエスト、インターフェース更新用のイベント | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| 実行基盤 | セッション、モデル、権限、MCP、ツール、メッセージキュー、SQLite のマイグレーション | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | アプリに同梱され、サービスを起動できる実行ファイル | `packages/cli` |

## メッセージ送信から結果表示まで

1. ユーザーはモデルを選び、特定のパネルからメッセージを送信します。他のパネルの下書きはそのまま残ります。
2. クライアントはセッション ID を添えてリクエストをサービスに渡します。サービスはリクエストをキューに入れ、状態を保存します。
3. コアはモデル、指示、タスクで使用を許可されたツールを選びます。手動で登録したメモリは、設定に従って参照されます。
4. サービスからのイベントに応じてタイムラインが更新されます。結果からファイル、チェック結果、作業コピーの概要に移動できます。引用箇所については、サイドチャットで別途質問できます。

## データの保存先

セッションと管理対象のメモリはサービスが管理します。添付ファイルはデータベースのレコードとファイルストレージに紐づいています。プロジェクトルールはリポジトリ自体に保存されます。Codeberth のシェルは独自のインターフェースプロファイルを持ち、互換性のある共有 OpenCode サービスに接続すると、そのサービスの履歴を参照できます。履歴がローカルに保存されるからといって、生成もローカルだけで完結するわけではありません。リクエストの処理は、選択したモデルのプロバイダーに依存します。

## ビルドとチェック

作業ツリーは、Bun のワークスペースを使う TypeScript のモノレポです。Bun の基準バージョンは 1.4.4 です。Vite は SolidJS のインターフェースを、electron-vite はデスクトップアプリの各部をビルドし、electron-builder は macOS 用パッケージと DMG イメージを作成します。デスクトップ版には CLI が同梱されるため、ユーザーが別途ビルドする必要はありません。

<a name="compare-with-opencode"></a>

## OpenCode との差分を確認する方法

ベースは OpenCode `v2.5.0`（`e6b216fd824d02493c7696e0dd012ddead3e6135`）、フォーク側のスナップショットは `1d3c5c7a5883dcb66238f23be636a6bc8253f95a` です。Codeberth の公開履歴は独自のコミットから始まるため、2 つのツリーを比較します。

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=1d3c5c7a5883dcb66238f23be636a6bc8253f95a # или HEAD для текущего среза
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

| 範囲 | ファイル数 | レビューの着手点 |
|---|---:|---|
| `packages/app` | 149 | ナビゲーション、セッションのレイアウト、エディタ、設定 |
| `packages/gui-plugins` | 60 | サイドチャット、Git のレビュー、シミュレータ、通知 |
| `packages/desktop` | 44 | インポート、アプリのプロファイル、サービスの起動、パッケージ化 |
| `packages/core` | 23 | メモリ、指示、セッション、プロバイダー |
| `packages/client`, `packages/protocol`, `packages/schema`, `packages/server` | 22 | HTTP コントラクト、ハンドラ、エラースキーマ、自動生成されたクライアント |
| `packages/session-ui`, `packages/ui` | 20 | タイムライン、コンポーネント、テーマ |
| `packages/cli`, `packages/plugin`, `packages/util` | 3 | シミュレータのヘルパー、プラグインのコントラクト、バージョン形式 |
| `packages/` の外 | 87 | ドキュメント、画像、ビルド設定、削除されたアップストリームのワークフロー |

**CLI。** Codeberth は OpenCode のモノレポをフォークしたものです。[CLI ビルドスクリプト](../packages/cli/script/build.ts)は、アプリと同じツリーからバイナリをビルドします。Electron は `opencode-cli` と `opencode-cli.version` を[アプリのリソース](../packages/desktop/electron-builder.config.ts)に含めます。このスナップショットでは `packages/cli/src` はアップストリームと同一です。`packages/cli` の唯一の差分は[シミュレータ用の補助プラグイン](../packages/cli/script/preview-simulator-agent/index.ts)です。ビルドしたサービスにはコアとサーバーの変更が含まれているため、配布にあたって、ビルド済みバイナリへのパッチやインストール済みの OpenCode を包むラッパーは不要です。

**テスト。** 比較対象の差分では、`*.test.*` / `*.spec.*` ファイルが 10 件追加、42 件変更、1 件削除されています。これはファイル数の集計で、カバレッジの割合は公開されていません。例：[チャットの並列表示と下書きの復元](../packages/app/e2e/regression/new-navigation.spec.ts)、[サイドチャットでの質問の分離](../packages/app/e2e/regression/btw-sidebar.spec.ts)、[プロバイダーエラー後の処理続行](../packages/app/e2e/regression/timeline-stream.spec.ts)、[区切りハンドルのコンポーネントテスト](../packages/app/component-tests/resize-handle.spec.ts)、[プロジェクトメモリ](../packages/core/test/personal-memory.test.ts)、[チャットのインポート](../packages/desktop/src/main/files/chat-import.test.ts)、[アップデートの確認](../packages/gui-plugins/src/updater/codeberth.test.ts)。

**リンター、型チェック、CI。** リポジトリのルートで `bun install --frozen-lockfile` を実行し、続いて `bun run check`（Oxlint、ast-grep、および Turbo 経由のパッケージの型チェックを含む）と、変更された GUI の TypeScript ファイルを対象とする `bun run lint:changed "$base"` を実行します。ユニットテストは各パッケージのディレクトリから実行します。例：`cd packages/core && bun test test/personal-memory.test.ts`。公開リポジトリには GitHub Actions の設定はありません。Husky がインストールされている場合、[pre-push フック](../.husky/pre-push)が変更ファイルに対するリンターと全体チェックを実行します。リリースのビルドと、DMG からインストールしたアプリが別プロファイルで起動することの確認は、ローカルで行います。アップストリームの全テストを実行した結果は公開されていません。

[Codeberth の概要へ](readme/README.ja.md)
