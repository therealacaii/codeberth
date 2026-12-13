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

[Build, test and contribute (EN)](build.md#english) · [Русский](build.md)

作業ツリーは、Bun のワークスペースを使う TypeScript のモノレポです。Bun の基準バージョンは 1.4.4 です。Vite は SolidJS のインターフェースを、electron-vite はデスクトップアプリの各部をビルドし、electron-builder は macOS 用パッケージと DMG イメージを作成します。デスクトップ版には CLI が同梱されるため、ユーザーが別途ビルドする必要はありません。

<a name="compare-with-opencode"></a>

## OpenCode との差分を確認する方法

ベースは OpenCode `v2.5.0`（`e6b216fd824d02493c7696e0dd012ddead3e6135`）、フォーク側のスナップショットは `3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e` です。Codeberth の公開履歴は独自のコミットから始まるため、2 つのツリーを比較します。

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

[CLI](../packages/cli/script/build.ts) · [Desktop](../packages/desktop/electron-builder.config.ts) · [Quota GUI](../script/quota-gui-staging/README.md) · [Tests](build.md#tests)

[Codeberth の概要へ](readme/README.ja.md)
