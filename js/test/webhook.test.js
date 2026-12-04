// STEP 2：Webhook サーバーの自動テスト
// 実行：node --test js/test/
//
// テスト用のチャネルシークレットで「偽のLINE通知」を作り、ローカルのサーバーに送ります。
// 返信は本物のLINEに送らず、記録するだけの関数に置き換えています（通信なし・無料）。

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");

const { createWebhookServer } = require("../webhook/server");
const { createSignature } = require("../webhook/verify-signature");
const { parsePostbackData } = require("../webhook/handle-event");
const { buildPostbackData } = require("../lib/flex-message");

const TEST_SECRET = "local-test-secret"; // テスト専用の値（本物ではない）
const replies = [];
let server;
let url;

before(async () => {
    server = createWebhookServer({
        channelSecret: TEST_SECRET,
        reply: async (replyToken, messages) => replies.push({ replyToken, messages }),
        now: () => new Date("2026-12-04T03:00:00Z") // 日本時間 2026-12-04 12:00 に固定（いつ実行しても同じ結果）
    });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve)); // 0 = 空いているポートを自動で使う
    url = `http://127.0.0.1:${server.address().port}/webhook`;
});

after(() => server.close());

// LINE の Webhook と同じ形のデータを作る
function postbackEvent({ eventId = crypto.randomUUID(), data = "action=done&taskId=task_homework&date=2026-12-04" } = {}) {
    return {
        type: "postback",
        webhookEventId: eventId,
        replyToken: "test-reply-token",
        source: { type: "user", userId: "Utest0000000000000000000000000000" },
        postback: { data },
        deliveryContext: { isRedelivery: false }
    };
}

async function send(events, { signature, bodyOverride } = {}) {
    const body = JSON.stringify({ destination: "test", events });
    const headers = { "Content-Type": "application/json" };
    const sig = signature === undefined ? createSignature(body, TEST_SECRET) : signature;
    if (sig !== null) headers["x-line-signature"] = sig;
    return fetch(url, { method: "POST", headers, body: bodyOverride ?? body });
}

test("正しい署名の postback は受け付けて返信する", async () => {
    replies.length = 0;
    const res = await send([postbackEvent()]);
    assert.equal(res.status, 200);
    assert.equal(replies.length, 1);
    assert.match(replies[0].messages[0].text, /しゅくだい/);
});

test("署名が間違っていると 401 で拒否する", async () => {
    replies.length = 0;
    const res = await send([postbackEvent()], { signature: "wrong-signature" });
    assert.equal(res.status, 401);
    assert.equal(replies.length, 0);
});

test("署名がないと 401 で拒否する", async () => {
    const res = await send([postbackEvent()], { signature: null });
    assert.equal(res.status, 401);
});

test("署名の後に本文を書き換えると 401 で拒否する（改ざん検知）", async () => {
    const events = [postbackEvent()];
    const signature = createSignature(JSON.stringify({ destination: "test", events }), TEST_SECRET);
    events[0].postback.data = "action=done&taskId=task_teeth&date=2026-12-04";
    const res = await send(events, { signature, bodyOverride: JSON.stringify({ destination: "test", events }) });
    assert.equal(res.status, 401);
});

test("同じイベントが2回届いても、処理は1回だけ", async () => {
    replies.length = 0;
    const event = postbackEvent({ eventId: "same-event-id" });
    assert.equal((await send([event])).status, 200);
    assert.equal((await send([event])).status, 200); // LINE には 200 を返す（再送を止めるため）
    assert.equal(replies.length, 1);
});

test("イベントが空（LINE管理画面の「検証」ボタン）でも 200 を返す", async () => {
    const res = await send([]);
    assert.equal(res.status, 200);
});

test("形式がおかしい postback・存在しないタスクには返信しない", async () => {
    replies.length = 0;
    await send([postbackEvent({ data: "action=hack&taskId=<script>" })]);
    await send([postbackEvent({ data: "action=done&taskId=task_unknown&date=2026-12-04" })]);
    assert.equal(replies.length, 0);
});

test("POST /webhook 以外は 404", async () => {
    const res = await fetch(url.replace("/webhook", "/"), { method: "GET" });
    assert.equal(res.status, 404);
});

test("STEP 1 のボタンの data を STEP 2 で正しく読み取れる", () => {
    const data = buildPostbackData("task_teeth", "2026-12-04");
    assert.deepEqual(parsePostbackData(data), { action: "done", taskId: "task_teeth", date: "2026-12-04" });
});
