// Firebase Admin SDK の準備（STEP 4）
//
// サーバーだけが「管理者の合鍵」（サービスアカウントの秘密鍵）で Realtime Database に接続します。
// ブラウザやアプリからは接続させません（Security Rules はすべて拒否のロックモード）。
//
// 必要な .env の設定
//   FIREBASE_SERVICE_ACCOUNT_PATH  秘密鍵ファイルの場所（プロジェクトの外。Git に入れない）
//   FIREBASE_DATABASE_URL          Realtime Database の URL

const fs = require("node:fs");
const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getDatabase } = require("firebase-admin/database");

// 何度呼んでも、接続の準備は1回だけ
function getDb() {
    if (getApps().length === 0) {
        const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
        const databaseURL = process.env.FIREBASE_DATABASE_URL;
        if (!keyPath || !databaseURL) {
            throw new Error("FIREBASE_SERVICE_ACCOUNT_PATH と FIREBASE_DATABASE_URL を .env に設定してください");
        }
        if (!fs.existsSync(keyPath)) {
            throw new Error("FIREBASE_SERVICE_ACCOUNT_PATH の場所に秘密鍵ファイルが見つかりません");
        }
        // 鍵の中身は画面やログに出さない
        const serviceAccount = JSON.parse(fs.readFileSync(keyPath, "utf8"));
        initializeApp({ credential: cert(serviceAccount), databaseURL });
    }
    return getDatabase();
}

module.exports = { getDb };
