// ① トークンを取得
const token = process.env.LINE_TOKEN;

// ② ユーザーIDを指定
const userId = process.env.LINE_USER_ID;

// ③ APIのURLを指定
const url = "https://api.line.me/v2/bot/profile/" + userId;

// ④ GET通信
fetch(url, {
    method: "GET",
    headers: {
        "Authorization": "Bearer " + token
    }
})
.then(response => response.json())
.then(data => {
    console.log(data);
});