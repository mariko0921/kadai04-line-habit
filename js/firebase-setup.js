// STEP 4：子どもとタスクを Firebase に登録するスクリプト
//
// 使い方
//   node --env-file=.env js/firebase-setup.js --name=はなこちゃん          → 書き込む内容を表示するだけ（書き込まない）
//   node --env-file=.env js/firebase-setup.js --name=はなこちゃん --write  → 実際に書き込む
//
// オプション
//   --name=呼び方      必須。呼び方まで含める（例：はなこちゃん）。本名は避ける
//   --child=child_01   子どものID（省略時 child_01）。きょうだいを追加するときは child_02 など
//   --write            これを付けたときだけ書き込む
//
// LINE ユーザーIDは .env の LINE_USER_ID を使います（画面には伏せて表示）。
// タスクの内容は js/data/tasks.local.js（Git 管理外）から登録します。
// そのファイルが無いときは js/data/sample-tasks.js（公開用サンプル）を使います。
// 何度実行しても、最新の内容に置き換わるだけです。完了の記録（records）は消えません。
//   - タスク：ファイルにあるものだけになる（ファイルから消したタスクはDBからも消える）
//   - LINE ユーザーID：差し替えると、前の LINE アカウントの紐づけは外れる

const fs = require("node:fs");
const path = require("node:path");

const LOCAL_TASKS = path.join(__dirname, "data", "tasks.local.js");
const useLocal = fs.existsSync(LOCAL_TASKS);
const taskList = useLocal ? require(LOCAL_TASKS).tasks : require("./data/sample-tasks").sampleTasks;
const { maskUserId } = require("./webhook/handle-event");

function option(name) {
    const arg = process.argv.find(a => a.startsWith(`--${name}=`));
    return arg ? arg.slice(name.length + 3).trim() : undefined;
}

const name = option("name");
const childId = option("child") ?? "child_01";
const lineUserId = process.env.LINE_USER_ID;
const write = process.argv.includes("--write");

if (!name) {
    console.error("--name=呼び方 を指定してください（例：--name=はなこちゃん）");
    process.exit(1);
}
if (!/^[A-Za-z0-9_-]{1,64}$/.test(childId)) {
    console.error("--child は英数字・_・- で指定してください（例：child_01）");
    process.exit(1);
}
const badTask = taskList.find(t => !/^[A-Za-z0-9_-]{1,64}$/.test(t.taskId ?? ""));
if (badTask) {
    console.error(`taskId は英数字・_・- で指定してください: ${badTask.title}`);
    process.exit(1);
}
if (new Set(taskList.map(t => t.taskId)).size !== taskList.length) {
    console.error("taskId が重複しています");
    process.exit(1);
}
if (!lineUserId) {
    console.error("LINE_USER_ID を .env に設定してください");
    process.exit(1);
}

// まとめて書き込む内容（パス → 値）。update で一度に書き込むので、途中で失敗しても中途半端にならない
const updates = {
    [`children/${childId}/name`]: name,
    [`children/${childId}/lineUserId`]: lineUserId,
    [`lineUsers/${lineUserId}`]: childId
};
// その子のタスクは丸ごと置き換える（ファイルから消したタスクは残らない）
updates[`tasks/${childId}`] = Object.fromEntries(
    taskList.map((task, index) => [
        task.taskId,
        { title: task.title, emoji: task.emoji, category: task.category ?? null, photo: task.photo === true || null, order: index + 1 }
    ])
);

console.log(`タスクの読み込み元: ${useLocal ? "js/data/tasks.local.js（非公開）" : "js/data/sample-tasks.js（サンプル）"}`);
console.log(write ? "次の内容を書き込みます:" : "（確認のみ・まだ書き込みません）書き込む予定の内容:");
for (const [path, value] of Object.entries(updates)) {
    if (path.startsWith("tasks/")) {
        console.log(`  ${path} = （丸ごと置き換え）`);
        for (const [taskId, task] of Object.entries(value)) console.log(`    ${task.order}. [${task.category ?? "-"}] ${task.emoji} ${task.title}${task.photo ? " 📷" : ""}`);
        continue;
    }
    const shownPath = path.replace(lineUserId, maskUserId(lineUserId));
    const shownValue = value === lineUserId ? maskUserId(lineUserId) : JSON.stringify(value);
    console.log(`  ${shownPath} = ${shownValue}`);
}

const { getDb } = require("./firebase/admin");
const db = getDb();

async function main() {
    // 前に紐づけていた LINE アカウントがあれば、その紐づけを外す
    const previousUserId = (await db.ref(`children/${childId}/lineUserId`).once("value")).val();
    if (previousUserId && previousUserId !== lineUserId) {
        updates[`lineUsers/${previousUserId}`] = null; // null を書き込む = 削除
        console.log(`  lineUsers/${maskUserId(previousUserId)} = （削除：前の LINE アカウントの紐づけを外す）`);
    }

    if (!write) {
        console.log("\n問題なければ、最後に --write を付けて実行すると書き込みます。");
        return;
    }
    await db.ref().update(updates);
    console.log("\n✅ 登録しました");
}

main()
    .catch(error => {
        console.error("\n❌ 登録できませんでした:", error.message);
        process.exitCode = 1;
    })
    .finally(() => process.exit());
