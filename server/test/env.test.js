const test = require("node:test");
const assert = require("node:assert");
const { checkEnv } = require("../env");

const base = { JWT_SECRET: "x".repeat(32), VAPID_PUBLIC: "p", VAPID_PRIVATE: "k", DB_PASSWORD: "pw" };

test("local env with all secrets passes", () => {
    assert.deepStrictEqual(checkEnv(base), { errors: [], warnings: [] });
});

test("missing or short JWT_SECRET is an error", () => {
    assert.strictEqual(checkEnv({ ...base, JWT_SECRET: undefined }).errors.length, 1);
    assert.strictEqual(checkEnv({ ...base, JWT_SECRET: "short" }).errors.length, 1);
});

test("missing VAPID keys is an error", () => {
    assert.strictEqual(checkEnv({ ...base, VAPID_PRIVATE: "" }).errors.length, 1);
});

test("deployed server needs DATABASE_URL and warns on missing origins and mail", () => {
    const r = checkEnv({ ...base, PUBLIC_URL: "https://nabd.example" });
    assert.strictEqual(r.errors.length, 1);
    assert.strictEqual(r.warnings.length, 4);   // TRUST_PROXY, CLIENT_ORIGINS, البريد، DATABASE_CA
});
