// 達成率の計算
// tasks: [{ done: true/false }, ...]
// 戻り値: { total: タスク数, done: 完了数, rate: 0〜100の整数 }

function calcProgress(tasks) {
    const total = tasks.length;
    const done = tasks.filter(task => task.done).length;
    const rate = total === 0 ? 0 : Math.round((done / total) * 100);
    return { total, done, rate };
}

module.exports = { calcProgress };
