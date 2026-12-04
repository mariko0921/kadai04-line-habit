# kadai04-line-habit

やると決めたら「やる！」Everyday

LINE Messaging API を使って、習慣化のためのメッセージを LINE に送る Node.js の課題です。

## ファイル構成

| ファイル | 役割 |
| --- | --- |
| `js/script.js` | GET通信で LINE のプロフィール情報を取得する |
| `js/send.js` | POST通信で LINE にメッセージを送信する |
| `js/send-flex.js` | 「今日のタスク」Flex Message を表示・検証・送信する（STEP 1） |
| `js/lib/flex-message.js` | Flex Message のJSONを組み立てる |
| `js/config/theme.js` | 色・文言・声かけの設定（デザインを変えるときはここ） |
| `js/lib/progress.js` | 達成率を計算する |
| `js/lib/date.js` | 日本時間（Asia/Tokyo）の日付を扱う |
| `js/data/sample-tasks.js` | 表示確認用のサンプルタスク（タスクを変えるときはここ） |
| `js/webhook/server.js` | Webhook を受け取るサーバー（STEP 2） |
| `js/webhook/verify-signature.js` | Webhook の署名検証 |
| `js/webhook/handle-event.js` | 「できた！」ボタンのイベント処理 |
| `js/lib/line-client.js` | LINE への返信（reply） |
| `js/lib/processed-events.js` | 同じイベントの重複処理を防ぐ |
| `js/test/webhook.test.js` | Webhook の自動テスト |
| `index.html` | 画面用（現時点では未使用） |
| `.env.example` | 環境変数のサンプル（実際の値は入っていません） |

## 必要なもの

- Node.js 20.6 以上（`fetch` と `--env-file` オプションを使用）
- LINE Developers の Messaging API チャネル

## 環境変数の設定

トークンやユーザーIDはコードに直接書かず、環境変数から読み込みます。

| 変数名 | 内容 |
| --- | --- |
| `LINE_TOKEN` | チャネルアクセストークン |
| `LINE_USER_ID` | 送信先のユーザーID |
| `LINE_CHANNEL_SECRET` | チャネルシークレット（Webhook の署名検証に使用） |
| `PORT` | Webhook サーバーのポート番号（省略時 3000） |

1. サンプルをコピーして `.env` を作成します。

   ```bash
   cp .env.example .env
   ```

2. `.env` を開き、実際の値に書き換えます。

> ⚠️ `.env` は `.gitignore` で除外しているため GitHub には公開されません。絶対にコミットしないでください。

## 実行方法

```bash
# プロフィール情報を取得（GET）
node --env-file=.env js/script.js

# メッセージを送信（POST）※実際に LINE にメッセージが届きます
node --env-file=.env js/send.js
```

## STEP 1：今日のタスク（Flex Message）

```bash
# JSONを表示するだけ（通信しない）
node js/send-flex.js

# LINEに形式チェックだけしてもらう（送信されない・通数も消費しない）
node --env-file=.env js/send-flex.js --validate

# 実際に送信する（無料メッセージ通数を1通使う）
node --env-file=.env js/send-flex.js --send
```

表示されたJSONの `contents` 部分を [Flex Message Simulator](https://developers.line.biz/flex-simulator/) に貼ると、見た目をブラウザで確認できます。

## STEP 2：Webhook（「できた！」ボタンを受け取る）

```bash
# 自動テスト（LINEとは通信しない）
node --test js/test/

# サーバー起動（返信は送らず画面に表示するだけ）
node --env-file=.env js/webhook/server.js --dry-run

# サーバー起動（LINEに返信する。返信は無料通数を消費しない）
node --env-file=.env js/webhook/server.js
```

止めるときは `Ctrl + C`。受け取るURLは `http://localhost:3000/webhook` です。
