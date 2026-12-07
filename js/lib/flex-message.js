// 「今日のタスク」Flex Message を組み立てる
// LINEに送るJSON（メッセージの設計図）を作るだけで、送信はしません。
// 色や文言は ../config/theme.js、タスク内容は ../data/ で変更できます。

const { calcProgress } = require("./progress");
const { COLORS, LABELS, CHEER_MESSAGES } = require("../config/theme");
const { daysUntil } = require("./date");

// 達成率に合わせた、前向きなひとこと
function cheerMessage(rate) {
    return CHEER_MESSAGES.find(m => rate >= m.minRate).text;
}

// postback の data（ボタンが押されたときにWebhookへ届く文字列）
// 例: "action=done&taskId=task_teeth&date=2026-12-04"
function buildPostbackData(taskId, dateKey) {
    return new URLSearchParams({ action: "done", taskId, date: dateKey }).toString();
}

// 達成率のバー
function progressBar(rate) {
    const bar = {
        type: "box",
        layout: "vertical",
        backgroundColor: COLORS.gray,
        height: "8px",
        cornerRadius: "4px",
        margin: "sm",
        contents: [
            {
                type: "box",
                layout: "vertical",
                backgroundColor: COLORS.main,
                width: `${rate}%`,
                height: "8px",
                cornerRadius: "4px",
                contents: [{ type: "filler" }]
            }
        ]
    };
    return bar;
}

// タスク1行分（未完了なら「できた！」ボタン、完了なら ✅ 表示）
function taskRow(task, dateKey) {
    const right = task.done
        ? {
            type: "text",
            text: LABELS.doneMark,
            size: "sm",
            color: COLORS.main,
            weight: "bold",
            align: "end",
            gravity: "center",
            flex: 2
        }
        : {
            type: "button",
            style: "primary",
            color: COLORS.main,
            height: "sm",
            flex: 2,
            action: {
                type: "postback",
                label: LABELS.button,
                data: buildPostbackData(task.taskId, dateKey),
                displayText: LABELS.displayText(task.title)
            }
        };

    return {
        type: "box",
        layout: "horizontal",
        spacing: "md",
        paddingTop: "sm",
        paddingBottom: "sm",
        contents: [
            {
                type: "text",
                text: `${task.emoji} ${task.title}${task.photo ? ` ${LABELS.photoMark}` : ""}`,
                size: "md",
                color: task.done ? COLORS.subText : COLORS.text,
                decoration: task.done ? "line-through" : "none",
                gravity: "center",
                wrap: true,
                flex: 4
            },
            right
        ]
    };
}

// 分類の見出し（「生活」「勉強」など）
function categoryHeader(category, isFirst) {
    return {
        type: "text",
        text: LABELS.category(category),
        size: "sm",
        weight: "bold",
        color: COLORS.main,
        margin: isFirst ? "none" : "lg"
    };
}

// タスクの行を並べる。分類が変わるところに見出しを入れる（分類がなければ見出しなし）
function taskRows(tasks, dateKey) {
    const rows = [];
    let current;
    for (const task of tasks) {
        if (task.category && task.category !== current) {
            rows.push(categoryHeader(task.category, rows.length === 0));
            current = task.category;
        }
        rows.push(taskRow(task, dateKey));
    }
    return rows;
}

// 受験日までのカウントダウン（受験日が未登録・過ぎた後は何も出さない）
function countdownRows(examDate, dateKey) {
    if (!examDate) return [];
    const days = daysUntil(dateKey, examDate);
    if (days < 0) return [];
    const C = LABELS.countdown;
    const rows = [
        { type: "separator", margin: "md" },
        {
            type: "text",
            text: days === 0 ? C.examDay : C.days(days),
            size: "md",
            weight: "bold",
            color: COLORS.main,
            align: "center",
            margin: "md",
            wrap: true
        }
    ];
    if (days > 0) {
        rows.push({ type: "text", text: C.message, size: "xs", color: COLORS.subText, align: "center", margin: "sm", wrap: true });
    }
    return rows;
}

// Flex Message 全体
// child: { name, examDate? }, tasks: [{ taskId, category, emoji, title, done }], dateKey: "2026-12-04", dateLabel: "12月4日(木)"
function buildTodayTasksMessage({ child, tasks, dateKey, dateLabel }) {
    const { total, done, rate } = calcProgress(tasks);

    return {
        type: "flex",
        // 通知やトーク一覧に表示される文字（Flexを表示できない環境でも使われる）
        altText: LABELS.altText(child.name, done, total),
        contents: {
            type: "bubble",
            header: {
                type: "box",
                layout: "vertical",
                backgroundColor: COLORS.light,
                contents: [
                    { type: "text", text: dateLabel, size: "xs", color: COLORS.subText },
                    {
                        type: "text",
                        text: LABELS.title(child.name),
                        size: "lg",
                        weight: "bold",
                        color: COLORS.text,
                        wrap: true
                    }
                ]
            },
            body: {
                type: "box",
                layout: "vertical",
                contents: [
                    {
                        type: "box",
                        layout: "horizontal",
                        contents: [
                            { type: "text", text: LABELS.progress, size: "sm", color: COLORS.subText },
                            {
                                type: "text",
                                text: `${rate}%（${done}/${total}）`,
                                size: "sm",
                                weight: "bold",
                                color: COLORS.main,
                                align: "end"
                            }
                        ]
                    },
                    progressBar(rate),
                    { type: "separator", margin: "lg" },
                    {
                        type: "box",
                        layout: "vertical",
                        margin: "md",
                        contents: taskRows(tasks, dateKey)
                    }
                ]
            },
            footer: {
                type: "box",
                layout: "vertical",
                contents: [
                    {
                        type: "text",
                        text: cheerMessage(rate),
                        size: "sm",
                        color: COLORS.text,
                        align: "center",
                        wrap: true
                    },
                    ...countdownRows(child.examDate, dateKey)
                ]
            }
        }
    };
}

module.exports = { buildTodayTasksMessage, buildPostbackData, cheerMessage };
