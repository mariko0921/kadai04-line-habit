// Flex Message の組み立てのテスト（通信なし）

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildTodayTasksMessage } = require("../lib/flex-message");

function texts(message) {
    return message.contents.body.contents.at(-1).contents.map(row => row.text ?? row.contents?.[0]?.text);
}

test("分類が変わるところに見出しが入る", () => {
    const message = buildTodayTasksMessage({
        child: { name: "テストちゃん" },
        tasks: [
            { taskId: "a", category: "生活", emoji: "⏰", title: "起きる", done: false },
            { taskId: "b", category: "生活", emoji: "🛏️", title: "ベッド", done: true },
            { taskId: "c", category: "勉強", emoji: "✏️", title: "漢字", done: false }
        ],
        dateKey: "2026-12-04",
        dateLabel: "12月4日(金)"
    });
    assert.deepEqual(texts(message), ["＜生活＞", "⏰ 起きる", "🛏️ ベッド", "＜勉強＞", "✏️ 漢字"]);
    assert.equal(message.altText, "テストちゃんの今日のタスク（1/3 できた）");
});

test("分類がなければ見出しは入らない", () => {
    const message = buildTodayTasksMessage({
        child: { name: "テストくん" },
        tasks: [{ taskId: "a", emoji: "⏰", title: "起きる", done: false }],
        dateKey: "2026-12-04",
        dateLabel: "12月4日(金)"
    });
    assert.deepEqual(texts(message), ["⏰ 起きる"]);
});

test("受験日までのカウントダウン：前日まで・当日・過ぎた後", () => {
    const { buildTodayTasksMessage } = require("../lib/flex-message");
    const { LABELS } = require("../config/theme");
    const footer = dateKey => JSON.stringify(buildTodayTasksMessage({
        child: { name: "はなこちゃん", examDate: "2027-03-01" },
        tasks: [{ taskId: "a", emoji: "📚", title: "宿題", done: false }],
        dateKey,
        dateLabel: "x"
    }).contents.footer);
    assert.ok(footer("2026-12-07").includes(LABELS.countdown.days(84)));
    assert.ok(footer("2026-12-07").includes(LABELS.countdown.message));
    assert.ok(footer("2027-02-28").includes(LABELS.countdown.days(1)));
    assert.ok(footer("2027-03-01").includes(LABELS.countdown.examDay));
    assert.ok(!footer("2027-03-02").includes("本番"));
    // 受験日が登録されていなければ出さない
    const none = JSON.stringify(buildTodayTasksMessage({ child: { name: "x" }, tasks: [], dateKey: "2026-12-07", dateLabel: "x" }));
    assert.ok(!none.includes("本番"));
});
