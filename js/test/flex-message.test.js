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
