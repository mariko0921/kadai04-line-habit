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
    // タスク一覧の一番下に出す、受験日までのカウントダウン（受験日は DB の children/{childId}/examDate）
    countdown: {
        days: days => `📅 本番受験日まで あと ${days}日`,
        message: "一日一日の積み重ねが力になるよ🌸",
        examDay: "🌸 今日は本番！いってらっしゃい"
        // 受験日を過ぎたら表示しない
    },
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
    },
    // 合言葉で LINE を登録したときの返信
    link: {
        child: name => `${name}の登録ができたよ！明日の朝から、今日のタスクが届くよ🌱`,
        guardian: "保護者として登録しました。「ようす」と送ると、今日の達成率を確認できます。",
        invalid: "合言葉が違うか、期限が切れているみたい。おうちの人にもう一度確認してね🙏"
    },
    // 保護者が「ようす」と送ったときの返信
    status: {
        keywords: ["ようす", "様子"],
        title: dateLabel => `📊 ${dateLabel}のようす`,
        childHeader: name => `＜${name}＞`,
        done: "✅",
        notDone: "⬜",
        photos: count => `📷 今日届いた写真：${count}枚（チャット画面で見られます）`,
        noChildren: "登録されている子どもがいません"
    }
};

// 「できた！」への返信のしかた
const REPLY_OPTIONS = {
    // true：返信に最新のタスク一覧（できたものは取り消し線と ✅）も付ける。
    //       一度送ったメッセージは書き換えられないため、新しい一覧を送ってトークの一番下に見えるようにする（返信なので無料）
    // false：文字の返信だけ（トークを短くしたいとき）
    withTaskList: true
};

// 達成率（minRate 以上）に合わせた前向きなひとこと。上から順に判定します。
const CHEER_MESSAGES = [
    { minRate: 100, text: "全部できたね！すごい！🎉" },
    { minRate: 50, text: "半分こえたよ！いい感じ✨" },
    { minRate: 1, text: "いいスタート！自分のペースでね😊" },
    { minRate: 0, text: "今日もできることからやってみよう🌱" }
];

module.exports = { COLORS, LABELS, CHEER_MESSAGES, REPLY_OPTIONS };
