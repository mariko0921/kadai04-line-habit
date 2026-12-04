// タスクの完了記録（「子ども × 日付 × タスク」で1件だけ）
//
// 同じタスクの「できた！」を何回押しても、記録は1件のまま増えません。
// → 達成率が 100% を超えたり、二重にカウントされたりしない
//
// STEP 3 ではサーバーのメモリに覚えるだけなので、サーバーを再起動すると忘れます。
// STEP 4 で Firebase の records/{childId}/{date}/{taskId} に保存する方式に差し替えます
// （markDone・getDoneTaskIds の使い方は同じ）。

function createRecords() {
    // "childId/date" → Map(taskId → 完了時刻)
    const store = new Map();

    function dayRecords(childId, date) {
        const key = `${childId}/${date}`;
        if (!store.has(key)) store.set(key, new Map());
        return store.get(key);
    }

    return {
        // 初めての完了なら記録して true、すでに記録済みなら false
        async markDone({ childId, date, taskId, doneAt = new Date().toISOString() }) {
            const day = dayRecords(childId, date);
            if (day.has(taskId)) return false;
            day.set(taskId, doneAt);
            return true;
        },

        // その日に完了したタスクIDの一覧（Set）
        async getDoneTaskIds({ childId, date }) {
            return new Set(dayRecords(childId, date).keys());
        }
    };
}

module.exports = { createRecords };
