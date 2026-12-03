const token = process.env.LINE_TOKEN;

// ② 送信先のユーザーID
const userId = process.env.LINE_USER_ID;

// ③ APIのURL
const url = "https://api.line.me/v2/bot/message/push";

const message = {
    to: userId,
    messages: [
        {
            type: "text",
            text: "今日も一日やるで！やるっきゃ内閣！"
        }
    ]
};

// ⑤ POST通信
fetch(url, {
    method: "POST",
    headers: {
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json"
    },
    body: JSON.stringify(message)
})
.then(response => {
    console.log(response.status);
    return response.json();
})
.then(data => {
    console.log(data);
});