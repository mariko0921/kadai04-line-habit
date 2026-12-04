// Webhook で届いたイベント1件を処理する
//
// 「できた！」ボタン（postback）が押されたら、
//   ① 重複していないか確認
//   ② LINEユーザーID・タスクID・日付を取り出す
//   ③ 「うけとったよ」と返信する
// STEP 3 で、ここに「完了を記録して達成率を返信する」処理を追加します。

const { sampleTasks } = require("../data/sample-tasks");
const { LABELS } = require("../config/theme");

// postback の data として受け付ける形（想定外の値は処理しない）
const TASK_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// "action=done&taskId=task_teeth&date=2026-12-04" → { action, taskId, date }
// 形式が正しくなければ null
function parsePostbackData(data) {
    const params = new URLSearchParams(data);
    const action = params.get("action");
    const taskId = params.get("taskId") ?? "";
    const date = params.get("date") ?? "";

    if (action !== "done" || !TASK_ID_PATTERN.test(taskId) || !DATE_PATTERN.test(date)) {
        return null;
    }
    return { action, taskId, date };
}

// ログにユーザーIDをそのまま出さないよう、先頭だけ表示する
function maskUserId(userId) {
    return userId ? userId.slice(0, 5) + "…" : "(なし)";
}

// STEP 4 で Firebase から子どもごとのタスクを探す処理に差し替えます
function findSampleTask(taskId) {
    return sampleTasks.find(task => task.taskId === taskId);
}

// deps.reply：返信する関数、deps.processedEvents：重複チェック、deps.findTask：タスク検索
async function handleEvent(event, { reply, processedEvents, findTask = findSampleTask }) {
    // ① 重複チェック（再送された同じイベントは処理しない）
    const eventId = event.webhookEventId;
    if (eventId && !(await processedEvents.markIfNew(eventId))) {
        console.log(`[webhook] 重複イベントのためスキップ: ${eventId}`);
        return { status: "duplicate" };
    }

    // postback 以外（メッセージ・友だち追加など）は今は何もしない
    if (event.type !== "postback") {
        console.log(`[webhook] 対象外のイベント: ${event.type}`);
        return { status: "ignored" };
    }

    // ② LINEユーザーIDとタスクIDを取り出す
    const userId = event.source?.userId;
    const parsed = parsePostbackData(event.postback?.data ?? "");
    if (!userId || !parsed) {
        console.warn("[webhook] postback の形式が正しくないため無視しました");
        return { status: "invalid" };
    }

    const task = findTask(parsed.taskId);
    if (!task) {
        console.warn(`[webhook] 存在しないタスクのため無視しました: ${parsed.taskId}`);
        return { status: "unknown-task" };
    }

    console.log(`[webhook] できた！ user=${maskUserId(userId)} task=${parsed.taskId} date=${parsed.date}`);

    // ③ 返信（無料）
    await reply(event.replyToken, [{ type: "text", text: LABELS.received(task) }]);

    return { status: "accepted", userId, taskId: parsed.taskId, date: parsed.date };
}

module.exports = { handleEvent, parsePostbackData, maskUserId };
