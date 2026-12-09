// 子どもごとのタスクファイルの選び方のテスト（一時フォルダに仮のファイルを作って確かめる）
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { loadTasks } = require("../data/load-tasks");

function makeDir(files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "load-tasks-"));
    for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), content);
    return dir;
}
const exportTasks = (key, title) => `module.exports = { ${key}: [{ taskId: "t1", title: "${title}" }] };`;

test("その子専用のファイルがあれば、それを使う", () => {
    const dir = makeDir({
        "tasks.child_02.local.js": exportTasks("tasks", "専用"),
        "tasks.local.js": exportTasks("tasks", "共通"),
        "sample-tasks.js": exportTasks("sampleTasks", "サンプル")
    });
    const result = loadTasks("child_02", dir);
    assert.strictEqual(result.tasks[0].title, "専用");
    assert.match(result.source, /tasks\.child_02\.local\.js/);
});

test("専用のファイルがない子は、共通の tasks.local.js を使う", () => {
    const dir = makeDir({
        "tasks.child_02.local.js": exportTasks("tasks", "専用"),
        "tasks.local.js": exportTasks("tasks", "共通"),
        "sample-tasks.js": exportTasks("sampleTasks", "サンプル")
    });
    assert.strictEqual(loadTasks("child_01", dir).tasks[0].title, "共通");
});

test("どちらもなければ、サンプルを使う", () => {
    const dir = makeDir({ "sample-tasks.js": exportTasks("sampleTasks", "サンプル") });
    assert.strictEqual(loadTasks("child_01", dir).tasks[0].title, "サンプル");
});

test("子どものIDに「../」などは使えない", () => {
    const dir = makeDir({ "sample-tasks.js": exportTasks("sampleTasks", "サンプル") });
    assert.throws(() => loadTasks("../secret", dir));
});

test("tasks の一覧が書かれていないファイルはエラーにする", () => {
    const dir = makeDir({ "tasks.child_03.local.js": "module.exports = { task: [] };" });
    assert.throws(() => loadTasks("child_03", dir), /tasks の一覧がありません/);
});
