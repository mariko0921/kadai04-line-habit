// Webhook で届いたイベント1件を処理する
//
// 「できた！」ボタン（postback）が押されたら、
//   ① 重複していないか確認
//   ② LINEユーザーID・タスクID・日付を取り出す
//   ③ 日付を確認（きょう・きのうの分だけ記録する）
//   ④ 完了を記録（同じタスクは何回押しても1件だけ）
//   ⑤ 最新の達成率を計算して返信する（写真で報告するタスクなら、写真のお願いも添える）
//      今日の分は、最新のタスク一覧（できたものに取り消し線）も一緒に返す
//
// 写真（画像メッセージ）が届いたら、届いたことだけを記録して「受け取ったよ」と返信する。
// 文字のメッセージは handle-text.js（合言葉での登録・保護者の「ようす」）。
// 写真そのものは保存しない（保護者は LINE 公式アカウントのチャット画面で見る）。

const { sampleChild, sampleTasks } = require("../data/sample-tasks");
const { LABELS, REPLY_OPTIONS } = require("../config/theme");
const { todayKey, todayLabel, yesterdayKey } = require("../lib/date");
const { calcProgress } = require("../lib/progress");
const { cheerMessage, buildTodayTasksMessage } = require("../lib/flex-message");
const { handleTextMessage } = require("./handle-text");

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

// サンプルデータ版（自動テスト・Firebase 未設定のとき用）。
// Firebase 版は js/firebase/store.js（LINE ユーザーIDから登録済みの子どもを探す）。
function findSampleChild(userId) {
    return sampleChild;
}
function listSampleTasks(childId) {
    return sampleTasks;
}

// 返信文を作る（文言は js/config/theme.js で変更できます）
function buildReplyText({ task, isNew, dayType, progress }) {
    const text = LABELS.reply;
    let headline;
    if (!isNew) headline = text.alreadyDone(task);
    else if (dayType === "yesterday") headline = text.recordedYesterday(task);
    else headline = text.recorded(task);

    const lines = [
        headline,
        text.progress(text.dayNames[dayType], progress.done, progress.total, progress.rate)
    ];
    // 前向きなひとことは「きょう」の分だけ
    if (dayType === "today") lines.push(cheerMessage(progress.rate));
    // 写真で報告するタスクは、初めて記録したときだけ写真をお願いする
    if (isNew && task.photo) lines.push(text.photoRequest);
    return lines.join("\n");
}

// 写真（画像メッセージ）が届いたとき
async function handlePhotoMessage(event, { reply, photos, findChild, now }) {
    const userId = event.source?.userId;
    const messageId = event.message?.id;
    // 1対1のトークで、登録済みの子どもから届いた写真だけを扱う
    if (event.source?.type !== "user" || !userId || !messageId) return { status: "ignored" };

    const child = await findChild(userId);
    if (!child) {
        console.warn(`[webhook] 登録されていないユーザーの写真のため無視しました: ${maskUserId(userId)}`);
        return { status: "unknown-user" };
    }

    const current = now();
    const date = todayKey(current);
    await photos.add({ childId: child.childId, date, messageId, at: current.toISOString() });
    console.log(`[webhook] 写真が届きました user=${maskUserId(userId)} date=${date}`);

    // 何枚かまとめて送られたときは、1枚目にだけ返信する（返信が何通も届かないように）
    const imageSet = event.message.imageSet;
    if (imageSet && imageSet.index !== 1) return { status: "photo-recorded", childId: child.childId, date };

    await reply(event.replyToken, [{ type: "text", text: LABELS.reply.photoReceived }]);
    return { status: "photo-recorded", childId: child.childId, date };
}

// deps.reply：返信する関数、deps.processedEvents：重複チェック、deps.records：完了記録、deps.photos：写真の記録
// deps.findChild / deps.listTasks：子ども・タスクの検索（Firebase 版に差し替え可能）
// deps.now：現在時刻（テストで日付を固定するため差し替えられるようにしている）
async function handleEvent(event, {
    reply,
    processedEvents,
    records,
    photos,
    links,
    listChildren,
    findChild = findSampleChild,
    listTasks = listSampleTasks,
    now = () => new Date()
}) {
    // ① 重複チェック（再送された同じイベントは処理しない）
    const eventId = event.webhookEventId;
    if (eventId && !(await processedEvents.markIfNew(eventId))) {
        console.log(`[webhook] 重複イベントのためスキップ: ${eventId}`);
        return { status: "duplicate" };
    }

    // 写真が届いた
    if (event.type === "message" && event.message?.type === "image" && photos) {
        return handlePhotoMessage(event, { reply, photos, findChild, now });
    }

    // 文字のメッセージ：合言葉での登録・保護者の「ようす」（それ以外は何もしない）
    if (event.type === "message" && event.message?.type === "text") {
        return handleTextMessage(event, { reply, links, listChildren, listTasks, records, photos, findChild, now });
    }

    // それ以外のメッセージ・友だち追加などは何もしない（文字のメッセージは保護者がチャット画面で見る）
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

    const child = await findChild(userId);
    if (!child) {
        console.warn(`[webhook] 登録されていないユーザーのため無視しました: ${maskUserId(userId)}`);
        return { status: "unknown-user" };
    }

    const tasks = await listTasks(child.childId);
    const task = tasks.find(t => t.taskId === parsed.taskId);
    if (!task) {
        console.warn(`[webhook] 存在しないタスクのため無視しました: ${parsed.taskId}`);
        return { status: "unknown-task" };
    }

    // ③ 日付の確認：きょう・きのうの分だけ記録する（古いボタン・未来の日付は記録しない）
    const current = now();
    let dayType;
    if (parsed.date === todayKey(current)) dayType = "today";
    else if (parsed.date === yesterdayKey(current)) dayType = "yesterday";
    else {
        console.log(`[webhook] 記録の対象外の日付: user=${maskUserId(userId)} task=${parsed.taskId} date=${parsed.date}`);
        await reply(event.replyToken, [{ type: "text", text: LABELS.reply.outOfRange }]);
        return { status: "out-of-range" };
    }

    // ④ 完了を記録（すでに記録済みなら isNew = false）
    const isNew = await records.markDone({
        childId: child.childId,
        date: parsed.date,
        taskId: parsed.taskId,
        doneAt: current.toISOString()
    });

    // ⑤ その日の最新の達成率を計算
    const doneIds = await records.getDoneTaskIds({ childId: child.childId, date: parsed.date });
    const progress = calcProgress(tasks.map(t => ({ done: doneIds.has(t.taskId) })));

    console.log(
        `[webhook] できた！ user=${maskUserId(userId)} task=${parsed.taskId} date=${parsed.date}` +
        ` ${isNew ? "記録しました" : "記録済み"} ${progress.done}/${progress.total}`
    );

    // 返信（無料）。今日の分なら、最新のタスク一覧（できたものに取り消し線）も一緒に送る
    const messages = [{ type: "text", text: buildReplyText({ task, isNew, dayType, progress }) }];
    if (dayType === "today" && REPLY_OPTIONS.withTaskList) {
        messages.push(buildTodayTasksMessage({
            child,
            tasks: tasks.map(t => ({ ...t, done: doneIds.has(t.taskId) })),
            dateKey: parsed.date,
            dateLabel: todayLabel(current)
        }));
    }
    await reply(event.replyToken, messages);

    return { status: isNew ? "recorded" : "already-done", childId: child.childId, taskId: parsed.taskId, date: parsed.date, progress };
}

module.exports = { handleEvent, parsePostbackData, maskUserId };
