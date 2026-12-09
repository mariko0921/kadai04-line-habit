// 子どもごとのタスク一覧を、どのファイルから読むか決める（firebase-setup.js から使う）
//
// 探す順番（最初に見つかったものを使う）
//   1. js/data/tasks.{childId}.local.js  その子専用（例：tasks.child_02.local.js）。Git 管理外
//   2. js/data/tasks.local.js            みんな共通の実際のタスク。Git 管理外
//   3. js/data/sample-tasks.js           公開用サンプル
//
// 1 と 2 は同じ形（module.exports = { tasks: [...] }）で書く。

const fs = require("node:fs");
const path = require("node:path");

function loadTasks(childId, dir = __dirname) {
    // ファイル名に使うので、英数字・_・- 以外（「../」など）は受け付けない
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(childId ?? "")) throw new Error("子どものIDは英数字・_・- で指定してください");
    const candidates = [
        { file: `tasks.${childId}.local.js`, label: "その子専用・非公開", key: "tasks" },
        { file: "tasks.local.js", label: "共通・非公開", key: "tasks" },
        { file: "sample-tasks.js", label: "サンプル", key: "sampleTasks" }
    ];
    for (const { file, label, key } of candidates) {
        const fullPath = path.join(dir, file);
        if (!fs.existsSync(fullPath)) continue;
        const tasks = require(fullPath)[key];
        if (!Array.isArray(tasks)) throw new Error(`js/data/${file} に ${key} の一覧がありません`);
        return { tasks, source: `js/data/${file}（${label}）` };
    }
    throw new Error("タスクのファイルが見つかりません");
}

module.exports = { loadTasks };
