// 合言葉での登録・保護者の「ようす」の自動テスト（通信なし・無料）
// 本物の Firebase の代わりに、同じ使い方ができる偽物のデータベースを使います。

const { test } = require("node:test");
const assert = require("node:assert/strict");

const { handleEvent } = require("../webhook/handle-event");
const { parseLinkCode } = require("../webhook/handle-text");
const { createFirebaseStores } = require("../firebase/store");
const { createProcessedEvents } = require("../lib/processed-events");
const { LABELS } = require("../config/theme");

const NOW = new Date("2026-12-04T03:00:00Z"); // 日本時間 2026-12-04 12:00
const PARENT = "Uparent000000000000000000000000000";
const CHILD = "Uchild0000000000000000000000000000";

// Realtime Database の ref() のうち、使う機能だけを真似した偽物
function createFakeDb(initial = {}) {
    const data = structuredClone(initial);
    const get = path => path.split("/").filter(Boolean).reduce((node, key) => node?.[key], data) ?? null;
    const set = (path, value) => {
        const keys = path.split("/").filter(Boolean);
        const last = keys.pop();
        let node = data;
        for (const key of keys) node = node[key] ??= {};
        if (value === null) delete node[last];
        else node[last] = structuredClone(value);
    };
    return {
        data,
        get,
        ref(path = "") {
            return {
                async once() {
                    const value = get(path);
                    return { val: () => value };
                },
                async set(value) { set(path, value); },
                async update(values) {
                    for (const [key, value] of Object.entries(values)) set(`${path}/${key}`, value);
                },
                async transaction(update) {
                    const next = update(get(path));
                    if (next === undefined) return { committed: false };
                    set(path, next);
                    return { committed: true };
                }
            };
        }
    };
}

function setup() {
    const db = createFakeDb({
        children: { child_01: { name: "はなこちゃん", lineUserId: PARENT } },
        lineUsers: { [PARENT]: "child_01" },
        tasks: {
            child_01: {
                study: { title: "宿題", emoji: "📚", order: 2, photo: true },
                teeth: { title: "歯みがき", emoji: "🪥", order: 1 }
            }
        },
        records: { child_01: { "2026-12-04": { teeth: { doneAt: "x" } }, "2026-12-03": { teeth: {}, study: {} } } },
        photos: { child_01: { "2026-12-04": { m1: { at: "x" } } } }
    });
    const replies = [];
    const stores = createFirebaseStores(db);
    const deps = {
        ...stores,
        reply: async (token, messages) => replies.push(messages[0].text),
        processedEvents: createProcessedEvents(),
        now: () => NOW
    };
    return { db, stores, deps, replies };
}

function textEvent(userId, text) {
    return {
        type: "message",
        webhookEventId: crypto.randomUUID(),
        replyToken: "test-reply-token",
        source: { type: "user", userId },
        message: { type: "text", id: "1", text }
    };
}

test("合言葉の書き方：全角・スペース・「登録」も受け付ける", () => {
    assert.equal(parseLinkCode("とうろく 123456"), "123456");
    assert.equal(parseLinkCode("とうろく　１２３４５６"), "123456");
    assert.equal(parseLinkCode("登録123456"), "123456");
    assert.equal(parseLinkCode("123456"), "123456");
    assert.equal(parseLinkCode("12345"), null);
    assert.equal(parseLinkCode("今日は123456歩"), null);
});

test("子ども用の合言葉で、その子の LINE に付け替わる（前の LINE の紐づけは外れる）", async () => {
    const { db, stores, deps, replies } = setup();
    const { code } = await stores.links.createCode({ role: "child", childId: "child_01", now: NOW });

    const result = await handleEvent(textEvent(CHILD, `とうろく ${code}`), deps);
    assert.equal(result.status, "linked-child");
    assert.equal(db.get("children/child_01/lineUserId"), CHILD);
    assert.equal(db.get(`lineUsers/${CHILD}`), "child_01");
    assert.equal(db.get(`lineUsers/${PARENT}`), null);
    assert.equal(db.get(`linkCodes/${code}`), null); // 使った合言葉は消える
    assert.equal(replies[0], LABELS.link.child("はなこちゃん"));
    assert.equal((await stores.findChild(CHILD)).childId, "child_01");
});

test("合言葉は1回しか使えない", async () => {
    const { stores, deps, replies } = setup();
    const { code } = await stores.links.createCode({ role: "child", childId: "child_01", now: NOW });
    await handleEvent(textEvent(CHILD, code), deps);
    const second = await handleEvent(textEvent("Uother000000000000000000000000000", code), deps);
    assert.equal(second.status, "invalid-code");
    assert.equal(replies[1], LABELS.link.invalid);
});

test("期限が切れた合言葉は使えない", async () => {
    const { stores, deps } = setup();
    const { code } = await stores.links.createCode({ role: "child", childId: "child_01", ttlMinutes: 30, now: new Date(NOW.getTime() - 31 * 60 * 1000) });
    assert.equal((await handleEvent(textEvent(CHILD, code), deps)).status, "invalid-code");
});

test("合言葉を1日に5回間違えたら、それ以上は受け付けない", async () => {
    const { stores, deps } = setup();
    for (let i = 0; i < 5; i++) {
        assert.equal((await handleEvent(textEvent(CHILD, "とうろく 000000"), deps)).status, "invalid-code");
    }
    const { code } = await stores.links.createCode({ role: "child", childId: "child_01", now: NOW });
    assert.equal((await handleEvent(textEvent(CHILD, code), deps)).status, "too-many-failures");
});

test("保護者用の合言葉で登録すると、「ようす」で今日・昨日の達成率が返ってくる", async () => {
    const { stores, deps, replies } = setup();
    // 登録前の「ようす」は無視
    assert.equal((await handleEvent(textEvent(PARENT, "ようす"), deps)).status, "ignored");

    const { code } = await stores.links.createCode({ role: "guardian", now: NOW });
    assert.equal((await handleEvent(textEvent(PARENT, `とうろく ${code}`), deps)).status, "linked-guardian");
    assert.equal(replies[0], LABELS.link.guardian);

    assert.equal((await handleEvent(textEvent(PARENT, "様子"), deps)).status, "status-sent");
    const text = replies[1];
    assert.match(text, /＜はなこちゃん＞/);
    assert.match(text, /今日の達成率：1\/2（50%）/);
    assert.match(text, /✅ 🪥 歯みがき\n⬜ 📚 宿題/); // 表示順どおり
    assert.match(text, /今日届いた写真：1枚/);
    assert.match(text, /昨日の達成率：2\/2（100%）/);
});

test("登録の仕組みがないとき（メモリ版）は、文字のメッセージに何もしない", async () => {
    const { deps, replies } = setup();
    const { links, ...withoutLinks } = deps;
    assert.equal((await handleEvent(textEvent(CHILD, "とうろく 123456"), withoutLinks)).status, "ignored");
    assert.equal(replies.length, 0);
});

function groupTextEvent(userId, text) {
    return { ...textEvent(userId, text), source: { type: "group", groupId: "Cgroup0000000000000000000000000000", userId } };
}

test("家族のグループ：保護者・子どもの「ようす」にはグループへ返信する", async () => {
    const { stores, deps, replies } = setup();
    const { code } = await stores.links.createCode({ role: "guardian", now: NOW });
    await handleEvent(textEvent(PARENT, code), deps);
    const childCode = (await stores.links.createCode({ role: "child", childId: "child_01", now: NOW })).code;
    await handleEvent(textEvent(CHILD, childCode), deps);
    replies.length = 0;

    assert.equal((await handleEvent(groupTextEvent(PARENT, "ようす"), deps)).status, "status-sent");
    assert.equal((await handleEvent(groupTextEvent(CHILD, "ようす"), deps)).status, "status-sent");
    assert.equal(replies.length, 2);
    assert.match(replies[1], /今日の達成率/);
});

test("家族のグループ：登録していない人の「ようす」・ふつうの会話・合言葉には何もしない", async () => {
    const { stores, deps, db, replies } = setup();
    const { code } = await stores.links.createCode({ role: "guardian", now: NOW });
    assert.equal((await handleEvent(groupTextEvent("Ustranger00000000000000000000000000", "ようす"), deps)).status, "ignored");
    assert.equal((await handleEvent(groupTextEvent(PARENT, "今日は晴れだね"), deps)).status, "ignored");
    assert.equal((await handleEvent(groupTextEvent(PARENT, `とうろく ${code}`), deps)).status, "ignored");
    assert.ok(db.get(`linkCodes/${code}`)); // グループに送った合言葉は使われない
    assert.equal(replies.length, 0);
});

test("1対1のトーク：子どもの「ようす」には今までどおり答えない", async () => {
    const { deps, replies } = setup(); // setup では PARENT が child_01 に紐づいている
    assert.equal((await handleEvent(textEvent(PARENT, "ようす"), deps)).status, "ignored");
    assert.equal(replies.length, 0);
});
