// Vercel の受け口：毎朝の「今日のタスク」送信（Vercel の Cron が1日1回呼ぶ）
//
// 時刻は vercel.json の crons で指定（UTC。"0 21 * * *" = 日本時間 6時台）。
// Vercel の Cron は環境変数 CRON_SECRET を「Authorization: Bearer <CRON_SECRET>」として付けて呼ぶので、
// それが一致しないリクエストは拒否する（他人が URL を叩いて push 通数を消費させるのを防ぐ）。
//
// Vercel の環境変数：上記 + CRON_SECRET（長いランダムな文字列）

const crypto = require("node:crypto");
const { sendMorningMessages } = require("../js/lib/morning");
const { pushMessage } = require("../js/lib/line-client");
const { getDb } = require("../js/firebase/admin");
const { createFirebaseStores } = require("../js/firebase/store");

// 文字列を、比較にかかる時間から中身を推測されない方法で比べる
function safeEqual(a, b) {
    const x = Buffer.from(a ?? "");
    const y = Buffer.from(b ?? "");
    return x.length === y.length && crypto.timingSafeEqual(x, y);
}

module.exports = async (req, res) => {
    const secret = process.env.CRON_SECRET;
    if (!secret || !safeEqual(req.headers.authorization, `Bearer ${secret}`)) {
        res.statusCode = 401;
        res.end();
        return;
    }

    try {
        const stores = createFirebaseStores(getDb());
        const results = await sendMorningMessages({ ...stores, push: pushMessage });
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ results }));
    } catch (error) {
        console.error("[morning] エラー:", error.message);
        res.statusCode = 500;
        res.end();
    }
};
