# kadai04-line-habit

やると決めたら「やる！」Everyday

LINE Messaging API を使って、習慣化のためのメッセージを LINE に送る Node.js の課題です。

## ファイル構成

| ファイル | 役割 |
| --- | --- |
| `js/script.js` | GET通信で LINE のプロフィール情報を取得する |
| `js/send.js` | POST通信で LINE にメッセージを送信する |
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
