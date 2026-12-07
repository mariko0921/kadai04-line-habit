// 日本時間（Asia/Tokyo）の日付を扱う関数
// サーバーがどこの国にあっても、日本の「今日」を基準にするために使います。

const TIME_ZONE = "Asia/Tokyo";

// "2026-12-04" の形式（データの保存やpostbackで使う）
function todayKey(date = new Date()) {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).format(date);
}

// "12月4日(木)" の形式（画面表示で使う）
function todayLabel(date = new Date()) {
    return new Intl.DateTimeFormat("ja-JP", {
        timeZone: TIME_ZONE,
        month: "long",
        day: "numeric",
        weekday: "short"
    }).format(date);
}

// "2026-12-04" の n 日後（マイナスなら n 日前）を "YYYY-MM-DD" で返す
function addDays(dateKey, days) {
    const date = new Date(`${dateKey}T00:00:00Z`); // 日付だけを扱うので UTC で計算（ずれない）
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

// 日本時間の「きのう」
function yesterdayKey(date = new Date()) {
    return addDays(todayKey(date), -1);
}

// "2026-12-07" から "2027-03-01" まであと何日か（同じ日なら 0、過ぎていればマイナス）
function daysUntil(fromKey, toKey) {
    const from = Date.parse(`${fromKey}T00:00:00Z`);
    const to = Date.parse(`${toKey}T00:00:00Z`);
    return Math.round((to - from) / (24 * 60 * 60 * 1000));
}

module.exports = { todayKey, todayLabel, addDays, yesterdayKey, daysUntil };
