// Webhook の署名検証
//
// LINE は Webhook を送るとき、本文（rawBody）をチャネルシークレットで計算した
// 「署名」を x-line-signature ヘッダーに付けてきます。
// チャネルシークレットは LINE とこのサーバーしか知らないので、
// 同じ計算をして結果が一致すれば「本物のLINEから、改ざんされずに届いた」と判断できます。

const crypto = require("node:crypto");

// 署名を計算する（HMAC-SHA256 → Base64）
function createSignature(rawBody, channelSecret) {
    return crypto.createHmac("sha256", channelSecret).update(rawBody).digest("base64");
}

// 署名が正しければ true
// rawBody は JSON.parse する「前」の受け取ったままのデータを渡すこと（1文字でも違うと一致しない）
function verifySignature(rawBody, signature, channelSecret) {
    if (typeof signature !== "string" || !channelSecret) return false;

    const expected = Buffer.from(createSignature(rawBody, channelSecret));
    const actual = Buffer.from(signature);

    // timingSafeEqual：比較にかかる時間から署名を推測されないようにする比較方法
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

module.exports = { createSignature, verifySignature };
