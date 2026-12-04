// Webhook を受け取るサーバー（STEP 2・STEP 3）
//
// 起動方法
//   node --env-file=.env js/webhook/server.js            → 本番と同じ動き（LINEに返信する）
//   node --env-file=.env js/webhook/server.js --dry-run  → 返信を送らず、画面に表示するだけ
//   node --env-file=.env js/webhook/server.js --memory   → Firebase を使わず、メモリに記録する（STEP 3 と同じ）
//
// 受け取る URL：POST http://localhost:3000/webhook

const http = require("node:http");
const { verifySignature } = require("./verify-signature");
const { handleEvent } = require("./handle-event");
const { createProcessedEvents } = require("../lib/processed-events");
const { createRecords } = require("../lib/records");
const { replyMessage } = require("../lib/line-client");

const MAX_BODY_BYTES = 1024 * 1024; // 1MB を超える本文は受け付けない

function createWebhookServer({
    channelSecret,
    reply,
    processedEvents = createProcessedEvents(),
    records = createRecords(),
    findChild,  // 省略時はサンプルデータ
    listTasks,  // 省略時はサンプルデータ
    now // 省略時は現在時刻（テストでは日付を固定する）
}) {
    return http.createServer((req, res) => {
        // POST /webhook 以外は「見つからない」
        if (req.method !== "POST" || req.url !== "/webhook") {
            res.writeHead(404).end();
            return;
        }

        // 本文を受け取ったままの形（Buffer）で集める ← 署名検証に必要
        const chunks = [];
        let size = 0;
        let tooLarge = false;

        req.on("data", chunk => {
            size += chunk.length;
            if (size > MAX_BODY_BYTES) {
                tooLarge = true;
                res.writeHead(413).end();
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });

        req.on("end", async () => {
            if (tooLarge) return;
            const rawBody = Buffer.concat(chunks);

            // 署名検証：LINE 以外からのリクエストは 401 で拒否
            if (!verifySignature(rawBody, req.headers["x-line-signature"], channelSecret)) {
                console.warn("[webhook] 署名が正しくないリクエストを拒否しました");
                res.writeHead(401).end();
                return;
            }

            let body;
            try {
                body = JSON.parse(rawBody.toString("utf8"));
            } catch {
                res.writeHead(400).end();
                return;
            }

            // イベントを1件ずつ処理（1件が失敗しても他は続ける）
            // 処理が終わってから 200 を返す（Cloud Functions に移行してもそのまま使える順番）
            for (const event of body.events ?? []) {
                try {
                    await handleEvent(event, { reply, processedEvents, records, findChild, listTasks, now });
                } catch (error) {
                    console.error("[webhook] イベントの処理でエラー:", error.message);
                }
            }

            res.writeHead(200).end();
        });
    });
}

// このファイルを直接実行したときだけサーバーを起動する（テストからは起動しない）
if (require.main === module) {
    const channelSecret = process.env.LINE_CHANNEL_SECRET;
    const dryRun = process.argv.includes("--dry-run");

    if (!channelSecret) {
        console.error("LINE_CHANNEL_SECRET を .env に設定してください");
        process.exit(1);
    }
    if (!dryRun && !process.env.LINE_TOKEN) {
        console.error("LINE_TOKEN を .env に設定してください");
        process.exit(1);
    }

    const reply = dryRun
        ? async (replyToken, messages) => {
            console.log("[dry-run] 返信内容（送信はしません）:", messages.map(m => m.text).join(" / "));
        }
        : replyMessage;

    const port = Number(process.env.PORT) || 3000;

    // データの保存先：Firebase が設定されていれば Firebase、--memory を付けたらメモリ（再起動で消える）
    const useFirebase = !process.argv.includes("--memory") && Boolean(process.env.FIREBASE_DATABASE_URL);
    let stores = {};
    if (useFirebase) {
        const { getDb } = require("../firebase/admin");
        const store = require("../firebase/store");
        const db = getDb();
        const directory = store.createFirebaseDirectory(db);
        stores = {
            records: store.createFirebaseRecords(db),
            processedEvents: store.createFirebaseProcessedEvents(db),
            findChild: directory.findChild,
            listTasks: directory.listTasks
        };
    }

    // 127.0.0.1：このPCの中からだけ接続できるようにする（同じWi-Fiの他の端末からは見えない）
    createWebhookServer({ channelSecret, reply, ...stores }).listen(port, "127.0.0.1", () => {
        console.log(`Webhookサーバーを起動しました: http://localhost:${port}/webhook`);
        console.log(`データの保存先: ${useFirebase ? "Firebase" : "メモリ（再起動すると消えます）"}`);
        if (dryRun) console.log("（dry-run モード：LINEへの返信は送信しません）");
        console.log("止めるときは Ctrl + C");
    });
}

module.exports = { createWebhookServer };
