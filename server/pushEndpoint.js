// عنوان الإشعارات الذي يرسله المتصفح (endpoint) — لا يُقبل إلا من خدمات الإشعارات الحقيقية.
// الخادم يرسل طلباً إلى هذا العنوان مع كل تذكير. لو قبلنا أي عنوان، لاستطاع
// مستخدم أن يجعل خادمنا يرسل طلبات إلى أي مكان يختاره (SSRF): خادم داخلي، أو
// موقع يريد إغراقه. المتصفحات كلها تعطي عناوين من هذه الخدمات الأربع فقط.
const PUSH_SERVICES = [
    /^fcm\.googleapis\.com$/,                 // Chrome، Android، Opera، Samsung
    /^android\.googleapis\.com$/,             // اشتراكات Chrome القديمة
    /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, // Firefox
    /^[a-z0-9-]+\.notify\.windows\.com$/,     // Edge على Windows
    /^([a-z0-9-]+\.)*push\.apple\.com$/,      // Safari على iPhone وMac
];

// مفاتيح التشفير كما يولّدها المتصفح: base64url بطول ثابت تقريباً
const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;

function pushSubscriptionError({ endpoint, keys } = {}) {
    if (typeof endpoint !== "string" || endpoint.length > 1024) return "عنوان الإشعارات غير صالح";
    let url;
    try { url = new URL(endpoint); } catch { return "عنوان الإشعارات غير صالح"; }
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443"))
        return "عنوان الإشعارات غير صالح";
    if (!PUSH_SERVICES.some((re) => re.test(url.hostname))) return "خدمة الإشعارات غير معروفة";
    const { p256dh, auth } = keys || {};
    if (typeof p256dh !== "string" || !B64URL.test(p256dh) || p256dh.length < 80 || p256dh.length > 100)
        return "مفتاح الإشعارات غير صالح";
    if (typeof auth !== "string" || !B64URL.test(auth) || auth.length < 16 || auth.length > 32)
        return "مفتاح الإشعارات غير صالح";
    return null;
}

module.exports = { pushSubscriptionError };
