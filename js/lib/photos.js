// 写真が届いた記録（メモリ版。自動テスト・--memory 用）
// Firebase 版は js/firebase/store.js の createFirebasePhotos（add の使い方は同じ）。
// 写真そのものは保存しません。保護者は LINE 公式アカウントのチャット画面で写真を見ます。

function createPhotos() {
    const store = new Map(); // "childId/date" → Map(messageId → 届いた時刻)

    return {
        // 初めての写真なら記録して true、同じ写真がもう記録済みなら false
        async add({ childId, date, messageId, at = new Date().toISOString() }) {
            const key = `${childId}/${date}`;
            if (!store.has(key)) store.set(key, new Map());
            const day = store.get(key);
            if (day.has(messageId)) return false;
            day.set(messageId, at);
            return true;
        },

        // その日に届いた写真の数（テストで使う）
        async count({ childId, date }) {
            return store.get(`${childId}/${date}`)?.size ?? 0;
        }
    };
}

module.exports = { createPhotos };
