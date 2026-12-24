// تنظيف النماذج (sanitize.js). تشغيلها: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { cleanText, sanitizeBody } = require("../sanitize");

function run(body) {
    const req = { body };
    let status = 200, out;
    const res = { status: (s) => { status = s; return { json: (j) => { out = j; } }; } };
    sanitizeBody(req, res, () => { out = req.body; });
    return { status, body: out };
}

test("HTML tags and event handlers are removed", () => {
    assert.equal(cleanText("<script>alert(1)</script>بانادول"), "alert(1)بانادول");
    assert.equal(cleanText('<img src=x onerror="alert(1)">'), "");
    // تهرّب بوسم داخل وسم: لا يبقى أي «<» يصنع وسماً
    for (const trick of ["<scr<script>ipt>alert(1)", "<<script>script>alert(1)", "<img<img src=x>src=x onerror=alert(1)>"])
        assert.ok(!cleanText(trick).includes("<"), trick);
    assert.equal(cleanText("<!-- x -->ملاحظة"), "ملاحظة");
    assert.equal(cleanText("<svg/onload=alert(1)"), "");
});

test("ordinary text that contains < stays as typed", () => {
    assert.equal(cleanText("أقل من < 5 سنوات"), "أقل من < 5 سنوات");
    assert.equal(cleanText("2<3 و 5>4"), "2<3 و 5>4");
    assert.equal(cleanText("مرتين يومياً\nبعد الأكل"), "مرتين يومياً\nبعد الأكل");
});

test("control and direction-override characters are removed", () => {
    assert.equal(cleanText("باراسيتامول\u0000\u0007"), "باراسيتامول");
    assert.equal(cleanText("abc‮dcba"), "abcdcba");
});

test("passwords and codes are never altered", () => {
    const r = run({ password: "<b>pass\u0000word</b>", code: "123456" });
    assert.deepEqual(r.body, { password: "<b>pass\u0000word</b>", code: "123456" });
});

test("too-long fields are rejected with the field's name", () => {
    const r = run({ name: "أ".repeat(121) });
    assert.equal(r.status, 400);
    assert.match(r.body.error, /الاسم/);
    assert.equal(run({ name: "أ".repeat(120) }).status, 200);
});

test("nested items are cleaned and limited too", () => {
    const r = run({ items: [{ name: "<b>أمي</b>", phone: "0999999999" }] });
    assert.deepEqual(r.body, { items: [{ name: "أمي", phone: "0999999999" }] });
    assert.equal(run({ items: [{ reaction: "x".repeat(121) }] }).status, 400);
    assert.equal(run({ items: Array(51).fill({}) }).status, 400);
});

test("an object or array where text belongs is rejected", () => {
    assert.equal(run({ name: { $gt: "" } }).status, 400);
    assert.equal(run({ password: ["a", "b"] }).status, 400);
    assert.equal(run({ email: ["a@b.c"] }).status, 400);
});

test("prototype keys are dropped", () => {
    const r = run(JSON.parse('{"name":"x","__proto__":{"admin":true}}'));
    assert.equal(r.status, 200);
    assert.equal({}.admin, undefined);
    assert.equal(r.body.admin, undefined);
});
