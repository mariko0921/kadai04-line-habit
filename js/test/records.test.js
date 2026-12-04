// STEP 3：完了の記録・達成率・日付の扱いの自動テスト
// 実行：node --test js/test/
//
// 「今日」を日本時間 2026-12-04 12:00 に固定して、いつ実行しても同じ結果になるようにしています。
// 返信は本物のLINEに送らず、記録するだけの関数に置き換えています（通信なし・無料）。

const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

const { handleEvent } = require("../webhook/handle-event");
const { createProcessedEvents } = require("../lib/processed-events");
const { createRecords } = require("../lib/records");
const { addDays, todayKey, yesterdayKey } = require("../lib/date");

const NOW = new Date("2026-12-04T03:00:00Z"); // 日本時間 2026-12-04 12:00
const TODAY = "2026-12-04";
const YESTERDAY = "2026-12-03";

let replies;
let deps;

// テストごとに記録を空にする
beforeEach(() => {
    replies = [];
    deps = {
        reply: async (replyToken, messages) => replies.push(messages[0].text),
        processedEvents: createProcessedEvents(),
        records: createRecords(),
        now: () => NOW
    };
});

function press(taskId, date = TODAY) {
    const event = {
        type: "postback",
        webhookEventId: crypto.randomUUID(), // 押すたびに別のイベント
        replyToken: "test-reply-token",
        source: { type: "user", userId: "Utest0000000000000000000000000000" },
        postback: { data: `action=done&taskId=${taskId}&date=${date}` }
    };
    return handleEvent(event, deps);
}

test("1つ目を押すと記録され、達成率 1/4 を返信する", async () => {
    const result = await press("task_homework");
    assert.equal(result.status, "recorded");
    assert.deepEqual(result.progress, { total: 4, done: 1, rate: 25 });
    assert.match(replies[0], /しゅくだい」できたね/);
    assert.match(replies[0], /きょうの たっせいりつ：1\/4（25%）/);
});

test("同じタスクを何回押しても、記録は1件だけ（重複カウントしない）", async () => {
    await press("task_homework");
    const second = await press("task_homework");
    const third = await press("task_homework");
    assert.equal(second.status, "already-done");
    assert.equal(third.progress.done, 1);
    assert.match(replies[1], /もう きろくしてあるよ/);
});

test("ぜんぶ押すと 100% になり、お祝いのひとことが付く", async () => {
    for (const id of ["task_teeth", "task_homework", "task_reading"]) await press(id);
    const last = await press("task_prepare");
    assert.deepEqual(last.progress, { total: 4, done: 4, rate: 100 });
    assert.match(replies.at(-1), /ぜんぶできたね/);
});

test("きのうのボタンは「きのうの分」として記録され、きょうの達成率には入らない", async () => {
    const result = await press("task_reading", YESTERDAY);
    assert.equal(result.status, "recorded");
    assert.equal(result.date, YESTERDAY);
    assert.match(replies[0], /きのうの「本を10分よむ」も きろくしたよ/);
    assert.match(replies[0], /きのうの たっせいりつ：1\/4/);

    const today = await press("task_homework", TODAY);
    assert.equal(today.progress.done, 1); // きのうの分は数えない
});

test("おとといより前・未来の日付は記録せず、声かけだけ返す", async () => {
    const old = await press("task_homework", "2026-12-02");
    const future = await press("task_homework", "2026-12-05");
    assert.equal(old.status, "out-of-range");
    assert.equal(future.status, "out-of-range");
    assert.equal(replies.length, 2);

    const today = await press("task_teeth", TODAY);
    assert.equal(today.progress.done, 1); // 記録されていないので 1 件だけ
});

test("日本時間で日付を判定する（日本の0時すぎ＝UTCではまだ前日）", () => {
    const justAfterMidnightJst = new Date("2026-12-04T15:30:00Z"); // 日本時間 12/5 0:30
    assert.equal(todayKey(justAfterMidnightJst), "2026-12-05");
    assert.equal(yesterdayKey(justAfterMidnightJst), "2026-12-04");
});

test("月・年をまたぐ日付の計算", () => {
    assert.equal(addDays("2027-01-01", -1), "2026-12-31");
    assert.equal(addDays("2028-03-01", -1), "2028-02-29"); // うるう年
});
