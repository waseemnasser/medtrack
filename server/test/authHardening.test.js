// التوكن: Bearer فقط، وخوارزمية HS256 فقط. تشغيلها: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
require("dotenv").config();
const auth = require("../middleware/auth");

async function status(authorization) {
    let code = 200, passed = false;
    const req = { headers: authorization === undefined ? {} : { authorization } };
    const res = { set() { }, status: (s) => { code = s; return { json() { } }; } };
    await auth(req, res, () => { passed = true; });
    return passed ? 200 : code;
}

test("missing or non-Bearer header is rejected", async () => {
    assert.equal(await status(undefined), 401);
    assert.equal(await status("Basic abc"), 401);
    assert.equal(await status("Bearer"), 401);
    const good = jwt.sign({ id: 1 }, process.env.JWT_SECRET);
    assert.equal(await status(good), 401);   // the token alone, without "Bearer "
});

test("unsigned (alg none) and other-algorithm tokens are rejected", async () => {
    const none = jwt.sign({ id: 1, pv: 0 }, null, { algorithm: "none" });
    assert.equal(await status(`Bearer ${none}`), 401);
    const hs512 = jwt.sign({ id: 1, pv: 0 }, process.env.JWT_SECRET, { algorithm: "HS512" });
    assert.equal(await status(`Bearer ${hs512}`), 401);
});
