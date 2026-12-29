// عزل الحسابات: المستخدم «ب» يحاول الوصول إلى كل بيانات المستخدم «أ» عبر كل مسار
// في الخادم، بأرقامها الحقيقية. لا يجوز أن يرى شيئاً أو يغيّر شيئاً. تشغيلها: npm test
const { test, before, after, describe } = require("node:test");
const assert = require("node:assert/strict");
require("dotenv").config();
const pool = require("../db");
const migrate = require("../migrate");
const app = require("../index");
const { signSession } = require("../middleware/auth");
const { signDoseAction } = require("../doseConfirm");

const SECRET_NAME = "سرّي-عزل-أ";   // يظهر في كل بيانات «أ»؛ لا يجوز أن يظهر في أي رد لـ«ب»
const q = (sql, params) => pool.query(sql, params).then((r) => r.rows);

describe("user B cannot reach user A's data", () => {
    let server, base, A, B, tokenB;
    const a = {};   // أرقام بيانات «أ»

    // طلب باسم «ب». يُرجع { status, text }
    async function asB(method, path, body) {
        const res = await fetch(base + path, {
            method,
            headers: { Authorization: `Bearer ${tokenB}`, "Content-Type": "application/json" },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        return { status: res.status, text: await res.text() };
    }

    // مرفوض: 403 أو 404 أو 409، وبلا أي من بيانات «أ» في الرد
    function denied(r, label) {
        assert.ok([403, 404, 409].includes(r.status), `${label}: got ${r.status} ${r.text}`);
        assert.ok(!r.text.includes(SECRET_NAME), `${label}: leaked A's data`);
    }

    before(async () => {
        await migrate();
        const mk = (n) => q(
            `INSERT INTO users (name, email, password_hash, email_verified_at)
             VALUES ($1, $2, 'x', now()) RETURNING id, password_version`,
            [n, `isolation-${n}-${Date.now()}@nabd.test`]
        ).then((r) => r[0]);
        A = await mk("a");
        B = await mk("b");
        tokenB = signSession(B);

        // بيانات «أ»: من كل نوع
        a.member = (await q(
            "INSERT INTO members (user_id, name, blood_type, emergency_notes) VALUES ($1, $2, 'O+', $3) RETURNING id",
            [A.id, SECRET_NAME, SECRET_NAME]))[0].id;
        a.med = (await q(
            `INSERT INTO medications (member_id, name, start_date, units_total, units_per_dose)
             VALUES ($1, $2, CURRENT_DATE - 3, 30, 1) RETURNING id`, [a.member, SECRET_NAME]))[0].id;
        await q("INSERT INTO dose_schedules (medication_id, time_of_day, days_of_week) VALUES ($1, '08:00', '1234567')", [a.med]);
        a.doseAt = (await q("SELECT to_char(CURRENT_DATE + time '08:00', 'YYYY-MM-DD\"T\"HH24:MI') AS t"))[0].t;
        await q("INSERT INTO dose_logs (medication_id, scheduled_at, confirmed_at, status) VALUES ($1, $2, now(), 'taken')", [a.med, a.doseAt]);
        a.appt = (await q(
            "INSERT INTO appointments (member_id, title, scheduled_at) VALUES ($1, $2, now() + interval '2 days') RETURNING id",
            [a.member, SECRET_NAME]))[0].id;
        await q("INSERT INTO emergency_contacts (member_id, name, phone, position) VALUES ($1, $2, '0999999999', 0)", [a.member, SECRET_NAME]);
        await q("INSERT INTO member_allergies (member_id, note, severity) VALUES ($1, $2, 'severe')", [a.member, SECRET_NAME]);
        a.notif = (await q("INSERT INTO notifications (user_id, title, body) VALUES ($1, $2, $3) RETURNING id", [A.id, SECRET_NAME, SECRET_NAME]))[0].id;
        a.endpoint = `https://push.example/isolation-${A.id}`;
        await q("INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ($1, $2, 'k', 'a')", [A.id, a.endpoint]);

        server = app.listen(0);
        base = `http://127.0.0.1:${server.address().port}/api`;
    });

    after(async () => {
        server?.close();
        await q("DELETE FROM users WHERE id = ANY($1::int[])", [[A?.id, B?.id].filter(Boolean)]);
        await pool.end();
    });

    test("members: read, edit, allergies, contacts, emergency card, adherence, delete", async () => {
        const m = a.member;
        denied(await asB("PUT", `/members/${m}`, { name: "مخترق" }), "edit member");
        denied(await asB("GET", `/members/${m}/allergies`), "read allergies");
        denied(await asB("PUT", `/members/${m}/allergies`, { items: [] }), "wipe allergies");
        denied(await asB("GET", `/members/${m}/contacts`), "read contacts");
        denied(await asB("PUT", `/members/${m}/contacts`, { items: [{ name: "مخترق", phone: "0911111111" }] }), "replace contacts");
        denied(await asB("GET", `/members/${m}/emergency`), "emergency card");
        denied(await asB("GET", `/members/${m}/adherence`), "adherence");
        denied(await asB("DELETE", `/members/${m}`), "delete member");
    });

    test("medications: list, add to A's member, edit, stop, supply, refill, allergy check", async () => {
        denied(await asB("GET", `/medications/member/${a.member}`), "list A's medicines");
        denied(await asB("GET", `/medications/allergy-check?member_id=${a.member}&name=x`), "allergy check");
        denied(await asB("POST", "/medications", { member_id: a.member, name: "مخترق", start_date: "2026-01-01" }), "add medicine to A");
        denied(await asB("PUT", `/medications/${a.med}`, { name: "مخترق", start_date: "2026-01-01" }), "edit medicine");
        denied(await asB("PATCH", `/medications/${a.med}/stop`, {}), "stop medicine");
        denied(await asB("GET", `/medications/${a.med}/supply`), "read supply");
        denied(await asB("POST", `/medications/${a.med}/refill`, { units: 10 }), "refill");
    });

    test("appointments: add to A's member, edit, delete", async () => {
        denied(await asB("POST", "/appointments", { member_id: a.member, title: "مخترق", scheduled_at: "2027-01-01T10:00" }), "add appointment");
        denied(await asB("PUT", `/appointments/${a.appt}`, { title: "مخترق", scheduled_at: "2027-01-01T10:00" }), "edit appointment");
        denied(await asB("DELETE", `/appointments/${a.appt}`), "delete appointment");
    });

    test("doses: confirm and undo A's dose, notification token for A's medicine", async () => {
        denied(await asB("POST", "/doses/confirm", { medication_id: a.med, scheduled_at: a.doseAt }), "confirm A's dose");
        denied(await asB("POST", "/doses/undo", { medication_id: a.med, scheduled_at: a.doseAt }), "undo A's dose");
        // توكن إجراء صحيح التوقيع لـ«ب» لكن على دواء «أ»
        const token = signDoseAction({ userId: B.id, medicationId: a.med, scheduledAt: a.doseAt });
        denied(await asB("POST", "/doses/confirm-action", { token, notification_id: a.notif }), "notification button on A's dose");
    });

    test("share link for A's member", async () => {
        denied(await asB("POST", `/share/${a.member}`, { hours: 24 }), "share A's member");
        // رابط قائم لـ«أ»: لا يراه «ب» ولا يلغيه
        const [link] = await q(`INSERT INTO share_links (member_id, user_id, token, expires_at)
                                VALUES ($1, $2, md5(random()::text) || md5(random()::text), now() + interval '1 day') RETURNING id`, [a.member, A.id]);
        assert.equal((await asB("GET", `/share/member/${a.member}`)).text, "[]", "B sees A's links");
        denied(await asB("DELETE", `/share/${link.id}`), "cancel A's link");
        assert.equal((await q("DELETE FROM share_links WHERE id = $1 RETURNING id", [link.id])).length, 1, "A's link was cancelled by B");
    });

    test("B's own lists never include A's data", async () => {
        for (const path of [
            "/members", `/appointments`, `/appointments?member_id=${a.member}`, "/doses/today",
            "/notifications", "/medications/courses", "/medications/refills",
        ]) {
            const r = await asB("GET", path);
            assert.equal(r.status, 200, `${path}: ${r.status} ${r.text}`);
            assert.ok(!r.text.includes(SECRET_NAME), `${path} leaked A's data`);
        }
        const unread = JSON.parse((await asB("GET", "/notifications/unread")).text);
        assert.equal(unread.unread, 0);
    });

    test("actions that answer ok still don't touch A's rows", async () => {
        await asB("POST", `/notifications/${a.notif}/read`);
        await asB("POST", "/notifications/read-all");
        await asB("POST", "/push/unsubscribe", { endpoint: a.endpoint });
    });

    test("A's data is exactly as it was after all attacks", async () => {
        const [m] = await q("SELECT name FROM members WHERE id = $1", [a.member]);
        assert.equal(m?.name, SECRET_NAME, "member renamed or deleted");
        const [med] = await q("SELECT name, is_active, units_total FROM medications WHERE id = $1", [a.med]);
        assert.deepEqual(med, { name: SECRET_NAME, is_active: true, units_total: 30 }, "medicine changed");
        assert.equal((await q("SELECT 1 FROM medications WHERE member_id = $1", [a.member])).length, 1, "medicine added to A");
        const [ap] = await q("SELECT title FROM appointments WHERE id = $1", [a.appt]);
        assert.equal(ap?.title, SECRET_NAME, "appointment changed or deleted");
        assert.equal((await q("SELECT 1 FROM appointments WHERE member_id = $1", [a.member])).length, 1, "appointment added to A");
        const contacts = await q("SELECT name FROM emergency_contacts WHERE member_id = $1", [a.member]);
        assert.deepEqual(contacts.map((c) => c.name), [SECRET_NAME], "contacts changed");
        assert.equal((await q("SELECT 1 FROM member_allergies WHERE member_id = $1", [a.member])).length, 1, "allergies wiped");
        assert.equal((await q("SELECT 1 FROM dose_logs WHERE medication_id = $1 AND status = 'taken'", [a.med])).length, 1, "dose undone");
        const [n] = await q("SELECT read_at FROM notifications WHERE id = $1", [a.notif]);
        assert.equal(n.read_at, null, "A's notification marked read");
        assert.equal((await q("SELECT 1 FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2", [a.endpoint, A.id])).length, 1, "A's device unlinked");
        assert.equal((await q("SELECT 1 FROM share_links WHERE member_id = $1", [a.member])).length, 0, "share link created for A");
    });
});
