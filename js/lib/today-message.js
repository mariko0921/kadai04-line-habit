// 子ども1人分の「今日のタスク」Flex Message を作る（DB のタスク + 今日の完了記録）
// 毎朝の送信（morning.js）と、手動の確認・送信（send-flex.js）で使います。

const { buildTodayTasksMessage } = require("./flex-message");
const { todayKey, todayLabel } = require("./date");

async function buildTodayMessageForChild({ child, listTasks, records, now = new Date() }) {
    const dateKey = todayKey(now);
    const tasks = await listTasks(child.childId);
    const doneIds = await records.getDoneTaskIds({ childId: child.childId, date: dateKey });
    return buildTodayTasksMessage({
        child,
        tasks: tasks.map(task => ({ ...task, done: doneIds.has(task.taskId) })),
        dateKey,
        dateLabel: todayLabel(now)
    });
}

module.exports = { buildTodayMessageForChild };
