// STEP 4：Firebase 版のデータ置き場の自動テスト
// 本物の Firebase には接続せず、同じ使い方ができる「偽物のデータベース」で確かめます（通信なし・無料）。

const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
    createFirebaseRecords,
    createFirebaseProcessedEvents,
    createFirebaseDirectory
} = require("../firebase/store");

// Realtime Database の ref() のうち、使う機能だけを真似した偽物
function createFakeDb(initial = {}) {
    const data = structuredClone(initial);
    const get = path => path.split("/").reduce((node, key) => node?.[key], data) ?? null;
    const set = (path, value) => {
        const keys = path.split("/");
        const last = keys.pop();
        let node = data;
        for (const key of keys) node = node[key] ??= {};
        node[last] = value;
    };
    return {
        data,
        ref(path) {
            return {
                async once() {
                    const value = get(path);
                    return { val: () => value, exists: () => value !== null };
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

test("records：同じタスクは1件だけ保存される", async () => {
    const db = createFakeDb();
    const records = createFirebaseRecords(db);
    const key = { childId: "child_01", date: "2026-12-04", taskId: "task_homework" };

    assert.equal(await records.markDone({ ...key, doneAt: "t1" }), true);
    assert.equal(await records.markDone({ ...key, doneAt: "t2" }), false);
    assert.equal(db.data.records.child_01["2026-12-04"].task_homework.doneAt, "t1"); // 最初の時刻のまま
    assert.deepEqual(await records.getDoneTaskIds({ childId: "child_01", date: "2026-12-04" }), new Set(["task_homework"]));
    assert.deepEqual(await records.getDoneTaskIds({ childId: "child_01", date: "2026-12-03" }), new Set());
});

test("processedEvents：同じイベントIDは2回目以降 false", async () => {
    const events = createFirebaseProcessedEvents(createFakeDb());
    assert.equal(await events.markIfNew("01ABCDEF"), true);
    assert.equal(await events.markIfNew("01ABCDEF"), false);
});

test("Firebase のキーに使えない文字は書き込まない", async () => {
    const records = createFirebaseRecords(createFakeDb());
    await assert.rejects(records.markDone({ childId: "child/../x", date: "2026-12-04", taskId: "a" }));
    await assert.rejects(createFirebaseProcessedEvents(createFakeDb()).markIfNew("a.b"));
});

test("directory：LINE ユーザーIDから子どもを探し、タスクを表示順に返す", async () => {
    const db = createFakeDb({
        lineUsers: { Utest0001: "child_01" },
        children: { child_01: { name: "テストちゃん", lineUserId: "Utest0001" } },
        tasks: {
            child_01: {
                task_b: { title: "B", emoji: "🅱️", order: 2 },
                task_a: { title: "A", emoji: "🅰️", order: 1 }
            }
        }
    });
    const directory = createFirebaseDirectory(db);

    assert.deepEqual(await directory.findChild("Utest0001"), { childId: "child_01", name: "テストちゃん" });
    assert.equal(await directory.findChild("Uunknown"), null); // 登録されていない人は null
    assert.deepEqual((await directory.listTasks("child_01")).map(t => t.taskId), ["task_a", "task_b"]);
});
