// Webhook 1回分の処理（署名検証 → イベント処理）
//
// ローカルのサーバー（server.js）と Vercel の受け口（api/webhook.js）の両方から使います。
// 受け取ったままの本文（rawBody）と署名を渡すと、LINE に返すステータスコードを返します。
// イベントの処理が終わってから 200 を返す順番にしている（サーバーレスでは返した後の処理が止まることがあるため）。

const { verifySignature } = require("./verify-signature");
const { handleEvent } = require("./handle-event");

// deps：handleEvent に渡すもの（reply・processedEvents・records・photos・findChild・listTasks・listChildren・links・now）
async function processWebhook({ rawBody, signature, channelSecret, deps }) {
    // 署名検証：LINE 以外からのリクエストは 401 で拒否
    if (!verifySignature(rawBody, signature, channelSecret)) {
        console.warn("[webhook] 署名が正しくないリクエストを拒否しました");
        return 401;
    }

    let body;
    try {
        body = JSON.parse(rawBody.toString("utf8"));
    } catch {
        return 400;
    }

    // イベントを1件ずつ処理（1件が失敗しても他は続ける）
    for (const event of body.events ?? []) {
        try {
            await handleEvent(event, deps);
        } catch (error) {
            console.error("[webhook] イベントの処理でエラー:", error.message);
        }
    }
    return 200;
}

// リクエストの本文を、受け取ったままの形（Buffer）で集める ← 署名検証に必要
const MAX_BODY_BYTES = 1024 * 1024; // 1MB を超える本文は受け付けない

function readRawBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on("data", chunk => {
            size += chunk.length;
            if (size <= MAX_BODY_BYTES) chunks.push(chunk); // 上限を超えた分はためない
        });
        req.on("end", () => {
            if (size > MAX_BODY_BYTES) {
                reject(Object.assign(new Error("本文が大きすぎます"), { statusCode: 413 }));
            } else {
                resolve(Buffer.concat(chunks));
            }
        });
        req.on("error", reject);
    });
}

module.exports = { processWebhook, readRawBody };
