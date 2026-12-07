// 写真つき報告の自動テスト（通信なし・無料）
// 返信は本物の LINE に送らず、記録するだけの関数に置き換えています。

const { test } = require("node:test");
const assert = require("node:assert/strict");

const { handleEvent } = require("../webhook/handle-event");
const { createRecords } = require("../lib/records");
const { createPhotos } = require("../lib/photos");
const { createProcessedEvents } = require("../lib/processed-events");
const { buildTodayTasksMessage } = require("../lib/flex-message");
const { createFirebasePhotos } = require("../firebase/store");
const { LABELS } = require("../config/theme");

const NOW = () => new Date("2026-12-04T03:00:00Z"); // 日本時間 2026-12-04 12:00
const USER = "Utest0000000000000000000000000000";

function setup() {
    const replies = [];
    const photos = createPhotos();
    const deps = {
        reply: async (token, messages) => replies.push(messages[0].text),
        processedEvents: createProcessedEvents(),
        records: createRecords(),
        photos,
        now: NOW
    };
    return { replies, photos, deps };
}

function imageEvent({ id = "100001", imageSet, sourceType = "user" } = {}) {
    return {
        type: "message",
        webhookEventId: crypto.randomUUID(),
        replyToken: "test-reply-token",
        source: { type: sourceType, userId: USER },
        message: { type: "image", id, ...(imageSet ? { imageSet } : {}) }
    };
}

function postback(taskId) {
    return {
        type: "postback",
        webhookEventId: crypto.randomUUID(),
        replyToken: "test-reply-token",
        source: { type: "user", userId: USER },
        postback: { data: `action=done&taskId=${taskId}&date=2026-12-04` }
    };
}

test("写真が届いたら記録して「受け取ったよ」と返信する", async () => {
    const { replies, photos, deps } = setup();
    const result = await handleEvent(imageEvent(), deps);
    assert.equal(result.status, "photo-recorded");
    assert.equal(result.date, "2026-12-04");
    assert.deepEqual(replies, [LABELS.reply.photoReceived]);
    assert.equal(await photos.count({ childId: "child_sample", date: "2026-12-04" }), 1);
});

test("まとめて送られた写真は全部記録し、返信は1回だけ", async () => {
    const { replies, photos, deps } = setup();
    for (const index of [2, 1, 3]) {
        await handleEvent(imageEvent({ id: `20000${index}`, imageSet: { id: "set1", index, total: 3 } }), deps);
    }
    assert.equal(replies.length, 1);
    assert.equal(await photos.count({ childId: "child_sample", date: "2026-12-04" }), 3);
});

test("登録されていない人・グループからの写真は無視する", async () => {
    const { replies, deps } = setup();
    assert.equal((await handleEvent(imageEvent(), { ...deps, findChild: async () => null })).status, "unknown-user");
    assert.equal((await handleEvent(imageEvent({ sourceType: "group" }), deps)).status, "ignored");
    assert.equal(replies.length, 0);
});

test("文字のメッセージには返信しない（保護者がチャット画面で見る）", async () => {
    const { replies, deps } = setup();
    const event = { ...imageEvent(), message: { type: "text", id: "1", text: "こんにちは" } };
    assert.equal((await handleEvent(event, deps)).status, "ignored");
    assert.equal(replies.length, 0);
});

test("写真で報告するタスクは、初めて記録したときだけ写真をお願いする", async () => {
    const { replies, deps } = setup();
    await handleEvent(postback("task_homework"), deps); // photo: true
    await handleEvent(postback("task_homework"), deps); // 2回目（記録済み）
    await handleEvent(postback("task_prepare"), deps);  // 写真なしのタスク
    assert.match(replies[0], new RegExp(LABELS.reply.photoRequest));
    assert.doesNotMatch(replies[1], new RegExp(LABELS.reply.photoRequest));
    assert.doesNotMatch(replies[2], new RegExp(LABELS.reply.photoRequest));
});

test("タスク一覧では写真で報告するタスクに 📷 が付く", () => {
    const message = buildTodayTasksMessage({
        child: { name: "はなこちゃん" },
        tasks: [
            { taskId: "a", emoji: "📚", title: "宿題", photo: true, done: false },
            { taskId: "b", emoji: "🪥", title: "歯みがき", done: false }
        ],
        dateKey: "2026-12-04",
        dateLabel: "12月4日(金)"
    });
    const texts = JSON.stringify(message);
    assert.ok(texts.includes(`📚 宿題 ${LABELS.photoMark}`));
    assert.ok(texts.includes(`"🪥 歯みがき"`));
});

test("Firebase 版：同じ写真は1件だけ記録し、使えない文字は拒否する", async () => {
    const data = {};
    const db = {
        ref(path) {
            return {
                async transaction(update) {
                    const next = update(data[path] ?? null);
                    if (next === undefined) return { committed: false };
                    data[path] = next;
                    return { committed: true };
                }
            };
        }
    };
    const photos = createFirebasePhotos(db);
    assert.equal(await photos.add({ childId: "child_01", date: "2026-12-04", messageId: "123" }), true);
    assert.equal(await photos.add({ childId: "child_01", date: "2026-12-04", messageId: "123" }), false);
    assert.ok(data["photos/child_01/2026-12-04/123"].at);
    await assert.rejects(photos.add({ childId: "child_01", date: "2026-12-04", messageId: "a/b" }));
});

test("今日の「できた！」の返信には、最新のタスク一覧（できたものは取り消し線）が付く", async () => {
    const sent = [];
    const { deps } = setup();
    deps.reply = async (token, messages) => sent.push(messages);
    await handleEvent(postback("task_prepare"), deps);
    const [text, flex] = sent[0];
    assert.equal(text.type, "text");
    assert.equal(flex.type, "flex");
    const json = JSON.stringify(flex);
    assert.ok(json.includes('"decoration":"line-through"'));
    assert.ok(json.includes("あしたの じゅんび"));
    assert.equal(sent[0].length, 2);
});

test("昨日の分の「できた！」は、文字の返信だけ", async () => {
    const sent = [];
    const { deps } = setup();
    deps.reply = async (token, messages) => sent.push(messages);
    await handleEvent({ ...postback("task_prepare"), postback: { data: "action=done&taskId=task_prepare&date=2026-12-03" } }, deps);
    assert.equal(sent[0].length, 1);
});
