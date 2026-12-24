// تخزين كلمات المرور: Argon2id، وترقية bcrypt القديم عند الدخول. تشغيلها: npm test
const { test, before, after, describe } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { hash, Algorithm } = require("@node-rs/argon2");
require("dotenv").config({ quiet: true });
const { hashPassword, verifyPassword, passwordLengthError, MAX_PASSWORD } = require("../passwords");

describe("password hashing", () => {
    test("new passwords are Argon2id with the OWASP settings and a fresh salt", async () => {
        const a = await hashPassword("correct-horse-1");
        const b = await hashPassword("correct-horse-1");
        assert.match(a, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
        assert.notEqual(a, b, "same password must not give the same hash");
        assert.deepEqual(await verifyPassword("correct-horse-1", a), { ok: true, needsRehash: false });
        assert.equal((await verifyPassword("correct-horse-2", a)).ok, false);
    });

    test("long Arabic passwords count in full (bcrypt read only the first 36 letters)", async () => {
        const base = "ك".repeat(40);
        const other = "ك".repeat(39) + "م";
        const old = await bcrypt.hash(base, 4);
        assert.equal(await bcrypt.compare(other, old), true, "bcrypt really does ignore the end");
        const current = await hashPassword(base);
        assert.equal((await verifyPassword(other, current)).ok, false);
        assert.equal((await verifyPassword(base, current)).ok, true);
    });

    test("old bcrypt hashes still log in and are marked for upgrade", async () => {
        const old = await bcrypt.hash("legacy-pass-1", 4);
        assert.deepEqual(await verifyPassword("legacy-pass-1", old), { ok: true, needsRehash: true });
        assert.deepEqual(await verifyPassword("wrong", old), { ok: false, needsRehash: false });
    });

    test("Argon2 hashes with weaker settings are marked for upgrade", async () => {
        const weak = await hash("pass-weak-1", { algorithm: Algorithm.Argon2id, memoryCost: 4096, timeCost: 1, parallelism: 1 });
        assert.deepEqual(await verifyPassword("pass-weak-1", weak), { ok: true, needsRehash: true });
    });

    test("empty, unknown or broken hashes never match", async () => {
        for (const stored of [null, "", "plain-text-password", "$argon2id$broken", "$2b$10$broken"])
            assert.equal((await verifyPassword("plain-text-password", stored)).ok, false, String(stored));
        assert.equal((await verifyPassword(undefined, await hashPassword("x".repeat(8)))).ok, false);
    });

    test("length rules: 8 to 128 characters", () => {
        assert.ok(passwordLengthError("1234567"));
        assert.equal(passwordLengthError("12345678"), null);
        assert.equal(passwordLengthError("x".repeat(MAX_PASSWORD)), null);
        assert.ok(passwordLengthError("x".repeat(MAX_PASSWORD + 1)));
        assert.ok(passwordLengthError(["12345678"]));
    });
});

describe("login upgrades old hashes", () => {
    const pool = require("../db");
    const migrate = require("../migrate");
    const app = require("../index");
    let server, base, user;
    const PASSWORD = "upgrade-me-1";
    const login = (password) => fetch(`${base}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email, password }),
    });

    before(async () => {
        await migrate();
        user = (await pool.query(
            `INSERT INTO users (name, email, password_hash, email_verified_at) VALUES ('ترقية', $1, $2, now())
             RETURNING id, email, password_hash, password_version`,
            [`upgrade-${Date.now()}@nabd.test`, await bcrypt.hash(PASSWORD, 4)])).rows[0];
        server = app.listen(0);
        base = `http://127.0.0.1:${server.address().port}/api`;
    });
    after(async () => {
        server?.close();
        await pool.query("DELETE FROM users WHERE id = $1", [user.id]);
        await pool.end();
    });

    test("a wrong password leaves the old hash alone", async () => {
        assert.equal((await login("not-the-password")).status, 400);
        const row = (await pool.query("SELECT password_hash FROM users WHERE id = $1", [user.id])).rows[0];
        assert.equal(row.password_hash, user.password_hash);
    });

    test("the first good login rewrites bcrypt as Argon2id, without logging anyone out", async () => {
        assert.equal((await login(PASSWORD)).status, 200);
        const row = (await pool.query("SELECT password_hash, password_version FROM users WHERE id = $1", [user.id])).rows[0];
        assert.match(row.password_hash, /^\$argon2id\$/);
        assert.equal(row.password_version, user.password_version, "sessions must survive the upgrade");
        assert.equal((await login(PASSWORD)).status, 200, "still logs in after the upgrade");
    });

    test("a 129-character password is refused at sign-up", async () => {
        const r = await fetch(`${base}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: "طويل", email: "long@gmail.com", password: "x".repeat(129) }),
        });
        assert.equal(r.status, 400);
        assert.match((await r.json()).error, /128/);
    });
});
