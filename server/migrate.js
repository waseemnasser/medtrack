const pool = require("./db");
const { lockDownDatabase } = require("./dbLockdown");
const { ensureArabicNames } = require("./catalogData");
const { applyCatalogClean } = require("./catalogClean");
const { applyCatalogExtras } = require("./catalogExtras");
const { syncIngredients } = require("./ingredients");
const { syncDrugClasses } = require("./drugClasses");
const { setupAllergyTables } = require("./allergy");

// تعديلات صغيرة على قاعدة البيانات تُطبَّق تلقائياً عند تشغيل الخادم.
// كل سطر آمن للتكرار (IF NOT EXISTS)، فلا يحتاج أحد من الفريق
// أن يشغّل SQL يدوياً بعد سحب التحديثات.
const MIGRATIONS = [
    // تاريخ بدء العلبة الحالية — يتغيّر عند «جدّدت العلبة»
    "ALTER TABLE medications ADD COLUMN IF NOT EXISTS supply_since DATE",
    // هل أُرسل تذكير الموعد؟ في القاعدة لا في الذاكرة، فإعادة تشغيل الخادم لا تكرّره
    "ALTER TABLE appointments ADD COLUMN IF NOT EXISTS reminded_day_before BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE appointments ADD COLUMN IF NOT EXISTS reminded_soon BOOLEAN NOT NULL DEFAULT FALSE",
    // الاسم العربي في الكتالوغ — نقل صوتي للبحث فقط، يُملأ من ملف الكتالوغ أدناه
    "ALTER TABLE medicines_catalog ADD COLUMN IF NOT EXISTS name_ar TEXT",
    // سجل الإشعارات — نافذة الجرس (routes/notifications.js)
    `CREATE TABLE IF NOT EXISTS notifications (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        kind TEXT NOT NULL DEFAULT 'other',
        title TEXT NOT NULL,
        body TEXT,
        url TEXT NOT NULL DEFAULT '/',
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        read_at TIMESTAMP
    )`,
    "CREATE INDEX IF NOT EXISTS notifications_user_time ON notifications (user_id, created_at DESC)",
    // الكورس (course.js): end_date = النهاية المخطّطة، وهذان = متى أُوقف فعلاً ولماذا
    "ALTER TABLE medications ADD COLUMN IF NOT EXISTS stopped_on DATE",
    "ALTER TABLE medications ADD COLUMN IF NOT EXISTS stop_reason TEXT",
    // بطاقة الطوارئ (routes/members.js): فصيلة الدم والجنس وملاحظة للمسعف
    "ALTER TABLE members ADD COLUMN IF NOT EXISTS blood_type TEXT",
    "ALTER TABLE members ADD COLUMN IF NOT EXISTS gender TEXT",
    "ALTER TABLE members ADD COLUMN IF NOT EXISTS emergency_notes TEXT",
    `CREATE TABLE IF NOT EXISTS emergency_contacts (
        id SERIAL PRIMARY KEY,
        member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        relation TEXT,
        position INTEGER NOT NULL DEFAULT 0
    )`,
    "CREATE INDEX IF NOT EXISTS emergency_contacts_member ON emergency_contacts (member_id, position)",
    // أُزيل التأكيد الصوتي، فلم يعد لطريقة التأكيد (لمسة أو صوت) معنى
    "ALTER TABLE dose_logs DROP COLUMN IF EXISTS method",
    // إصدار كلمة المرور داخل توكن الدخول: يرتفع عند تغييرها فتخرج الجلسات الأخرى
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS password_version INTEGER NOT NULL DEFAULT 0",
    // روابط «نسيت كلمة المرور»: بصمة الرمز فقط (sha256)، صالحة 30 دقيقة، مرة واحدة
    `CREATE TABLE IF NOT EXISTS password_resets (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`,
    // تأكيد البريد برمز عند التسجيل. الحسابات الموجودة قبل الميزة تُعدّ مؤكَّدة:
    // DEFAULT now() يملأ الصفوف القديمة مرة واحدة عند إضافة العمود، ثم يُزال
    // فيبدأ كل حساب جديد غير مؤكَّد (NULL). التكرار عند كل تشغيل لا يغيّر شيئاً.
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ DEFAULT now()",
    "ALTER TABLE users ALTER COLUMN email_verified_at DROP DEFAULT",
    // رمز التأكيد الحالي لكل حساب: بصمته فقط، ١٥ دقيقة، ٥ محاولات
    `CREATE TABLE IF NOT EXISTS email_codes (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        code_hash TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`,
    // جدولان من المخطط الأول لم يستعملهما التطبيق قط (مرفقات، مشاركة فرد مع حساب آخر).
    // يُحذفان فقط إن كانا فارغين: لا يضيع صف واحد مهما كان مصدره
    `DO $$
     DECLARE t TEXT; n BIGINT;
     BEGIN
       FOREACH t IN ARRAY ARRAY['attachments', 'member_shares'] LOOP
         IF to_regclass('public.' || t) IS NOT NULL THEN
           EXECUTE format('SELECT count(*) FROM public.%I', t) INTO n;
           IF n = 0 THEN EXECUTE format('DROP TABLE public.%I', t); END IF;
         END IF;
       END LOOP;
     END $$`,
    // روابط المشاركة: بصمتها فقط في القاعدة، كروابط الاستعادة. من يقرأ القاعدة لا
    // يفتح بها صفحة أحد. الرمز القديم ٣٢ حرفاً والبصمة ٦٤، فالتكرار لا يغيّر شيئاً
    `UPDATE share_links SET token = encode(sha256(convert_to(token, 'UTF8')), 'hex')
      WHERE length(token) = 32`,
];

async function migrate() {
    for (const sql of MIGRATIONS) await pool.query(sql);
    await ensureArabicNames(pool);
    // تنظيف أسماء المصدر (catalogClean.js)، ثم أدوية ناقصة وتصحيحات (catalogExtras.js) — قبل ربط المواد
    await applyCatalogClean(pool);
    await applyCatalogExtras(pool);
    // المواد الفعّالة كجداول — أساس فحص الحساسية (ingredients.js)
    await syncIngredients(pool);
    await syncDrugClasses(pool);
    // حساسية الأفراد كصفوف منظّمة، وترحيل النص القديم (allergy.js)
    await setupAllergyTables(pool);
    // آخر خطوة، فتشمل كل جدول أُنشئ أعلاه: لا طريق إلى القاعدة إلا الخادم (dbLockdown.js)
    await lockDownDatabase(pool);
}

module.exports = migrate;
