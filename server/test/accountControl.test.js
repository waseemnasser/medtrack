// الخروج من كل الأجهزة، وحذف الحساب نهائياً. تشغيلها: npm test
const { test, before, after, describe } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
require("dotenv").config({ quiet: true });
const pool = require("../db");
const migrate = require("../migrate");
const app = require("../index");
const { signSession } = require("../middleware/auth");

const PASSWORD = "correct-horse-1";
const q = (sql, params) => pool.query(sql, params).then((r) => r.rows);
const one = (sql, params) => q(sql, params).then((r) => r[0]);

// كل جدول فيه بيانات تخص المستخدم، وكيف نعدّها
const OWNED = {
    members: "SELECT count(*)::int n FROM members WHERE user_id = $1",
    medications: "SELECT count(*)::int n FROM medications m JOIN members mem ON mem.id = m.member_id WHERE mem.user_id = $1",
    dose_schedules: "SELECT count(*)::int n FROM dose_schedules ds JOIN medications m ON m.id = ds.medication_id JOIN members mem ON mem.id = m.member_id WHERE mem.user_id = $1",
    dose_logs: "SELECT count(*)::int n FROM dose_logs dl JOIN medications m ON m.id = dl.medication_id JOIN members mem ON mem.id = m.member_id WHERE mem.user_id = $1",
    appointments: "SELECT count(*)::int n FROM appointments a JOIN members mem ON mem.id = a.member_id WHERE mem.user_id = $1",
    emergency_contacts: "SELECT count(*)::int n FROM emergency_contacts c JOIN members mem ON mem.id = c.member_id WHERE mem.user_id = $1",
    member_allergies: "SELECT count(*)::int n FROM member_allergies a JOIN members mem ON mem.id = a.member_id WHERE mem.user_id = $1",
    share_links: "SELECT count(*)::int n FROM share_links WHERE user_id = $1",
    allergy_overrides: "SELECT count(*)::int n FROM allergy_overrides WHERE user_id = $1",
    notifications: "SELECT count(*)::int n FROM notifications WHERE user_id = $1",
    push_subscriptions: "SELECT count(*)::int n FROM push_subscriptions WHERE user_id = $1",
    password_resets: "SELECT count(*)::int n FROM password_resets WHERE user_id = $1",
    email_codes: "SELECT count(*)::int n FROM email_codes WHERE user_id = $1",
    users: "SELECT count(*)::int n FROM users WHERE id = $1",
};

async function counts(userId) {
    const out = {};
    for (const [t, sql] of Object.entries(OWNED)) out[t] = (await one(sql, [userId])).n;
    return out;
}

// حساب كامل: فرد، دواء بجدول وجرعة، موعد، جهة طوارئ، حساسية، رابط، إشعار، جهاز، رمز
async function fullAccount(tag) {
    const hash = await bcrypt.hash(PASSWORD, 4);
    const u = await one(`INSERT INTO users (name, email, password_hash, email_verified_at)
                         VALUES ($1, $2, $3, now()) RETURNING id, password_version`, [tag, `${tag}-${Date.now()}@nabd.test`, hash]);
    const m = await one("INSERT INTO members (user_id, name) VALUES ($1, 'فرد') RETURNING id", [u.id]);
    const med = await one("INSERT INTO medications (member_id, name, start_date) VALUES ($1, 'دواء', CURRENT_DATE) RETURNING id", [m.id]);
    await q("INSERT INTO dose_schedules (medication_id, time_of_day, days_of_week) VALUES ($1, '08:00', '1234567')", [med.id]);
    await q("INSERT INTO dose_logs (medication_id, scheduled_at, status) VALUES ($1, now(), 'taken')", [med.id]);
    await q("INSERT INTO appointments (member_id, title, scheduled_at) VALUES ($1, 'موعد', now() + interval '1 day')", [m.id]);
    await q("INSERT INTO emergency_contacts (member_id, name, phone, position) VALUES ($1, 'جهة', '0999999999', 0)", [m.id]);
    await q("INSERT INTO member_allergies (member_id, note) VALUES ($1, 'بنسلين')", [m.id]);
    await q("INSERT INTO share_links (member_id, user_id, token, expires_at) VALUES ($1, $2, md5(random()::text) || md5(random()::text), now() + interval '1 day')", [m.id, u.id]);
    await q("INSERT INTO allergy_overrides (medication_id, user_id, conflicts) VALUES ($1, $2, '[]')", [med.id, u.id]);
    await q("INSERT INTO notifications (user_id, title) VALUES ($1, 'تذكير')", [u.id]);
    await q("INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ($1, $2, 'k', 'a')", [u.id, `https://push.example/${tag}-${u.id}`]);
    await q("INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1, md5(random()::text), now() + interval '30 minutes')", [u.id]);
    await q("INSERT INTO email_codes (user_id, code_hash, expires_at) VALUES ($1, 'x', now() + interval '15 minutes')", [u.id]);
    return u;
}

describe("account control", () => {
    let server, base, other;
    const made = [];

    const call = (method, path, token, body) => fetch(base + path, {
        method,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
    });

    before(async () => {
        await migrate();
        other = await fullAccount("bystander");
        made.push(other.id);
        server = app.listen(0);
        base = `http://127.0.0.1:${server.address().port}/api`;
    });
    after(async () => {
        server?.close();
        await q("DELETE FROM users WHERE id = ANY($1::int[])", [made]);
        await pool.end();
    });

    test("log out of all devices ends every session and unlinks every device", async () => {
        const u = await fullAccount("logout");
        made.push(u.id);
        const phone = signSession(u), laptop = signSession(u);
        assert.equal((await call("GET", "/auth/me", laptop)).status, 200);

        assert.equal((await call("POST", "/auth/logout-all", phone)).status, 200);

        assert.equal((await call("GET", "/auth/me", phone)).status, 401, "this device still signed in");
        assert.equal((await call("GET", "/auth/me", laptop)).status, 401, "other device still signed in");
        assert.equal((await counts(u.id)).push_subscriptions, 0, "devices still linked to reminders");
        // البيانات نفسها باقية، والدخول من جديد يعمل
        assert.equal((await counts(u.id)).members, 1);
        const [fresh] = await q("SELECT id, password_version FROM users WHERE id = $1", [u.id]);
        assert.equal((await call("GET", "/auth/me", signSession(fresh))).status, 200);
    });

    test("deleting needs the right password, and a wrong one changes nothing", async () => {
        const u = await fullAccount("keep");
        made.push(u.id);
        const token = signSession(u);
        const before = await counts(u.id);

        const missing = await call("DELETE", "/auth/account", token, {});
        assert.equal(missing.status, 400);
        const wrong = await call("DELETE", "/auth/account", token, { password: "not-it" });
        assert.equal(wrong.status, 400);
        assert.match((await wrong.json()).error, /غير صحيحة/);

        assert.deepEqual(await counts(u.id), before);
        assert.equal((await call("GET", "/auth/me", token)).status, 200);
    });

    test("deleting the account removes every row it owned, and nobody else's", async () => {
        const u = await fullAccount("gone");
        const token = signSession(u);
        const bystanderBefore = await counts(other.id);
        assert.ok(Object.values(await counts(u.id)).every((n) => n > 0), "fixture should own a row in every table");

        const r = await call("DELETE", "/auth/account", token, { password: PASSWORD });
        assert.equal(r.status, 200);

        const left = Object.entries(await counts(u.id)).filter(([, n]) => n > 0);
        assert.deepEqual(left, [], `rows left behind: ${left.map(([t, n]) => `${t}=${n}`).join(", ")}`);
        assert.equal((await call("GET", "/auth/me", token)).status, 401);
        assert.deepEqual(await counts(other.id), bystanderBefore, "another user's data changed");
    });
});
