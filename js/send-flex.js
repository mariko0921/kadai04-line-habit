// STEP 1：「今日のタスク」Flex Message を確認・送信するスクリプト
//
// 使い方（3つのモード）
//   node js/send-flex.js                          → JSONを画面に表示するだけ（通信しない）
//   node --env-file=.env js/send-flex.js --validate → LINEに「形式が正しいか」だけ確認してもらう（送信しない）
//   node --env-file=.env js/send-flex.js --send     → 実際にLINEへ送信する（無料メッセージ通数を1通使う）

const { buildTodayTasksMessage } = require("./lib/flex-message");
const { todayKey, todayLabel } = require("./lib/date");
const { sampleChild, sampleTasks } = require("./data/sample-tasks");

const mode = process.argv.includes("--send")
    ? "send"
    : process.argv.includes("--validate")
        ? "validate"
        : "preview";

const message = buildTodayTasksMessage({
    child: sampleChild,
    tasks: sampleTasks,
    dateKey: todayKey(),
    dateLabel: todayLabel()
});

if (mode === "preview") {
    console.log(JSON.stringify(message, null, 2));
    console.log("\n↑ このJSONを Flex Message Simulator に貼ると見た目を確認できます。");
} else {
    const token = process.env.LINE_TOKEN;
    const userId = process.env.LINE_USER_ID;

    if (!token || !userId) {
        console.error("LINE_TOKEN と LINE_USER_ID を設定してください（--env-file=.env を付けて実行）");
        process.exit(1);
    }

    // validate はLINEのチェック専用URL。メッセージは届かず、通数も消費しません。
    const url = mode === "send"
        ? "https://api.line.me/v2/bot/message/push"
        : "https://api.line.me/v2/bot/message/validate/push";

    fetch(url, {
        method: "POST",
        headers: {
            "Authorization": "Bearer " + token,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ to: userId, messages: [message] })
    })
    .then(async response => {
        const text = await response.text();
        console.log(response.status, response.status === 200 ? "OK" : text);
    });
}
