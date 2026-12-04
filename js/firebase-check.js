// STEP 4：Firebase に接続できるかの確認（読み取りだけ。データは書き込みません）
// 実行：node --env-file=.env js/firebase-check.js

const { getDb } = require("./firebase/admin");

async function main() {
    const db = getDb();
    // サーバーとの時刻のずれを読むだけの、中身に影響しない読み取り
    const offset = (await db.ref(".info/serverTimeOffset").once("value")).val();
    // データベースの一番上にデータがあるか（中身は表示しない）
    const root = await db.ref("/").once("value");
    console.log("✅ Firebase に接続できました");
    console.log(`   サーバーとの時刻のずれ: ${offset} ミリ秒`);
    console.log(`   データ: ${root.exists() ? "あり" : "まだ空っぽ"}`);
}

main()
    .catch(error => {
        console.error("❌ 接続できませんでした:", error.message);
        process.exitCode = 1;
    })
    .finally(() => process.exit());
