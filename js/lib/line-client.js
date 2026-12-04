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

module.exports = { replyMessage };
