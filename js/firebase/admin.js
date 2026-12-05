// Firebase Admin SDK の準備（STEP 4）
//
// サーバーだけが「管理者の合鍵」（サービスアカウントの秘密鍵）で Realtime Database に接続します。
// ブラウザやアプリからは接続させません（Security Rules はすべて拒否のロックモード）。
//
// 必要な設定（環境変数）
//   FIREBASE_DATABASE_URL            Realtime Database の URL
//   秘密鍵はどちらか1つ
//   FIREBASE_SERVICE_ACCOUNT_PATH    秘密鍵ファイルの場所（ローカル用。プロジェクトの外。Git に入れない）
//   FIREBASE_SERVICE_ACCOUNT_BASE64  秘密鍵ファイルの中身を Base64 にしたもの（Vercel 用。ファイルを置けないため）

const fs = require("node:fs");
const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getDatabase } = require("firebase-admin/database");

// 秘密鍵を読み込む（Vercel では環境変数から、ローカルではファイルから）
function loadServiceAccount() {
    const base64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
    if (base64) {
        return JSON.parse(Buffer.from(base64, "base64").toString("utf8"));
    }
    const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
    if (!keyPath) {
        throw new Error("FIREBASE_SERVICE_ACCOUNT_PATH か FIREBASE_SERVICE_ACCOUNT_BASE64 を設定してください");
    }
    if (!fs.existsSync(keyPath)) {
        throw new Error("FIREBASE_SERVICE_ACCOUNT_PATH の場所に秘密鍵ファイルが見つかりません");
    }
    return JSON.parse(fs.readFileSync(keyPath, "utf8"));
}

// 何度呼んでも、接続の準備は1回だけ
function getDb() {
    if (getApps().length === 0) {
        const databaseURL = process.env.FIREBASE_DATABASE_URL;
        if (!databaseURL) throw new Error("FIREBASE_DATABASE_URL を設定してください");
        // 鍵の中身は画面やログに出さない
        initializeApp({ credential: cert(loadServiceAccount()), databaseURL });
    }
    return getDatabase();
}

module.exports = { getDb };
