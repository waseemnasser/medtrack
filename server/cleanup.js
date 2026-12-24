// حذف ما انتهى ولا حاجة لبقائه — عند التشغيل، ثم كل ليلة (push.js).
// بيانات صحية لا تُحفظ أطول مما يلزم: ما لم يعد يُستعمل لا يمكن أن يتسرّب.
//
//   روابط المشاركة المنتهية      لا تفتح شيئاً بعد انتهائها
//   روابط الاستعادة ورموز البريد المنتهية
//   الإشعارات الأقدم من ٦٠ يوماً  الجرس يعرض آخر ٥٠ فقط، وفيها أسماء أدوية (والإرسال في push.js يحذفها بالمدة نفسها)
//   حسابات لم يُؤكَّد بريدها خلال ٧ أيام: ربما كتب أحدهم بريد غيره. لا بيانات
//     فيها (لا دخول قبل التأكيد)، وصاحب البريد يستطيع التسجيل من جديد
const RULES = [
    ["share_links", "DELETE FROM share_links WHERE expires_at < now()"],
    ["password_resets", "DELETE FROM password_resets WHERE expires_at < now()"],
    ["email_codes", "DELETE FROM email_codes WHERE expires_at < now()"],
    ["notifications", "DELETE FROM notifications WHERE created_at < now() - interval '60 days'"],
    ["unverified users", "DELETE FROM users WHERE email_verified_at IS NULL AND created_at < now() - interval '7 days'"],
];

async function purgeExpired(pool) {
    const removed = {};
    for (const [name, sql] of RULES) {
        const r = await pool.query(sql);
        if (r.rowCount) removed[name] = r.rowCount;
    }
    if (Object.keys(removed).length) {
        console.log("[cleanup] حُذف:", Object.entries(removed).map(([k, n]) => `${k} ${n}`).join("، "));
    }
    return removed;
}

module.exports = { purgeExpired };
