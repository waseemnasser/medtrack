// تنظيف كل ما يصل من النماذج، قبل أي مسار.
// ----------------------------------------------------------------
// الحماية الأولى من XSS هي React نفسه: يعرض النص نصاً ولا ينفّذه، وفوقه
// سياسة CSP في الواجهة (client/vite.config.js). هذا الملف طبقة ثالثة:
// لا يُحفظ في القاعدة ما لا مكان له في نموذج طبي أصلاً، فيبقى آمناً حتى
// إن عُرض يوماً في مكان آخر (بريد، ملف مُصدَّر، تطبيق آخر).
//
//   - وسوم HTML تُزال (<script>، <img onerror=…>). «أقل من 5» تبقى كما هي.
//   - محارف التحكم غير المرئية تُزال، وكذلك محارف قلب الاتجاه التي تُظهر
//     النص بغير ترتيبه الحقيقي. سطر جديد وتبويب يبقيان.
//   - لكل حقل نصي حدّ أقصى وطول؛ وحقل نصي لا يقبل كائناً أو مصفوفة.
//   - كلمات المرور والرموز لا تُمسّ: تُقارن كما كُتبت حرفاً بحرف.

// الحد الأقصى لكل حقل باسمه، أينما ورد في الطلب (ومنه عناصر items)
const LIMITS = {
    name: 120, email: 254,
    chronic_conditions: 500, emergency_notes: 300,
    active_ingredient: 300, strength: 60, form: 40, instructions: 500,
    title: 150, doctor_name: 100, location: 200, notes: 1000,
    phone: 20, relation: 40, note: 120, reaction: 120, reason: 40,
};

const LABELS = {
    name: "الاسم", email: "البريد", chronic_conditions: "الأمراض المزمنة",
    emergency_notes: "ملاحظات الطوارئ", active_ingredient: "المادة الفعالة", strength: "العيار",
    form: "الشكل الدوائي", instructions: "التعليمات", title: "عنوان الموعد",
    doctor_name: "اسم الطبيب", location: "المكان", notes: "الملاحظات", phone: "رقم الهاتف",
    relation: "صلة القرابة", note: "الحساسية", reaction: "نوع التفاعل", reason: "السبب",
};

// لا تُعدَّل أبداً
const UNTOUCHED = new Set(["password", "current_password", "new_password", "token", "code"]);

const MAX_DEPTH = 4;
const MAX_ITEMS = 50;
const MAX_ANY_STRING = 2000;   // حقل نصي ليس في LIMITS

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const BIDI_OVERRIDE = /[‪-‮⁦-⁩]/g;
// وسم أو تعليق HTML: يبدأ بحرف أو / أو ! بعد < مباشرة، فـ«< 5» و«2<3» يبقيان
const TAG = /<\/?[a-zA-Z!][^<>]*>?/g;

function cleanText(s) {
    let out = s.normalize("NFC").replace(CONTROL, "").replace(BIDI_OVERRIDE, "");
    // حتى لا يتغيّر: «<scr<script>ipt>» يصير «<script>» بعد الإزالة الأولى
    for (let prev = null; prev !== out;) { prev = out; out = out.replace(TAG, ""); }
    return out;
}

// يُرجع { value, error }
function cleanValue(value, key, depth) {
    if (typeof value === "string") {
        if (UNTOUCHED.has(key)) return { value };
        const v = cleanText(value);
        const max = LIMITS[key] ?? MAX_ANY_STRING;
        if (v.trim().length > max) {
            const label = LABELS[key] ? `«${LABELS[key]}»` : "نص";
            return { error: `${label} أطول من المسموح (${max} حرفاً على الأكثر)` };
        }
        return { value: v };
    }
    if (value === null || typeof value !== "object") return { value };

    // حقل نصي معروف وصله كائن أو مصفوفة: محاولة تلاعب بالنوع
    if (key in LIMITS || UNTOUCHED.has(key)) return { error: "قيمة غير صالحة في النموذج" };
    if (depth >= MAX_DEPTH) return { error: "طلب غير صالح" };

    if (Array.isArray(value)) {
        if (value.length > MAX_ITEMS) return { error: "عناصر كثيرة في طلب واحد" };
        const out = [];
        for (const item of value) {
            const r = cleanValue(item, key, depth + 1);
            if (r.error) return r;
            out.push(r.value);
        }
        return { value: out };
    }

    const out = {};
    for (const [k, v] of Object.entries(value)) {
        if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
        const r = cleanValue(v, k, depth + 1);
        if (r.error) return r;
        out[k] = r.value;
    }
    return { value: out };
}

function sanitizeBody(req, res, next) {
    if (!req.body || typeof req.body !== "object") return next();
    const r = cleanValue(req.body, "", 0);
    if (r.error) return res.status(400).json({ error: r.error });
    req.body = r.value;
    next();
}

module.exports = { sanitizeBody, cleanText, cleanValue, LIMITS };
