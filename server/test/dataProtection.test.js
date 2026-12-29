// حماية البيانات المحفوظة: بصمات روابط المشاركة، حذف المنتهي، وRLS. تشغيلها: npm test
const { test, before, after, describe } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
require("dotenv").config({ quiet: true });
const pool = require("../db");
const migrate = require("../migrate");
const app = require("../index");
const { signSession } = require("../middleware/auth");
const { purgeExpired } = require("../cleanup");

const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");
const q = (sql, params) => pool.query(sql, params).then((r) => r.rows);

describe("stored data protection", () => {
    let server, base, user, member;
    const APP = { Origin: "https://waseemnasser.github.io" };

    before(async () => {
        await migrate();
        [user] = await q(
            `INSERT INTO users (name, email, password_hash, email_verified_at)
             VALUES ('حماية', $1, 'x', now()) RETURNING id, password_version`, [`protect-${Date.now()}@nabd.test`]);
        [member] = await q("INSERT INTO members (user_id, name) VALUES ($1, 'فرد') RETURNING id", [user.id]);
        server = app.listen(0);
        base = `http://127.0.0.1:${server.address().port}/api`;
    });
    after(async () => {
        server?.close();
        await q("DELETE FROM users WHERE id = $1", [user.id]);
        await pool.end();
    });

    test("a share link is stored only as its hash, and still opens", async () => {
        const res = await fetch(`${base}/share/${member.id}`, {
            method: "POST",
            headers: { ...APP, Authorization: `Bearer ${signSession(user)}`, "Content-Type": "application/json" },
            body: JSON.stringify({ hours: 24 }),
        });
        assert.equal(res.status, 201);
        const token = (await res.json()).url.split("/share/")[1];
        const [row] = await q("SELECT token FROM share_links WHERE member_id = $1", [member.id]);
        assert.notEqual(row.token, token, "plain token stored");
        assert.equal(row.token, sha256(token));
        assert.equal((await fetch(`${base}/share/${token}`, { headers: APP })).status, 200);
        // من قرأ القاعدة لا يفتح الصفحة بالبصمة
        assert.equal((await fetch(`${base}/share/${row.token}`, { headers: APP })).status, 404);

        // الإلغاء: رابط ثانٍ يظهر في القائمة بلا رمزه، ثم يتوقف وحده ويبقى الأول
        const mine = { ...APP, Authorization: `Bearer ${signSession(user)}`, "Content-Type": "application/json" };
        const second = await (await fetch(`${base}/share/${member.id}`, {
            method: "POST", headers: mine, body: JSON.stringify({ hours: 72 }),
        })).json();
        const list = () => fetch(`${base}/share/member/${member.id}`, { headers: mine }).then((r) => r.json());
        const links = await list();
        assert.equal(links.length, 2);
        assert.deepEqual(Object.keys(links[0]).sort(), ["created_at", "expires_at", "id"], "token exposed");
        assert.equal(links[0].id, second.id);
        assert.equal((await fetch(`${base}/share/${second.id}`, { method: "DELETE", headers: APP })).status, 401, "cancelled without login");
        assert.equal((await fetch(`${base}/share/${second.id}`, { method: "DELETE", headers: mine })).status, 200);
        assert.equal((await fetch(second.url.replace(/^.*\/share\//, `${base}/share/`), { headers: APP })).status, 404, "cancelled link still opens");
        assert.equal((await fetch(`${base}/share/${token}`, { headers: APP })).status, 200, "another link was cancelled too");
        assert.equal((await list()).length, 1);
    });

    test("old plain tokens are converted at startup and keep working", async () => {
        const old = crypto.randomBytes(16).toString("hex");
        await q("INSERT INTO share_links (member_id, user_id, token, expires_at) VALUES ($1, $2, $3, now() + interval '1 day')",
            [member.id, user.id, old]);
        await migrate();
        assert.equal((await q("SELECT 1 FROM share_links WHERE token = $1", [old])).length, 0);
        assert.equal((await fetch(`${base}/share/${old}`, { headers: APP })).status, 200);
    });

    test("cleanup removes what expired and keeps what is live", async () => {
        await q(`INSERT INTO share_links (member_id, user_id, token, expires_at)
                 VALUES ($1, $2, $3, now() - interval '1 hour')`, [member.id, user.id, sha256("expired")]);
        await q("INSERT INTO notifications (user_id, title, created_at) VALUES ($1, 'قديم', now() - interval '91 days'), ($1, 'جديد', now())", [user.id]);
        const [stale] = await q(`INSERT INTO users (name, email, password_hash, email_verified_at, created_at)
                                 VALUES ('لم يؤكد', $1, 'x', NULL, now() - interval '8 days') RETURNING id`, [`stale-${Date.now()}@nabd.test`]);
        const [fresh] = await q(`INSERT INTO users (name, email, password_hash, email_verified_at)
                                 VALUES ('جديد', $1, 'x', NULL) RETURNING id`, [`fresh-${Date.now()}@nabd.test`]);

        await purgeExpired(pool);

        assert.equal((await q("SELECT 1 FROM share_links WHERE member_id = $1 AND expires_at < now()", [member.id])).length, 0);
        assert.equal((await q("SELECT 1 FROM share_links WHERE member_id = $1", [member.id])).length, 2, "live links kept");
        assert.deepEqual((await q("SELECT title FROM notifications WHERE user_id = $1", [user.id])).map((n) => n.title), ["جديد"]);
        assert.equal((await q("SELECT 1 FROM users WHERE id = $1", [stale.id])).length, 0, "stale unverified account kept");
        assert.equal((await q("SELECT 1 FROM users WHERE id = $1", [user.id])).length, 1, "verified account removed");
        assert.equal((await q("SELECT 1 FROM users WHERE id = $1", [fresh.id])).length, 1, "new unverified account removed");
        await q("DELETE FROM users WHERE id = $1", [fresh.id]);
    });

    test("every table in public has Row Level Security after startup", async () => {
        const open = await q(`SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                               WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity`);
        assert.deepEqual(open.map((r) => r.relname), []);
    });
});
