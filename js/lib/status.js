// 保護者向け「ようす」の文章を作る（登録されている子ども全員の、今日・昨日の達成率）

const { LABELS } = require("../config/theme");
const { todayKey, todayLabel, yesterdayKey } = require("./date");
const { calcProgress } = require("./progress");

async function buildStatusText({ listChildren, listTasks, records, photos, now = new Date() }) {
    const S = LABELS.status;
    const R = LABELS.reply;
    const today = todayKey(now);
    const yesterday = yesterdayKey(now);
    const lines = [S.title(todayLabel(now))];

    const children = await listChildren();
    if (children.length === 0) lines.push(S.noChildren);

    for (const child of children) {
        const tasks = await listTasks(child.childId);
        const doneToday = await records.getDoneTaskIds({ childId: child.childId, date: today });
        const doneYesterday = await records.getDoneTaskIds({ childId: child.childId, date: yesterday });
        const p = calcProgress(tasks.map(t => ({ done: doneToday.has(t.taskId) })));
        const y = calcProgress(tasks.map(t => ({ done: doneYesterday.has(t.taskId) })));

        lines.push("", S.childHeader(child.name));
        lines.push(R.progress(R.dayNames.today, p.done, p.total, p.rate));
        for (const task of tasks) {
            lines.push(`${doneToday.has(task.taskId) ? S.done : S.notDone} ${task.emoji} ${task.title}`);
        }
        if (photos?.count) lines.push(S.photos(await photos.count({ childId: child.childId, date: today })));
        lines.push(R.progress(R.dayNames.yesterday, y.done, y.total, y.rate));
    }
    return lines.join("\n");
}

module.exports = { buildStatusText };
