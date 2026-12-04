// STEP 1 用のサンプルデータ
// STEP 4 で Firebase に置き換えるまでは、ここにあるデータで表示を確認します。
// 本物の名前などの個人情報は書かないでください（GitHubに公開されます）。

const sampleChild = {
    childId: "child_sample",
    name: "たろう"
};

// done: true のタスクは「完了済み」として表示されます
const sampleTasks = [
    { taskId: "task_teeth", emoji: "🪥", title: "はみがき", done: true },
    { taskId: "task_homework", emoji: "📚", title: "しゅくだい", done: false },
    { taskId: "task_reading", emoji: "📖", title: "本を10分よむ", done: false },
    { taskId: "task_prepare", emoji: "🎒", title: "あしたの じゅんび", done: false }
];

module.exports = { sampleChild, sampleTasks };
