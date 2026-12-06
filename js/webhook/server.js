// Webhook を受け取るサーバー（STEP 2・STEP 3）
//
// 起動方法
//   node --env-file=.env js/webhook/server.js            → 本番と同じ動き（LINEに返信する）
//   node --env-file=.env js/webhook/server.js --dry-run  → 返信を送らず、画面に表示するだけ
//   node --env-file=.env js/webhook/server.js --memory   → Firebase を使わず、メモリに記録する（STEP 3 と同じ）
//
// 受け取る URL：POST http://localhost:3000/webhook

const http = require("node:http");
const { processWebhook, readRawBody } = require("./process-webhook");
const { createProcessedEvents } = require("../lib/processed-events");
const { createRecords } = require("../lib/records");
const { createPhotos } = require("../lib/photos");
const { replyMessage } = require("../lib/line-client");

function createWebhookServer({
    channelSecret,
    reply,
    processedEvents = createProcessedEvents(),
    records = createRecords(),
    photos = createPhotos(),
    findChild,  // 省略時はサンプルデータ
    listTasks,  // 省略時はサンプルデータ
    listChildren, // 保護者の「ようす」で使う（Firebase のときだけ）
    links,        // 合言葉での登録（Firebase のときだけ）
    now // 省略時は現在時刻（テストでは日付を固定する）
}) {
    const deps = { reply, processedEvents, records, photos, findChild, listTasks, listChildren, links, now };

    return http.createServer(async (req, res) => {
        // POST /webhook 以外は「見つからない」
        if (req.method !== "POST" || req.url !== "/webhook") {
            res.writeHead(404).end();
            return;
        }

        let rawBody;
        try {
            rawBody = await readRawBody(req);
        } catch (error) {
            res.writeHead(error.statusCode ?? 400).end();
            return;
        }

        const status = await processWebhook({
            rawBody,
            signature: req.headers["x-line-signature"],
            channelSecret,
            deps
        });
        res.writeHead(status).end();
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
        const { createFirebaseStores } = require("../firebase/store");
        const { notifications, ...webhookStores } = createFirebaseStores(getDb());
        stores = webhookStores;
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
