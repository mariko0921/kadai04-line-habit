// Firebase Realtime Database 版のデータ置き場（STEP 4）
//
// メモリ版（js/lib/records.js・js/lib/processed-events.js）と「使い方が同じ」なので、
// handle-event.js は中身が Firebase かメモリかを気にせずに使えます。
//
// データの形
//   children/{childId}                 { name, lineUserId }       name は呼び方まで含める
//   lineUsers/{lineUserId}             childId                    LINE ユーザーID → 子ども の早見表
//   tasks/{childId}/{taskId}           { title, emoji, order }
//   records/{childId}/{date}/{taskId}  { doneAt }                 完了時刻（1タスク1件だけ）
//   processedEvents/{webhookEventId}   { at }                     処理済みイベント（重複防止）

// Firebase のキーに使えない文字（. # $ [ ] /）が入っていないか
const SAFE_KEY = /^[A-Za-z0-9_-]{1,128}$/;

function assertSafeKey(value, label) {
    if (!SAFE_KEY.test(value)) throw new Error(`${label} の形式が正しくありません`);
}

// 「まだ無ければ書き込む」をトランザクションで行う（同時に押されても1件だけになる）
async function createIfAbsent(ref, value) {
    const result = await ref.transaction(current => (current === null ? value : undefined));
    return result.committed;
}

function createFirebaseRecords(db) {
    return {
        async markDone({ childId, date, taskId, doneAt = new Date().toISOString() }) {
            [childId, date, taskId].forEach(v => assertSafeKey(v, "記録のキー"));
            return createIfAbsent(db.ref(`records/${childId}/${date}/${taskId}`), { doneAt });
        },
        async getDoneTaskIds({ childId, date }) {
            [childId, date].forEach(v => assertSafeKey(v, "記録のキー"));
            const snapshot = await db.ref(`records/${childId}/${date}`).once("value");
            return new Set(Object.keys(snapshot.val() ?? {}));
        }
    };
}

function createFirebaseProcessedEvents(db) {
    return {
        async markIfNew(eventId) {
            assertSafeKey(eventId, "webhookEventId");
            return createIfAbsent(db.ref(`processedEvents/${eventId}`), { at: new Date().toISOString() });
        }
    };
}

function createFirebaseDirectory(db) {
    return {
        // LINE ユーザーIDから、登録済みの子どもを探す（登録されていなければ null → 何もしない）
        async findChild(lineUserId) {
            if (!SAFE_KEY.test(lineUserId ?? "")) return null;
            const childId = (await db.ref(`lineUsers/${lineUserId}`).once("value")).val();
            if (!childId) return null;
            const child = (await db.ref(`children/${childId}`).once("value")).val();
            return child ? { childId, name: child.name } : null;
        },
        // その子のタスクを表示順に並べて返す
        async listTasks(childId) {
            assertSafeKey(childId, "childId");
            const tasks = (await db.ref(`tasks/${childId}`).once("value")).val() ?? {};
            return Object.entries(tasks)
                .map(([taskId, task]) => ({ taskId, ...task }))
                .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        }
    };
}

module.exports = { createFirebaseRecords, createFirebaseProcessedEvents, createFirebaseDirectory };
