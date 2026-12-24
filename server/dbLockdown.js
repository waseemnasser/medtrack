// إغلاق القاعدة أمام كل طريق غير الخادم — عند كل تشغيل، بعد الترحيلات (migrate.js).
// ----------------------------------------------------------------
// Supabase يفتح كل جدول في المخطط public عبر واجهة REST عامة
// (https://<project>.supabase.co/rest/v1/users) لكل من يحمل مفتاح anon،
// وهو مفتاح عام بطبيعته. لو بقي ذلك مفتوحاً لقرأ أي أحد جدول users
// (مع بصمات كلمات المرور) وأدوية الناس وحساسيتهم دون المرور بالخادم أصلاً.
//
// تطبيقنا لا يستعمل تلك الواجهة: كل شيء يمر بخادم Express. لذلك:
//   ١. Row Level Security على كل جدول، بلا أي سياسة: anon وauthenticated لا يرون صفاً.
//      اتصال الخادم مالك الجداول، والمالك لا تشمله RLS، فلا يتغيّر عليه شيء.
//   ٢. سحب كل صلاحية من anon وauthenticated على الجداول والتسلسلات والدوال،
//      ومن الجداول التي ستُنشأ لاحقاً أيضاً (DEFAULT PRIVILEGES).
// على قاعدة محلية بلا هذين الدورين يكتفي بالخطوة الأولى.

const PUBLIC_API_ROLES = ["anon", "authenticated"];

async function lockDownDatabase(pool) {
    // RLS فقط على ما يملكه هذا الاتصال، أو إن كان يتجاوز RLS أصلاً: لا نقفل الخادم خارج جداوله
    const { rows: tables } = await pool.query(`
        SELECT c.relname AS name
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          JOIN pg_roles me ON me.rolname = current_user
         WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
           AND NOT c.relrowsecurity
           AND (pg_has_role(current_user, c.relowner, 'USAGE') OR me.rolsuper OR me.rolbypassrls)`);
    for (const t of tables) {
        await pool.query(`ALTER TABLE public.${quoteIdent(t.name)} ENABLE ROW LEVEL SECURITY`);
    }

    const { rows: roles } = await pool.query("SELECT rolname FROM pg_roles WHERE rolname = ANY($1)", [PUBLIC_API_ROLES]);
    for (const { rolname } of roles) {
        const r = quoteIdent(rolname);
        await pool.query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${r}`);
        await pool.query(`REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM ${r}`);
        await pool.query(`REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM ${r}`);
        await pool.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM ${r}`);
        await pool.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM ${r}`);
        await pool.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM ${r}`);
    }

    if (tables.length) console.log(`[db] Row Level Security فُعّل على ${tables.length} جدولاً`);
    return { rlsEnabled: tables.length, rolesRevoked: roles.map((r) => r.rolname) };
}

// الأسماء هنا من pg_class وقائمتنا الثابتة، لا من مستخدم؛ ومع ذلك تُقتبس
function quoteIdent(name) {
    return `"${String(name).replace(/"/g, '""')}"`;
}

module.exports = { lockDownDatabase, PUBLIC_API_ROLES };
