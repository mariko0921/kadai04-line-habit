// サンプルデータ（自動テスト・Firebase を使わない確認用）
// 本物の名前などの個人情報は書かないでください（GitHubに公開されます）。

const sampleChild = {
    childId: "child_sample",
    name: "たろうくん" // 呼び方まで含める（見出しは「たろうくんの今日のタスク」）
};

// done: true のタスクは「完了済み」として表示されます
// category はタスク一覧の見出し（省略可）
// photo: true のタスクは 📷 を表示し、「できた！」の返信で写真もお願いする（省略可）
// 実際に使うタスクは js/data/tasks.local.js（Git 管理外）に書きます
const sampleTasks = [
    { taskId: "task_teeth", category: "せいかつ", emoji: "🪥", title: "はみがき", done: true },
    { taskId: "task_prepare", category: "せいかつ", emoji: "🎒", title: "あしたの じゅんび", done: false },
    { taskId: "task_homework", category: "べんきょう", emoji: "📚", title: "しゅくだい", photo: true, done: false },
    { taskId: "task_reading", category: "べんきょう", emoji: "📖", title: "本を10分よむ", photo: true, done: false }
];

module.exports = { sampleChild, sampleTasks };
