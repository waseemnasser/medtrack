// تخزين كلمات المرور والتحقق منها — المكان الوحيد في الخادم الذي يعرف كيف.
// ----------------------------------------------------------------
// Argon2id: الخيار الأول في توصيات OWASP، والفائز في مسابقة Password Hashing
// Competition. «يستهلك الذاكرة»: كل تخمين يحتاج 19 MiB، فتخمين ملايين كلمات
// المرور على بطاقات الرسوميات يصير مكلفاً جداً. الإعدادات هي إعدادات OWASP نفسها.
//
// bcrypt القديم يبقى مقبولاً للقراءة فقط: الحسابات القديمة تدخل كما هي، وعند أول
// دخول ناجح تُعاد كتابة بصمتها بـ Argon2id (needsRehash). ولـ bcrypt عيب
// يتخلّص منه هذا: يقرأ أول 72 بايتاً فقط، أي أول 36 حرفاً عربياً، ويتجاهل الباقي.
const { hash, verify, Algorithm } = require("@node-rs/argon2");
const bcrypt = require("bcryptjs");

const ARGON2 = { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };
// الإعدادات كما تُكتب داخل البصمة: بصمة بإعدادات أقدم تُعاد كتابتها عند الدخول
const CURRENT = `$argon2id$v=19$m=${ARGON2.memoryCost},t=${ARGON2.timeCost},p=${ARGON2.parallelism}$`;

const MIN_PASSWORD = 8;
// حد أعلى سخيّ (NIST يطلب قبول 64 على الأقل): لا أحد يرسل ميغابايتات ليشغل الخادم
const MAX_PASSWORD = 128;

function passwordLengthError(password) {
    if (typeof password !== "string" || password.length < MIN_PASSWORD) return "كلمة المرور لازم تكون 8 أحرف على الأقل";
    if (password.length > MAX_PASSWORD) return `كلمة المرور أطول من ${MAX_PASSWORD} حرفاً`;
    return null;
}

function hashPassword(password) {
    return hash(password, ARGON2);
}

// { ok, needsRehash }. البصمة المجهولة أو الفارغة لا تطابق أبداً
async function verifyPassword(password, stored) {
    if (typeof password !== "string" || typeof stored !== "string") return { ok: false, needsRehash: false };
    try {
        if (stored.startsWith("$argon2")) {
            const ok = await verify(stored, password);
            return { ok, needsRehash: ok && !stored.startsWith(CURRENT) };
        }
        if (/^\$2[aby]\$/.test(stored)) {
            const ok = await bcrypt.compare(password, stored);
            return { ok, needsRehash: ok };
        }
    } catch {
        // بصمة تالفة: لا تطابق
    }
    return { ok: false, needsRehash: false };
}

// بريد غير مسجّل يُقارَن بهذه البصمة، فيأخذ الرد الزمن نفسه ولا يكشف أي البُرُد لها حسابات
let dummy;
function dummyHash() {
    dummy ??= hashPassword("nabd-no-such-user");
    return dummy;
}

module.exports = { hashPassword, verifyPassword, passwordLengthError, dummyHash, MIN_PASSWORD, MAX_PASSWORD, ARGON2 };
