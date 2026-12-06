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
    // name には呼び方まで含める（例：「はなこちゃん」「たろうくん」）
    title: name => `${name}の今日のタスク`,
    altText: (name, done, total) => `${name}の今日のタスク（${done}/${total} できた）`,
    progress: "達成率",
    category: name => `＜${name}＞`,
    button: "できた！",
    doneMark: "✅ できた",
    displayText: title => `「${title}」できた！`,
    photoMark: "📷", // 写真で報告するタスクの印（タスク名の後ろに付く）
    // 「できた！」ボタンを受け取ったときの返信（STEP 3）
    reply: {
        recorded: task => `${task.emoji}「${task.title}」できたね！受け取ったよ✨`,
        recordedYesterday: task => `${task.emoji}昨日の「${task.title}」も記録したよ👍`,
        alreadyDone: task => `${task.emoji}「${task.title}」はもう記録してあるよ👍`,
        progress: (dayName, done, total, rate) => `${dayName}の達成率：${done}/${total}（${rate}%）`,
        dayNames: { today: "今日", yesterday: "昨日" },
        // きのうより前・未来の日付のボタン（記録はしない）
        outOfRange: "このボタンは少し前のものみたい。今日のタスクを見てみよう🌱",
        // 写真で報告するタスク（photo: true）を記録したときに添える一言
        photoRequest: "📷よかったら、このトークに写真も送ってね",
        // 写真が届いたときの返信
        photoReceived: "📷写真受け取ったよ！ありがとう✨"
    }
};

// 達成率（minRate 以上）に合わせた前向きなひとこと。上から順に判定します。
const CHEER_MESSAGES = [
    { minRate: 100, text: "全部できたね！すごい！🎉" },
    { minRate: 50, text: "半分こえたよ！いい感じ✨" },
    { minRate: 1, text: "いいスタート！自分のペースでね😊" },
    { minRate: 0, text: "今日もできることからやってみよう🌱" }
];

module.exports = { COLORS, LABELS, CHEER_MESSAGES };
