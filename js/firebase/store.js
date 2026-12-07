// Firebase Realtime Database 版のデータ置き場（STEP 4）
//
// メモリ版（js/lib/records.js・js/lib/processed-events.js）と「使い方が同じ」なので、
// handle-event.js は中身が Firebase かメモリかを気にせずに使えます。
//
// データの形
//   children/{childId}                 { name, lineUserId, examDate }  name は呼び方まで含める。examDate は受験日（カウントダウン用・省略可）
//   lineUsers/{lineUserId}             childId                    LINE ユーザーID → 子ども の早見表
//   tasks/{childId}/{taskId}           { title, emoji, category, photo, order }  photo: true は写真で報告するタスク
//   records/{childId}/{date}/{taskId}  { doneAt }                 完了時刻（1タスク1件だけ）
//   processedEvents/{webhookEventId}   { at }                     処理済みイベント（重複防止）
//   notifications/{childId}/{date}/{kind}  { at }                 送った通知（同じ日に2回送らない）
//   photos/{childId}/{date}/{messageId}    { at }                 写真が届いた記録（写真そのものは保存しない）
//   linkCodes/{code}                   { role, childId, expiresAt }  LINE 登録用の使い捨て合言葉（使うと消える）
//   guardians/{lineUserId}             { at }                     「ようす」を見られる保護者
//   linkFailures/{lineUserId}/{date}   回数                       合言葉を間違えた回数（総当たり防止）

// Firebase のキーに使えない文字（. # $ [ ] /）が入っていないか
const crypto = require("node:crypto");

const SAFE_KEY = /^[A-Za-z0-9_-]{1,128}$/;
const CODE_PATTERN = /^\d{6}$/;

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

function createFirebaseNotifications(db) {
    return {
        // その日その種類の通知がまだなら記録して true、送信済みなら false
        async markIfNew({ childId, date, kind }) {
            [childId, date, kind].forEach(v => assertSafeKey(v, "通知のキー"));
            return createIfAbsent(db.ref(`notifications/${childId}/${date}/${kind}`), { at: new Date().toISOString() });
        },
        // 送信に失敗したときは記録を消して、次の機会に送れるようにする
        async unmark({ childId, date, kind }) {
            await db.ref(`notifications/${childId}/${date}/${kind}`).remove();
        }
    };
}

// 写真が届いた記録。写真そのものは保存せず、保護者は LINE 公式アカウントのチャット画面で見る
function createFirebasePhotos(db) {
    return {
        async add({ childId, date, messageId, at = new Date().toISOString() }) {
            [childId, date, messageId].forEach(v => assertSafeKey(v, "写真のキー"));
            return createIfAbsent(db.ref(`photos/${childId}/${date}/${messageId}`), { at });
        },
        // その日に届いた写真の数（保護者の「ようす」で使う）
        async count({ childId, date }) {
            [childId, date].forEach(v => assertSafeKey(v, "写真のキー"));
            const snapshot = await db.ref(`photos/${childId}/${date}`).once("value");
            return Object.keys(snapshot.val() ?? {}).length;
        }
    };
}

// 合言葉で LINE アカウントを登録する仕組み
//   子ども：合言葉を送った LINE を childId に紐づける（前の LINE の紐づけは外す）
//   保護者：合言葉を送った LINE を guardians に登録する（「ようす」が見られる）
function createFirebaseLinks(db) {
    return {
        // 6桁の合言葉を作って保存する（ttlMinutes 分だけ有効）
        async createCode({ role, childId = null, ttlMinutes = 30, now = new Date() }) {
            const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000).toISOString();
            for (let i = 0; i < 5; i++) {
                const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
                if (await createIfAbsent(db.ref(`linkCodes/${code}`), { role, childId, expiresAt })) {
                    return { code, expiresAt };
                }
            }
            throw new Error("合言葉を作れませんでした。もう一度実行してください");
        },
        // 合言葉を使う：正しく期限内なら { role, childId }、それ以外は null。使った合言葉は消える
        async consumeCode(code, now = new Date()) {
            if (!CODE_PATTERN.test(code)) return null;
            let found = null;
            const result = await db.ref(`linkCodes/${code}`).transaction(current => {
                found = current;
                return null; // 読んだら消す（同時に2人が送っても、使えるのは1人だけ）
            });
            if (!result.committed || !found) return null;
            if (new Date(found.expiresAt) <= now) return null;
            return { role: found.role, childId: found.childId ?? null };
        },
        async linkChild({ childId, lineUserId }) {
            [childId, lineUserId].forEach(v => assertSafeKey(v, "登録のキー"));
            const previousUser = (await db.ref(`children/${childId}/lineUserId`).once("value")).val();
            const previousChild = (await db.ref(`lineUsers/${lineUserId}`).once("value")).val();
            const updates = {
                [`children/${childId}/lineUserId`]: lineUserId,
                [`lineUsers/${lineUserId}`]: childId
            };
            if (previousUser && previousUser !== lineUserId) updates[`lineUsers/${previousUser}`] = null;
            if (previousChild && previousChild !== childId) updates[`children/${previousChild}/lineUserId`] = null;
            await db.ref().update(updates);
        },
        async addGuardian({ lineUserId, at = new Date().toISOString() }) {
            assertSafeKey(lineUserId, "登録のキー");
            await db.ref(`guardians/${lineUserId}`).set({ at });
        },
        async isGuardian(lineUserId) {
            if (!SAFE_KEY.test(lineUserId ?? "")) return false;
            return (await db.ref(`guardians/${lineUserId}`).once("value")).val() !== null;
        },
        // 合言葉を間違えた回数（その日の分）
        async failureCount({ lineUserId, date }) {
            [lineUserId, date].forEach(v => assertSafeKey(v, "登録のキー"));
            return (await db.ref(`linkFailures/${lineUserId}/${date}`).once("value")).val() ?? 0;
        },
        async recordFailure({ lineUserId, date }) {
            [lineUserId, date].forEach(v => assertSafeKey(v, "登録のキー"));
            await db.ref(`linkFailures/${lineUserId}/${date}`).transaction(current => (current ?? 0) + 1);
        }
    };
}

function createFirebaseDirectory(db) {
    return {
        // 登録されている子ども全員（毎朝の送信で使う）
        async listChildren() {
            const children = (await db.ref("children").once("value")).val() ?? {};
            return Object.entries(children).map(([childId, child]) => ({ childId, ...child }));
        },
        // LINE ユーザーIDから、登録済みの子どもを探す（登録されていなければ null → 何もしない）
        async findChild(lineUserId) {
            if (!SAFE_KEY.test(lineUserId ?? "")) return null;
            const childId = (await db.ref(`lineUsers/${lineUserId}`).once("value")).val();
            if (!childId) return null;
            const child = (await db.ref(`children/${childId}`).once("value")).val();
            if (!child) return null;
            return { childId, name: child.name, ...(child.examDate ? { examDate: child.examDate } : {}) };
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

// Webhook・毎朝の送信で使う「データ置き場」一式
function createFirebaseStores(db) {
    const directory = createFirebaseDirectory(db);
    return {
        records: createFirebaseRecords(db),
        processedEvents: createFirebaseProcessedEvents(db),
        notifications: createFirebaseNotifications(db),
        photos: createFirebasePhotos(db),
        links: createFirebaseLinks(db),
        findChild: directory.findChild,
        listTasks: directory.listTasks,
        listChildren: directory.listChildren
    };
}

module.exports = {
    createFirebaseRecords,
    createFirebaseProcessedEvents,
    createFirebaseNotifications,
    createFirebasePhotos,
    createFirebaseLinks,
    createFirebaseDirectory,
    createFirebaseStores
};
