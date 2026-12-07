// STEP 4：子どもとタスクを Firebase に登録するスクリプト
//
// 使い方
//   node --env-file=.env js/firebase-setup.js --name=はなこちゃん          → 書き込む内容を表示するだけ（書き込まない）
//   node --env-file=.env js/firebase-setup.js --name=はなこちゃん --write  → 実際に書き込む
//
// オプション
//   --name=呼び方      必須。呼び方まで含める（例：はなこちゃん）。本名は避ける
//   --child=child_01   子どものID（省略時 child_01）。きょうだいを追加するときは child_02 など
//   --exam-date=2027-03-01  受験日（タスク一覧の一番下にカウントダウンを出す）。none で消す。省略時は今のまま
//   --write            これを付けたときだけ書き込む
//
// LINE の紐づけはこのスクリプトでは行いません（js/link-code.js の合言葉で登録します）。
// タスクの内容は js/data/tasks.local.js（Git 管理外）から登録します。
// そのファイルが無いときは js/data/sample-tasks.js（公開用サンプル）を使います。
// 何度実行しても、最新の内容に置き換わるだけです。完了の記録（records）は消えません。
//   - タスク：ファイルにあるものだけになる（ファイルから消したタスクはDBからも消える）
//   - 登録済みの LINE の紐づけ・保護者の登録はそのまま残る

const fs = require("node:fs");
const path = require("node:path");

const LOCAL_TASKS = path.join(__dirname, "data", "tasks.local.js");
const useLocal = fs.existsSync(LOCAL_TASKS);
const taskList = useLocal ? require(LOCAL_TASKS).tasks : require("./data/sample-tasks").sampleTasks;

function option(name) {
    const arg = process.argv.find(a => a.startsWith(`--${name}=`));
    return arg ? arg.slice(name.length + 3).trim() : undefined;
}

const name = option("name");
const childId = option("child") ?? "child_01";
const write = process.argv.includes("--write");
const examDate = option("exam-date");

if (!name) {
    console.error("--name=呼び方 を指定してください（例：--name=はなこちゃん）");
    process.exit(1);
}
if (examDate !== undefined && examDate !== "none" && !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) {
    console.error("--exam-date は 2027-03-01 の形で指定してください（消すときは none）");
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

// まとめて書き込む内容（パス → 値）。update で一度に書き込むので、途中で失敗しても中途半端にならない
const updates = {
    [`children/${childId}/name`]: name
};
// その子のタスクは丸ごと置き換える（ファイルから消したタスクは残らない）
if (examDate !== undefined) updates[`children/${childId}/examDate`] = examDate === "none" ? null : examDate;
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
    console.log(`  ${path} = ${JSON.stringify(value)}`);
}

const { getDb } = require("./firebase/admin");
const db = getDb();

async function main() {
    const linked = (await db.ref(`children/${childId}/lineUserId`).once("value")).val();
    console.log(`  （LINE の紐づけ：${linked ? "登録済み・そのまま" : "まだ。js/link-code.js の合言葉で登録してください"}）`);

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
