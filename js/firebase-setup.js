// STEP 4：子どもとタスクを Firebase に登録するスクリプト
//
// 使い方
//   node --env-file=.env js/firebase-setup.js --name=はなこちゃん          → 書き込む内容を表示するだけ（書き込まない）
//   node --env-file=.env js/firebase-setup.js --name=はなこちゃん --write  → 実際に書き込む
//   node --env-file=.env js/firebase-setup.js --child=child_01 --write    → 名前は今のまま、タスクだけ更新
//
// オプション
//   --name=呼び方      初めて登録する子だけ必須。呼び方まで含める（例：はなこちゃん）。本名は避ける
//                      省略すると、今登録されている名前をそのまま使う。変わるときは確認画面に「今 → 新」と出る
//   --child=child_01   子どものID（省略時 child_01）。きょうだいを追加するときは child_02 など
//   --exam-date=2027-03-01  受験日（タスク一覧の一番下にカウントダウンを出す）。none で消す。省略時は今のまま
//   --write            これを付けたときだけ書き込む
//
// LINE の紐づけはこのスクリプトでは行いません（js/link-code.js の合言葉で登録します）。
// タスクの内容は次の順に探して、最初に見つかったファイルから登録します（js/data/load-tasks.js）。
//   1. js/data/tasks.{子どものID}.local.js  その子専用（例：tasks.child_02.local.js。Git 管理外）
//   2. js/data/tasks.local.js               みんな共通（Git 管理外）
//   3. js/data/sample-tasks.js              公開用サンプル
// 何度実行しても、最新の内容に置き換わるだけです。完了の記録（records）は消えません。
//   - タスク：ファイルにあるものだけになる（ファイルから消したタスクはDBからも消える）
//   - 登録済みの LINE の紐づけ・保護者の登録はそのまま残る

const { loadTasks } = require("./data/load-tasks");

function option(name) {
    const arg = process.argv.find(a => a.startsWith(`--${name}=`));
    return arg ? arg.slice(name.length + 3).trim() : undefined;
}

const name = option("name");
const childId = option("child") ?? "child_01";
const write = process.argv.includes("--write");
const examDate = option("exam-date");

if (name === "") {
    console.error("--name= のあとに呼び方を書いてください（例：--name=はなこちゃん）。名前を変えないときは --name ごと省略します");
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
const { tasks: taskList, source: taskSource } = loadTasks(childId);
const badTask = taskList.find(t => !/^[A-Za-z0-9_-]{1,64}$/.test(t.taskId ?? ""));
if (badTask) {
    console.error(`taskId は英数字・_・- で指定してください: ${badTask.title}`);
    process.exit(1);
}
if (new Set(taskList.map(t => t.taskId)).size !== taskList.length) {
    console.error("taskId が重複しています");
    process.exit(1);
}

// その子のタスク（丸ごと置き換える。ファイルから消したタスクは残らない）
const taskEntries = Object.fromEntries(
    taskList.map((task, index) => [
        task.taskId,
        { title: task.title, emoji: task.emoji, category: task.category ?? null, photo: task.photo === true || null, order: index + 1 }
    ])
);

// 今の値と新しい値を「今 → 新」の形で見せる（変わらないときはそう書く）
function describeChange(label, current, next) {
    if (next === undefined || next === current) return `  ${label}：${current ?? "（なし）"}（今のまま）`;
    return `  ${label}：${current ?? "（なし）"} → ${next ?? "（なし）"}（変わります）`;
}

const { getDb } = require("./firebase/admin");
const db = getDb();

async function main() {
    // 今 DB に登録されている内容を先に読む（名前を省略したとき・変わるときの表示に使う）
    const current = (await db.ref(`children/${childId}`).once("value")).val() ?? {};
    if (name === undefined && !current.name) {
        throw new Error(`${childId} はまだ名前が登録されていません。初めて登録するときは --name=呼び方 を付けてください（例：--name=はなこちゃん）`);
    }
    const nextExamDate = examDate === undefined ? undefined : examDate === "none" ? null : examDate;

    // まとめて書き込む内容（パス → 値）。update で一度に書き込むので、途中で失敗しても中途半端にならない
    // 名前・受験日は、変わるときだけ書き込む
    const updates = {};
    if (name !== undefined && name !== current.name) updates[`children/${childId}/name`] = name;
    if (nextExamDate !== undefined && nextExamDate !== (current.examDate ?? null)) updates[`children/${childId}/examDate`] = nextExamDate;
    updates[`tasks/${childId}`] = taskEntries;

    console.log(`タスクの読み込み元: ${taskSource}`);
    console.log(write ? "次の内容を書き込みます:" : "（確認のみ・まだ書き込みません）書き込む予定の内容:");
    console.log(`  子ども：${childId}`);
    console.log(describeChange("名前", current.name, name));
    console.log(describeChange("受験日", current.examDate, nextExamDate));
    console.log(`  タスク（丸ごと置き換え）：`);
    for (const task of Object.values(taskEntries)) console.log(`    ${task.order}. [${task.category ?? "-"}] ${task.emoji} ${task.title}${task.photo ? " 📷" : ""}`);
    console.log(`  （LINE の紐づけ：${current.lineUserId ? "登録済み・そのまま" : "まだ。js/link-code.js の合言葉で登録してください"}）`);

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
