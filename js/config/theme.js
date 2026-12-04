// Flex Message の見た目・文言の設定
// デザインや声かけを変えたいときは、このファイルだけを編集すればOKです。

const COLORS = {
    main: "#2BAE66",      // メインの緑（ボタン・達成率バー）
    light: "#E8F7EF",     // 薄い緑（ヘッダー背景）
    gray: "#DDDDDD",      // 達成率バーの背景
    text: "#333333",
    subText: "#888888"
};

const LABELS = {
    title: name => `${name}さんの きょうのタスク`,
    altText: (name, done, total) => `${name}さんの きょうのタスク（${done}/${total} できた）`,
    progress: "たっせいりつ",
    button: "できた！",
    doneMark: "✅ できた",
    displayText: title => `「${title}」できた！`,
    // 「できた！」ボタンを受け取ったときの返信（STEP 3）
    reply: {
        recorded: task => `${task.emoji}「${task.title}」できたね！うけとったよ✨`,
        recordedYesterday: task => `${task.emoji}きのうの「${task.title}」も きろくしたよ👍`,
        alreadyDone: task => `${task.emoji}「${task.title}」は もう きろくしてあるよ👍`,
        progress: (dayName, done, total, rate) => `${dayName}の たっせいりつ：${done}/${total}（${rate}%）`,
        dayNames: { today: "きょう", yesterday: "きのう" },
        // きのうより前・未来の日付のボタン（記録はしない）
        outOfRange: "このボタンは すこし まえの ものみたい。きょうのタスクを みてみよう🌱"
    }
};

// 達成率（minRate 以上）に合わせた前向きなひとこと。上から順に判定します。
const CHEER_MESSAGES = [
    { minRate: 100, text: "ぜんぶできたね！すごい！🎉" },
    { minRate: 50, text: "はんぶん こえたよ！いいかんじ✨" },
    { minRate: 1, text: "いいスタート！じぶんのペースでね😊" },
    { minRate: 0, text: "きょうも できることから やってみよう🌱" }
];

module.exports = { COLORS, LABELS, CHEER_MESSAGES };
