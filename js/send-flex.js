// 「今日のタスク」Flex Message を確認・送信するスクリプト（STEP 1・STEP 4）
//
// 使い方（3つのモード）
//   node js/send-flex.js                          → JSONを画面に表示するだけ（LINE には送らない）
//   node --env-file=.env js/send-flex.js --validate → LINEに「形式が正しいか」だけ確認してもらう（送信しない）
//   node --env-file=.env js/send-flex.js --send     → 実際にLINEへ送信する（無料メッセージ通数を1通使う）
//
// タスクの読み込み元（STEP 4）
//   .env に FIREBASE_DATABASE_URL があれば Firebase の子ども・タスク・今日の記録から作る（--child=child_01 で子どもを指定）
//   --sample を付けたとき、または Firebase 未設定のときは js/data/sample-tasks.js のサンプルを使う

const { buildTodayTasksMessage } = require("./lib/flex-message");
const { todayKey, todayLabel } = require("./lib/date");
const { sampleChild, sampleTasks } = require("./data/sample-tasks");

// Firebase から「子ども・タスク・今日の完了状況」を読み込む
async function loadFromFirebase(childId, dateKey) {
    const { getDb } = require("./firebase/admin");
    const store = require("./firebase/store");
    const db = getDb();
    const child = (await db.ref(`children/${childId}`).once("value")).val();
    if (!child) throw new Error(`${childId} が登録されていません（js/firebase-setup.js で登録してください）`);
    const tasks = await store.createFirebaseDirectory(db).listTasks(childId);
    const doneIds = await store.createFirebaseRecords(db).getDoneTaskIds({ childId, date: dateKey });
    return {
        child: { childId, name: child.name, lineUserId: child.lineUserId },
        tasks: tasks.map(task => ({ ...task, done: doneIds.has(task.taskId) }))
    };
}

const childArg = process.argv.find(a => a.startsWith("--child="));
const childId = childArg ? childArg.slice("--child=".length) : "child_01";
const useFirebase = !process.argv.includes("--sample") && Boolean(process.env.FIREBASE_DATABASE_URL);

const mode = process.argv.includes("--send")
    ? "send"
    : process.argv.includes("--validate")
        ? "validate"
        : "preview";

async function main() {
    const dateKey = todayKey();
    const { child, tasks } = useFirebase
        ? await loadFromFirebase(childId, dateKey)
        : { child: sampleChild, tasks: sampleTasks };

    const message = buildTodayTasksMessage({ child, tasks, dateKey, dateLabel: todayLabel() });

    if (mode === "preview") {
        console.log(JSON.stringify(message, null, 2));
        console.log("\n↑ このJSONを Flex Message Simulator に貼ると見た目を確認できます。");
        console.log(`（タスクの読み込み元: ${useFirebase ? `Firebase の ${childId}` : "サンプル"}）`);
    } else {
        const token = process.env.LINE_TOKEN;
        // Firebase の子どもに紐づいた LINE アカウントに送る（サンプルのときは .env の LINE_USER_ID）
        const userId = child.lineUserId ?? process.env.LINE_USER_ID;

        if (!token || !userId) {
            console.error("LINE_TOKEN と LINE_USER_ID を設定してください（--env-file=.env を付けて実行）");
            process.exit(1);
        }

        // validate はLINEのチェック専用URL。メッセージは届かず、通数も消費しません。
        const url = mode === "send"
            ? "https://api.line.me/v2/bot/message/push"
            : "https://api.line.me/v2/bot/message/validate/push";

        await fetch(url, {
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
}

main().catch(error => {
    console.error("❌", error.message);
    process.exitCode = 1;
}).finally(() => {
    if (useFirebase) process.exit(); // Firebase の接続を閉じて終了する
});
