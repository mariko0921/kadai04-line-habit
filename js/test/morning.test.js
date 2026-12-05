// 本番化：毎朝の送信のテスト（通信なし。送信は記録するだけの関数に置き換え）

const { test } = require("node:test");
const assert = require("node:assert/strict");

const { sendMorningMessages } = require("../lib/morning");
const { createRecords } = require("../lib/records");

const NOW = new Date("2026-12-04T21:30:00Z"); // 日本時間 12/5 6:30

function setup({ failPush = false } = {}) {
    const pushed = [];
    const sent = new Set(); // notifications の代わり
    const records = createRecords();
    const deps = {
        listChildren: async () => [
            { childId: "child_01", name: "テストちゃん", lineUserId: "Utest0001" },
            { childId: "child_02", name: "テストくん" } // LINE 未登録
        ],
        listTasks: async () => [
            { taskId: "a", category: "生活", emoji: "⏰", title: "起きる" },
            { taskId: "b", category: "勉強", emoji: "✏️", title: "漢字" }
        ],
        records,
        notifications: {
            async markIfNew({ childId, date, kind }) {
                const key = `${childId}/${date}/${kind}`;
                if (sent.has(key)) return false;
                sent.add(key);
                return true;
            },
            async unmark({ childId, date, kind }) { sent.delete(`${childId}/${date}/${kind}`); }
        },
        push: async (to, messages) => {
            if (failPush) throw new Error("送信エラー（テスト）");
            pushed.push({ to, messages });
        },
        now: () => NOW
    };
    return { deps, pushed, records, sent };
}

test("LINE が登録されている子どもにだけ、日本時間の今日のタスクを送る", async () => {
    const { deps, pushed } = setup();
    const results = await sendMorningMessages(deps);
    assert.deepEqual(results.map(r => r.status), ["sent", "no-line-user"]);
    assert.equal(pushed.length, 1);
    assert.equal(pushed[0].to, "Utest0001");
    assert.equal(pushed[0].messages[0].altText, "テストちゃんの今日のタスク（0/2 できた）");
    assert.match(JSON.stringify(pushed[0].messages[0]), /date=2026-12-05/); // 日本時間の日付
});

test("同じ日に2回呼ばれても、送るのは1回だけ（無料通数を無駄にしない）", async () => {
    const { deps, pushed } = setup();
    await sendMorningMessages(deps);
    const second = await sendMorningMessages(deps);
    assert.equal(second[0].status, "already-sent");
    assert.equal(pushed.length, 1);
});

test("送信に失敗したら「送った」記録を消して、次に送り直せる", async () => {
    const { deps, sent } = setup({ failPush: true });
    const results = await sendMorningMessages(deps);
    assert.equal(results[0].status, "error");
    assert.equal(sent.size, 0);
});

test("すでに完了したタスクは ✅ で送られる", async () => {
    const { deps, pushed, records } = setup();
    await records.markDone({ childId: "child_01", date: "2026-12-05", taskId: "a" });
    await sendMorningMessages(deps);
    assert.equal(pushed[0].messages[0].altText, "テストちゃんの今日のタスク（1/2 できた）");
});

test("毎朝の受け口は、正しい合言葉（CRON_SECRET）がないと 401 で拒否する", async () => {
    const handler = require("../../api/morning");
    process.env.CRON_SECRET = "test-cron-secret";
    for (const authorization of [undefined, "Bearer wrong", "test-cron-secret"]) {
        const res = { statusCode: 0, end() {}, setHeader() {} };
        await handler({ headers: { authorization } }, res);
        assert.equal(res.statusCode, 401);
    }
    delete process.env.CRON_SECRET;
});
