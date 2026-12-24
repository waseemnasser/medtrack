// حماية الخادم: كل ما يمرّ به الطلب قبل أي مسار، بالترتيب.
// ----------------------------------------------------------------
//   ١. ترويسات أمان (helmet)
//   ٢. CORS: من يُسمح له بالاتصال، ورفض صريح لغيره
//   ٣. حدّ عام للطلبات
//   ٤. JSON فقط، ثم قراءته وتنظيفه (sanitize.js)
//   ٥. حدود خاصة لمسارات الدخول والبريد، بالعنوان وبالبريد نفسه
// كلها مكتبات معروفة ومجرّبة (helmet، cors، express-rate-limit)،
// مجمّعة هنا حتى تُقرأ وتُشرح في مكان واحد.
//
// الحدود في ذاكرة الخادم: تبدأ من الصفر إذا أُعيد تشغيله. يكفي لخادم واحد
// كخادمنا على Render؛ مع أكثر من خادم تحتاج مخزناً مشتركاً (Redis).

const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const { rateLimit } = require("express-rate-limit");
const { sanitizeBody } = require("./sanitize");
const { normalizeEmail } = require("./emailCheck");
const { isDeployed } = require("./env");

// ---------- CORS ----------

// الواجهة المنشورة. عناوين أخرى تُضاف في .env:
//   CLIENT_ORIGINS=https://example.com,https://www.example.com
const APP_ORIGINS = ["https://waseemnasser.github.io"];
// للتطوير على هذا الجهاز فقط — لا تُقبل على الخادم المنشور
const DEV_ORIGINS = [
    "http://localhost:5173",      // npm run dev
    "http://127.0.0.1:5173",
    "http://localhost:4173",      // npm run preview
];

function allowedOrigins(env = process.env) {
    const extra = (env.CLIENT_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
    return new Set([...APP_ORIGINS, ...(isDeployed(env) ? [] : DEV_ORIGINS), ...extra]);
}

// ---------- حدّ الطلبات ----------

// رسالة عربية بدل نص المكتبة الافتراضي
const tooMany = (message) => (req, res) => res.status(429).json({ error: message });

function limiter(windowMinutes, limit, message, options = {}) {
    return rateLimit({
        windowMs: windowMinutes * 60 * 1000,
        limit,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        handler: tooMany(message),
        ...options,
    });
}

// بالبريد المكتوب في الطلب، لا بالعنوان: من يجرّب من عناوين كثيرة يصطدم بالحد نفسه
const byEmail = {
    keyGenerator: (req) => `email:${normalizeEmail(req.body?.email)}`,
    skip: (req) => !normalizeEmail(req.body?.email),
};
// المحاولات الفاشلة فقط: من يدخل بنجاح لا يُحسب عليه شيء
const failuresOnly = { skipSuccessfulRequests: true };

const WAIT_15 = "محاولات كثيرة. انتظر ربع ساعة ثم حاول من جديد.";
const WAIT_HOUR = "طلبات كثيرة لهذا البريد. حاول بعد ساعة.";

const limits = {
    // عام سخيّ لكل الطلبات — يوقف أي سكربت يغرق الخادم
    api: limiter(1, 300, "طلبات كثيرة. حاول بعد دقيقة."),

    // تخمين كلمة المرور: ٢٠ محاولة فاشلة لكل عنوان، و١٠ لكل حساب، كل ربع ساعة
    loginByIp: limiter(15, 20, WAIT_15, failuresOnly),
    loginByEmail: limiter(15, 10, WAIT_15, { ...failuresOnly, ...byEmail }),

    // ما يرسل بريداً (حساب جديد، رمز جديد، استعادة): لا إغراق لبريد أحد
    mailByIp: limiter(60, 10, "طلبات كثيرة. حاول بعد ساعة."),
    mailByEmail: limiter(60, 5, WAIT_HOUR, byEmail),

    // رمز البريد ورابط الاستعادة (للرمز نفسه ٥ محاولات أيضاً، emailVerify.js)
    code: limiter(15, 20, WAIT_15, failuresOnly),
    changePassword: limiter(15, 10, WAIT_15, failuresOnly),

    // صفحة الطبيب عامة بلا تسجيل دخول: نحدّ تخمين الروابط
    shareView: limiter(1, 30, "طلبات كثيرة على هذا الرابط. حاول بعد دقيقة."),
    // إنشاء رابط ورمز QR، وإشعار تجريبي: عمل أثقل من طلب عادي
    shareCreate: limiter(60, 30, "روابط كثيرة في ساعة واحدة. حاول لاحقاً."),
    pushTest: limiter(1, 5, "إشعارات تجريبية كثيرة. حاول بعد دقيقة."),
};

// ---------- JSON فقط ----------

// طلب له جسم ولا يقول إنه JSON يُرفض. هكذا لا يصل إلى الخادم نموذج HTML أو
// نص عادي من موقع آخر (لا يحتاجان إذناً مسبقاً من المتصفح)، ولا جسم لا نقرؤه
function jsonOnly(req, res, next) {
    const hasBody = Number(req.headers["content-length"] || 0) > 0 || req.headers["transfer-encoding"];
    if (hasBody && !req.is("application/json"))
        return res.status(415).json({ error: "الخادم يقبل JSON فقط" });
    next();
}

// ---------- كل ما سبق، بالترتيب ----------

function applySecurity(app) {
    // خلف خادم وسيط (Render يضع RENDER بنفسه): العنوان الحقيقي من X-Forwarded-For.
    // بدونه يرى حدّ الطلبات كل المستخدمين عنواناً واحداً
    if (process.env.TRUST_PROXY || process.env.RENDER) app.set("trust proxy", 1);

    // ترويسات أمان. الخادم يعيد JSON فقط، فلا يحتاج أي مورد آخر ولا يُعرض داخل
    // إطار أبداً. الواجهة على عنوان آخر، فنسمح بقراءة الردود من عنوان مختلف (CORP)
    app.use(helmet({
        contentSecurityPolicy: {
            useDefaults: false,
            directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"], formAction: ["'none'"] },
        },
        crossOriginResourcePolicy: { policy: "cross-origin" },
        frameguard: { action: "deny" },
        referrerPolicy: { policy: "no-referrer" },
        strictTransportSecurity: { maxAge: 2 * 365 * 24 * 60 * 60, includeSubDomains: true },
    }));
    // الردود فيها بيانات صحية: لا تُحفظ في المتصفح ولا في أي وسيط (Cloudflare أمام Render)
    app.set("etag", false);
    app.use((req, res, next) => {
        res.set("Cache-Control", "no-store");
        // ميزات المتصفح التي لا يحتاجها رد JSON أبداً
        res.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()");
        next();
    });

    // موقع غير مسموح: رفض صريح قبل أي مسار، لا مجرد رد بلا ترويسات CORS.
    // بلا Origin (curl، الخادم نفسه) مسموح: الحماية هناك توكن الدخول
    const origins = allowedOrigins();
    app.use((req, res, next) => {
        const origin = req.headers.origin;
        if (origin && !origins.has(origin))
            return res.status(403).json({ error: "هذا الموقع غير مسموح له بالاتصال بالخادم" });
        next();
    });
    app.use(cors({
        origin: [...origins],
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
        // ما يرسله التطبيق فقط (api.js، sw.js)
        allowedHeaders: ["Content-Type", "Authorization"],
        // الواجهة لا تقرأ إلا الترويسات المعلَنة هنا: التوكن المجدَّد (middleware/auth.js)
        exposedHeaders: ["X-Session-Token"],
        // التوكن في ترويسة Authorization لا في كوكي
        credentials: false,
        // المتصفح يحفظ إذن CORS عشر دقائق بدل أن يسأل قبل كل طلب
        maxAge: 600,
    }));

    app.use("/api", limits.api);

    app.use(jsonOnly);
    // لا نقبل طلبات ضخمة: أكبر نموذج في التطبيق أقل من هذا بكثير
    app.use(express.json({ limit: "100kb" }));
    // طلب بلا جسم: {} بدل undefined، فلا يسقط مسار يقرأ req.body.x
    app.use((req, res, next) => { req.body ??= {}; next(); });
    // كل نص من النماذج يُنظَّف ويُحدّ طوله (sanitize.js)
    app.use(sanitizeBody);

    // بعد قراءة الجسم: بعض الحدود تعدّ بالبريد المكتوب فيه
    app.use("/api/auth/login", limits.loginByIp, limits.loginByEmail);
    app.use(["/api/auth/register", "/api/auth/resend-code", "/api/auth/forgot-password"],
        limits.mailByIp, limits.mailByEmail);
    app.use(["/api/auth/verify-email", "/api/auth/reset-password"], limits.code);
    app.use(["/api/auth/change-password", "/api/auth/account"], limits.changePassword);
    app.post("/api/share/:memberId", limits.shareCreate);
    app.use("/api/push/test", limits.pushTest);
}

module.exports = { applySecurity, allowedOrigins, shareLimiter: limits.shareView };
