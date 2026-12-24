// فحص أمان القاعدة: npm run check:db
// للقاعدة المستضافة (PowerShell):  $env:DATABASE_URL="postgresql://..."; npm run check:db
// يقرأ فقط ولا يغيّر شيئاً. الإصلاح نفسه يحدث عند تشغيل الخادم (dbLockdown.js، cleanup.js).
require("dotenv").config({ quiet: true });
const pool = require("../db");
const { PUBLIC_API_ROLES } = require("../dbLockdown");

const results = [];
const check = (ok, label, detail = "") => results.push({ ok, label, detail });
const one = async (sql, params) => (await pool.query(sql, params)).rows[0];

(async () => {
    const me = await one(`SELECT current_user AS name, r.rolsuper, r.rolbypassrls
                            FROM pg_roles r WHERE r.rolname = current_user`);
    const ssl = await one("SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()");
    const hosted = Boolean(process.env.DATABASE_URL) && !/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL);
    console.log(`القاعدة: ${hosted ? "مستضافة" : "محلية"} — المستخدم ${me.name}\n`);

    if (hosted) {
        check(ssl?.ssl === true, "الاتصال مشفّر (SSL)");
        check(Boolean(process.env.DATABASE_CA), "شهادة القاعدة يُتحقق منها (DATABASE_CA)",
            "بدونها يبقى الاتصال مشفّراً لكن يمكن لوسيط أن ينتحل صفة القاعدة");
    }

    const noRls = (await pool.query(`
        SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
         ORDER BY 1`)).rows.map((r) => r.relname);
    check(noRls.length === 0, "Row Level Security على كل الجداول", noRls.join(", "));

    const roles = (await pool.query("SELECT rolname FROM pg_roles WHERE rolname = ANY($1)", [PUBLIC_API_ROLES])).rows.map((r) => r.rolname);
    if (roles.length) {
        const grants = (await pool.query(`
            SELECT grantee, table_name, string_agg(privilege_type, ',') AS privs
              FROM information_schema.role_table_grants
             WHERE table_schema = 'public' AND grantee = ANY($1)
             GROUP BY 1, 2 ORDER BY 1, 2`, [roles])).rows;
        check(grants.length === 0, `لا صلاحية لـ ${roles.join(" و")} (واجهة Supabase العامة)`,
            grants.slice(0, 8).map((g) => `${g.grantee}: ${g.table_name} (${g.privs})`).join("; "));
    } else {
        check(true, "لا أدوار لواجهة عامة (anon/authenticated) في هذه القاعدة");
    }

    const plain = await one("SELECT count(*)::int n FROM share_links WHERE length(token) <> 64");
    check(plain.n === 0, "روابط المشاركة محفوظة كبصمات فقط", `${plain.n} رابطاً بنص صريح`);
    const weak = await one("SELECT count(*)::int n FROM users WHERE password_hash !~ '^\\$2[aby]\\$'");
    check(weak.n === 0, "كل كلمات المرور مخزّنة بـ bcrypt", `${weak.n} حساباً بغير bcrypt`);

    const stale = await one(`SELECT
        (SELECT count(*) FROM share_links WHERE expires_at < now())::int AS share_links,
        (SELECT count(*) FROM password_resets WHERE expires_at < now())::int AS password_resets,
        (SELECT count(*) FROM email_codes WHERE expires_at < now())::int AS email_codes,
        (SELECT count(*) FROM notifications WHERE created_at < now() - interval '90 days')::int AS notifications`);
    const staleList = Object.entries(stale).filter(([, n]) => n > 0);
    check(staleList.length === 0, "لا بيانات منتهية متروكة", staleList.map(([k, n]) => `${k} ${n}`).join("، "));

    check(!me.rolsuper || !hosted, "اتصال الخادم ليس superuser على القاعدة المستضافة");

    for (const r of results) console.log(`${r.ok ? "✔" : "✖"} ${r.label}${!r.ok && r.detail ? `\n    ${r.detail}` : ""}`);
    const failed = results.filter((r) => !r.ok).length;
    console.log(failed ? `\n${failed} مشكلة. أغلبها يُصلَح وحده عند تشغيل الخادم التالي.` : "\nكل الفحوص سليمة.");
    await pool.end();
    process.exit(failed ? 1 : 0);
})().catch(async (err) => {
    console.error("تعذّر الفحص:", err.message);
    await pool.end().catch(() => { });
    process.exit(2);
});
