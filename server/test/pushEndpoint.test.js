// عناوين الإشعارات: خدمات الإشعارات الحقيقية فقط، فلا يُستعمل الخادم لإرسال طلبات
// إلى عنوان يختاره مستخدم (SSRF). تشغيلها: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { pushSubscriptionError } = require("../pushEndpoint");

const keys = { p256dh: "B" + "A".repeat(86), auth: "a".repeat(22) };
const sub = (endpoint, k = keys) => pushSubscriptionError({ endpoint, keys: k });

test("real browser push services are accepted", () => {
    for (const endpoint of [
        "https://fcm.googleapis.com/fcm/send/dQw4w9WgXcQ:APA91bH",                 // Chrome
        "https://updates.push.services.mozilla.com/wpush/v2/gAAAAABk",             // Firefox
        "https://wns2-am3p.notify.windows.com/w/?token=BQYAAAD",                   // Edge
        "https://web.push.apple.com/QGuQyavXutnMH",                                // Safari
    ]) assert.equal(sub(endpoint), null, endpoint);
});

test("any other address is refused", () => {
    for (const endpoint of [
        "https://evil.example/collect",
        "https://169.254.169.254/latest/meta-data/",          // cloud metadata
        "https://localhost/admin",
        "https://127.0.0.1:5432/",
        "http://fcm.googleapis.com/fcm/send/x",               // not https
        "https://fcm.googleapis.com.evil.example/x",          // look-alike host
        "https://evilfcm.googleapis.com/x",
        "https://notify.windows.com.evil.example/x",
        "https://user:pass@fcm.googleapis.com/x",             // credentials in URL
        "https://fcm.googleapis.com:8443/x",                  // other port
        "file:///etc/passwd",
        "not a url",
        "https://fcm.googleapis.com/" + "x".repeat(1100),     // absurdly long
    ]) assert.ok(sub(endpoint), `should refuse ${endpoint.slice(0, 60)}`);
});

test("keys must look like real browser keys", () => {
    const ok = "https://fcm.googleapis.com/fcm/send/x";
    assert.ok(sub(ok, { p256dh: "short", auth: keys.auth }));
    assert.ok(sub(ok, { p256dh: keys.p256dh, auth: "<script>" }));
    assert.ok(sub(ok, { p256dh: { $ne: "" }, auth: keys.auth }));
    assert.ok(sub(ok, null));
});
