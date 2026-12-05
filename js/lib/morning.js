// 毎朝の「今日のタスク」送信（本番化：Vercel の Cron から1日1回呼ばれる）
//
// 登録されている子ども全員に、紐づいた LINE アカウントへ push で送ります。
// ・push は無料通数（月200通）を1通ずつ消費する
// ・同じ子どもに同じ日に2回送らない（notifications に「送った」を先に記録してから送る）
// ・送信に失敗したら記録を消して、次に呼ばれたときに送り直せるようにする

const { todayKey } = require("./date");
const { buildTodayMessageForChild } = require("./today-message");
const { maskUserId } = require("../webhook/handle-event");

const KIND = "morning";

async function sendMorningMessages({ listChildren, listTasks, records, notifications, push, now = () => new Date() }) {
    const current = now();
    const date = todayKey(current);
    const results = [];

    for (const child of await listChildren()) {
        const key = { childId: child.childId, date, kind: KIND };

        if (!child.lineUserId) {
            results.push({ childId: child.childId, status: "no-line-user" });
            continue;
        }
        if (!(await notifications.markIfNew(key))) {
            results.push({ childId: child.childId, status: "already-sent" });
            continue;
        }

        try {
            const message = await buildTodayMessageForChild({ child, listTasks, records, now: current });
            await push(child.lineUserId, [message]);
            console.log(`[morning] 送信しました: ${child.childId} → ${maskUserId(child.lineUserId)} (${date})`);
            results.push({ childId: child.childId, status: "sent" });
        } catch (error) {
            await notifications.unmark(key);
            console.error(`[morning] 送信に失敗しました: ${child.childId}`, error.message);
            results.push({ childId: child.childId, status: "error" });
        }
    }
    return results;
}

module.exports = { sendMorningMessages };
