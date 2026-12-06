// Vercel の受け口：LINE の Webhook（POST https://<Vercel のドメイン>/api/webhook）
//
// 中身の処理はローカルのサーバーと同じ（js/webhook/process-webhook.js）。
// 記録は Firebase に保存し、返信は reply（無料）で行う。
//
// Vercel の環境変数：LINE_TOKEN・LINE_CHANNEL_SECRET・FIREBASE_DATABASE_URL・FIREBASE_SERVICE_ACCOUNT_BASE64

const { processWebhook, readRawBody } = require("../js/webhook/process-webhook");
const { replyMessage } = require("../js/lib/line-client");
const { getDb } = require("../js/firebase/admin");
const { createFirebaseStores } = require("../js/firebase/store");

module.exports = async (req, res) => {
    if (req.method !== "POST") {
        res.statusCode = 405;
        res.end();
        return;
    }

    const channelSecret = process.env.LINE_CHANNEL_SECRET;
    if (!channelSecret || !process.env.LINE_TOKEN) {
        console.error("[webhook] LINE_CHANNEL_SECRET・LINE_TOKEN が設定されていません");
        res.statusCode = 500;
        res.end();
        return;
    }

    try {
        const rawBody = await readRawBody(req);
        const { records, processedEvents, photos, findChild, listTasks } = createFirebaseStores(getDb());
        res.statusCode = await processWebhook({
            rawBody,
            signature: req.headers["x-line-signature"],
            channelSecret,
            deps: { reply: replyMessage, records, processedEvents, photos, findChild, listTasks }
        });
    } catch (error) {
        console.error("[webhook] エラー:", error.message);
        res.statusCode = error.statusCode ?? 500;
    }
    res.end();
};
