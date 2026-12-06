// 文字のメッセージを処理する
//
//   「とうろく 123456」などの合言葉 → LINE アカウントを登録する（子ども・保護者）
//   「ようす」（保護者だけ）       → 子どもの今日・昨日の達成率を返信する
//   それ以外                       → 何もしない（保護者が LINE 公式アカウントのチャット画面で見る）
//
// 返信は reply なので無料（月の無料通数を使わない）。

const { LABELS } = require("../config/theme");
const { todayKey } = require("../lib/date");
const { buildStatusText } = require("../lib/status");

const MAX_FAILURES_PER_DAY = 5; // 合言葉を1日に間違えてよい回数（総当たり防止）

// 全角の数字やスペースをそろえる（「とうろく　１２３４５６」も受け付ける）
function normalize(text) {
    return (text ?? "").normalize("NFKC").replace(/\s+/g, "");
}

// 「とうろく123456」「登録 123456」「123456」→ "123456"、それ以外は null
function parseLinkCode(text) {
    const match = normalize(text).match(/^(?:とうろく|登録)?(\d{6})$/);
    return match ? match[1] : null;
}

function maskUserId(userId) {
    return userId ? userId.slice(0, 5) + "…" : "(なし)";
}

async function handleLinkCode(event, code, { reply, links, listChildren, now }) {
    const lineUserId = event.source.userId;
    const current = now();
    const date = todayKey(current);

    if ((await links.failureCount({ lineUserId, date })) >= MAX_FAILURES_PER_DAY) {
        console.warn(`[webhook] 合言葉の間違いが多いため受け付けません: ${maskUserId(lineUserId)}`);
        return { status: "too-many-failures" };
    }

    const found = await links.consumeCode(code, current);
    if (!found) {
        await links.recordFailure({ lineUserId, date });
        console.warn(`[webhook] 合言葉が正しくありません: ${maskUserId(lineUserId)}`);
        await reply(event.replyToken, [{ type: "text", text: LABELS.link.invalid }]);
        return { status: "invalid-code" };
    }

    if (found.role === "guardian") {
        await links.addGuardian({ lineUserId, at: current.toISOString() });
        console.log(`[webhook] 保護者を登録しました: ${maskUserId(lineUserId)}`);
        await reply(event.replyToken, [{ type: "text", text: LABELS.link.guardian }]);
        return { status: "linked-guardian" };
    }

    await links.linkChild({ childId: found.childId, lineUserId });
    const child = (await listChildren()).find(c => c.childId === found.childId);
    console.log(`[webhook] 子どもの LINE を登録しました: ${found.childId} ← ${maskUserId(lineUserId)}`);
    await reply(event.replyToken, [{ type: "text", text: LABELS.link.child(child?.name ?? "") }]);
    return { status: "linked-child", childId: found.childId };
}

async function handleTextMessage(event, deps) {
    const { reply, links, now } = deps;
    // 1対1のトークだけ扱う。登録の仕組み（links）がないとき（テスト・メモリ版）は何もしない
    if (event.source?.type !== "user" || !event.source.userId || !links) return { status: "ignored" };

    const code = parseLinkCode(event.message.text);
    if (code) return handleLinkCode(event, code, deps);

    if (LABELS.status.keywords.includes(normalize(event.message.text))) {
        if (!(await links.isGuardian(event.source.userId))) return { status: "ignored" };
        const text = await buildStatusText({ ...deps, now: now() });
        await reply(event.replyToken, [{ type: "text", text }]);
        return { status: "status-sent" };
    }

    return { status: "ignored" };
}

module.exports = { handleTextMessage, parseLinkCode };
