// LINE Messaging API を呼び出す共通関数

// 返信（reply）：Webhook で受け取った replyToken を使って返事をする
// ・無料メッセージ通数を消費しない
// ・replyToken は1回しか使えず、受け取ってから短時間で使えなくなる
async function replyMessage(replyToken, messages) {
    const response = await fetch("https://api.line.me/v2/bot/message/reply", {
        method: "POST",
        headers: {
            "Authorization": "Bearer " + process.env.LINE_TOKEN,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ replyToken, messages })
    });

    if (!response.ok) {
        throw new Error(`返信に失敗しました: ${response.status} ${await response.text()}`);
    }
}

// 送信（push）：こちらから好きなタイミングで送る（毎朝のタスク一覧など）
// ・無料メッセージ通数（月200通）を1通消費する
async function pushMessage(to, messages) {
    const response = await fetch("https://api.line.me/v2/bot/message/push", {
        method: "POST",
        headers: {
            "Authorization": "Bearer " + process.env.LINE_TOKEN,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ to, messages })
    });

    if (!response.ok) {
        throw new Error(`送信に失敗しました: ${response.status} ${await response.text()}`);
    }
}

module.exports = { replyMessage, pushMessage };
