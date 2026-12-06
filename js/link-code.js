// LINE を登録するための「使い捨ての合言葉」を作るスクリプト
//
// 使い方
//   node --env-file=.env js/link-code.js --child=child_01   → 子ども用（その子の LINE に毎朝のタスクが届くようになる）
//   node --env-file=.env js/link-code.js --guardian         → 保護者用（「ようす」で達成率を見られるようになる）
//
// 表示された合言葉を、登録したい LINE から Bot のトークに送ります（例：「とうろく 123456」）。
// 合言葉は30分だけ有効で、1回使うと消えます。LINE のユーザーIDを見たり書き写したりする必要はありません。

const { getDb } = require("./firebase/admin");
const { createFirebaseLinks } = require("./firebase/store");

function option(name) {
    const arg = process.argv.find(a => a.startsWith(`--${name}=`));
    return arg ? arg.slice(name.length + 3).trim() : undefined;
}

const guardian = process.argv.includes("--guardian");
const childId = option("child");
const TTL_MINUTES = 30;

async function main() {
    if (guardian === Boolean(childId)) {
        throw new Error("--child=child_01（子ども用）か --guardian（保護者用）のどちらか1つを指定してください");
    }
    const db = getDb();
    if (childId) {
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(childId)) throw new Error("--child は英数字・_・- で指定してください");
        const child = (await db.ref(`children/${childId}`).once("value")).val();
        if (!child) throw new Error(`${childId} はまだ登録されていません（先に firebase-setup.js で名前とタスクを登録してください）`);
    }

    const { code, expiresAt } = await createFirebaseLinks(db).createCode({
        role: guardian ? "guardian" : "child",
        childId: childId ?? null,
        ttlMinutes: TTL_MINUTES
    });
    const until = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" }).format(new Date(expiresAt));

    console.log(`\n${guardian ? "保護者用" : `子ども用（${childId}）`}の合言葉：\n`);
    console.log(`    とうろく ${code}\n`);
    console.log(`登録したい LINE から、Bot のトークにこの合言葉を送ってください。`);
    console.log(`${until} まで有効・1回だけ使えます。`);
}

main()
    .catch(error => {
        console.error("❌", error.message);
        process.exitCode = 1;
    })
    .finally(() => process.exit());
