// 処理済みイベントの記録（重複処理の防止）
//
// LINE は通信エラーなどで同じ Webhook を再送することがあります。
// イベントごとに付いている webhookEventId を覚えておき、2回目以降は無視します。
//
// STEP 2 ではサーバーのメモリに覚えるだけなので、サーバーを再起動すると忘れます。
// STEP 4 で Firebase に保存する方式に差し替えます（使い方 markIfNew は同じ）。

function createProcessedEvents({ maxSize = 1000 } = {}) {
    const seen = new Set();

    return {
        // 初めてのイベントなら記録して true、処理済みなら false
        async markIfNew(eventId) {
            if (seen.has(eventId)) return false;
            seen.add(eventId);

            // メモリを使いすぎないよう、古いものから捨てる
            if (seen.size > maxSize) {
                seen.delete(seen.values().next().value);
            }
            return true;
        }
    };
}

module.exports = { createProcessedEvents };
