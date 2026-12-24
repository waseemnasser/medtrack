// فحص متغيرات البيئة عند التشغيل. القائمة الكاملة وشرحها في .env.example
//
// JWT_SECRET إلزامي: بدونه يُوقَّع توكن تأكيد الجرعة بمفتاح معروف
// ("undefined:dose-confirm") فيستطيع أي أحد تزويره. لذلك نوقف الخادم بدل أن يعمل ناقصاً.
// خادم منشور: على Render (يضع RENDER بنفسه)، أو PUBLIC_URL ليس localhost
function isDeployed(env = process.env) {
    return Boolean(env.RENDER) || Boolean(env.PUBLIC_URL && !/localhost|127\.0\.0\.1/.test(env.PUBLIC_URL));
}

function checkEnv(env = process.env) {
    const errors = [];
    const warnings = [];

    if (!env.JWT_SECRET) errors.push("JWT_SECRET غير موجود");
    else if (env.JWT_SECRET.length < 32) errors.push("JWT_SECRET أقصر من ٣٢ حرفاً");

    if (!env.VAPID_PUBLIC || !env.VAPID_PRIVATE) {
        errors.push("VAPID_PUBLIC وVAPID_PRIVATE مطلوبان للإشعارات (npx web-push generate-vapid-keys)");
    }

    if (!env.DATABASE_URL && !env.DB_PASSWORD) {
        warnings.push("لا DATABASE_URL ولا DB_PASSWORD: الاتصال بقاعدة medtrack المحلية بلا كلمة مرور");
    }

    if (isDeployed(env)) {
        if (!env.DATABASE_URL) errors.push("DATABASE_URL مطلوب على الخادم المنشور");
        if (!env.DATABASE_CA) warnings.push("DATABASE_CA فارغ: الاتصال بالقاعدة مشفّر لكن شهادتها لا يُتحقق منها (server/.env.example)");
        if (!env.TRUST_PROXY && !env.RENDER) warnings.push("TRUST_PROXY فارغ: حدّ المحاولات يرى كل المستخدمين عنواناً واحداً (عنوان الوكيل)");
        if (!env.CLIENT_ORIGINS) warnings.push("CLIENT_ORIGINS فارغ: الواجهة المنشورة لن تستطيع الاتصال بالخادم");
        if (!env.MAIL_RELAY_URL && !env.BREVO_API_KEY) warnings.push("لا MAIL_RELAY_URL ولا BREVO_API_KEY: لن تُرسل رسائل البريد");
        if (env.MAIL_RELAY_URL && !env.MAIL_RELAY_SECRET) errors.push("MAIL_RELAY_URL بدون MAIL_RELAY_SECRET");
    }

    return { errors, warnings };
}

function assertEnv() {
    // على الخادم المنشور: وضع الإنتاج دائماً (Express ومكتباته تخفي تفاصيل
    // الأخطاء وتعمل بلا أدوات التطوير). يُضبط قبل إنشاء التطبيق في index.js
    if (isDeployed() && !process.env.NODE_ENV) process.env.NODE_ENV = "production";
    if (isDeployed() && process.env.NODE_ENV !== "production")
        console.warn(`[env] تحذير: NODE_ENV=${process.env.NODE_ENV} على الخادم المنشور، والمطلوب production`);

    const { errors, warnings } = checkEnv();
    for (const w of warnings) console.warn(`[env] تحذير: ${w}`);
    if (errors.length) {
        for (const e of errors) console.error(`[env] خطأ: ${e}`);
        console.error("[env] راجع server/.env (انظر server/.env.example)");
        process.exit(1);
    }
}

module.exports = { checkEnv, assertEnv, isDeployed };
