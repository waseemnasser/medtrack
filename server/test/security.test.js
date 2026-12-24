// CORS، JSON فقط، وحدود الطلبات (security.js). تشغيلها: npm test
const { test, before, after, describe } = require("node:test");
const assert = require("node:assert/strict");
require("dotenv").config({ quiet: true });
const pool = require("../db");
const app = require("../index");
const { allowedOrigins } = require("../security");

const APP = "https://waseemnasser.github.io";

describe("security middleware", () => {
    let server, base;
    before(() => {
        server = app.listen(0);
        base = `http://127.0.0.1:${server.address().port}/api`;
    });
    after(async () => {
        server.close();
        await pool.end();
    });

    const post = (path, body, headers = {}) => fetch(base + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: typeof body === "string" ? body : JSON.stringify(body),
    });

    test("a site that is not allowed is refused outright", async () => {
        const pre = await fetch(`${base}/members`, {
            method: "OPTIONS",
            headers: { Origin: "https://evil.example", "Access-Control-Request-Method": "GET" },
        });
        assert.equal(pre.status, 403);
        assert.equal(pre.headers.get("access-control-allow-origin"), null);
        const r = await post("/auth/login", { email: "a@b.c", password: "x" }, { Origin: "https://evil.example" });
        assert.equal(r.status, 403);
    });

    test("the app's own site gets only the headers and methods it uses", async () => {
        const pre = await fetch(`${base}/members`, {
            method: "OPTIONS",
            headers: {
                Origin: APP,
                "Access-Control-Request-Method": "PUT",
                "Access-Control-Request-Headers": "authorization,x-evil",
            },
        });
        assert.equal(pre.status, 204);
        assert.equal(pre.headers.get("access-control-allow-origin"), APP);
        assert.equal(pre.headers.get("access-control-allow-headers"), "Content-Type,Authorization");
        assert.equal(pre.headers.get("access-control-allow-methods"), "GET,POST,PUT,PATCH,DELETE");
        assert.equal(pre.headers.get("access-control-allow-credentials"), null);
        assert.equal(pre.headers.get("access-control-max-age"), "600");
    });

    test("every API response carries the security headers and is never cached", async () => {
        const r = await fetch(`${base}/health`, { headers: { Origin: APP } });
        const h = (k) => r.headers.get(k);
        assert.equal(h("content-security-policy"), "default-src 'none';frame-ancestors 'none';base-uri 'none';form-action 'none'");
        assert.equal(h("x-frame-options"), "DENY");
        assert.equal(h("x-content-type-options"), "nosniff");
        assert.equal(h("referrer-policy"), "no-referrer");
        assert.match(h("strict-transport-security"), /max-age=63072000; includeSubDomains/);
        assert.equal(h("cache-control"), "no-store");
        assert.match(h("permissions-policy"), /camera=\(\)/);
        assert.equal(h("x-powered-by"), null);
        assert.equal(h("etag"), null);
    });

    test("localhost is allowed only on a development machine", () => {
        assert.ok(allowedOrigins({}).has("http://localhost:5173"));
        assert.ok(!allowedOrigins({ RENDER: "true" }).has("http://localhost:5173"));
        assert.ok(!allowedOrigins({ PUBLIC_URL: "https://nabd.example" }).has("http://localhost:5173"));
        assert.ok(allowedOrigins({ RENDER: "true" }).has(APP));
        assert.ok(allowedOrigins({ RENDER: "true", CLIENT_ORIGINS: "https://a.example, https://b.example" }).has("https://b.example"));
    });

    test("a body that is not JSON is refused, and a missing body is a 400, not a crash", async () => {
        const plain = await post("/auth/forgot-password", '{"email":"a@b.c"}', { "Content-Type": "text/plain" });
        assert.equal(plain.status, 415);
        const form = await post("/auth/login", "email=a&password=b", { "Content-Type": "application/x-www-form-urlencoded" });
        assert.equal(form.status, 415);
        const empty = await fetch(`${base}/auth/forgot-password`, { method: "POST" });
        assert.equal(empty.status, 400);
    });

    test("password guessing on one account stops after 10 failures, other accounts unaffected", async () => {
        const email = `nobody-${Date.now()}@nabd.test`;
        for (let i = 0; i < 10; i++) {
            const r = await post("/auth/login", { email, password: `wrong-${i}` });
            assert.equal(r.status, 400, `attempt ${i + 1}`);
        }
        // نفس الحساب بحروف كبيرة: نفس الحد
        const blocked = await post("/auth/login", { email: email.toUpperCase(), password: "wrong" });
        assert.equal(blocked.status, 429);
        assert.match((await blocked.json()).error, /ربع ساعة/);
        const other = await post("/auth/login", { email: `other-${Date.now()}@nabd.test`, password: "wrong" });
        assert.equal(other.status, 400);
    });

    test("one inbox gets at most 5 mail requests an hour", async () => {
        const email = `inbox-${Date.now()}@nabd.test`;
        for (let i = 0; i < 5; i++) assert.equal((await post("/auth/forgot-password", { email })).status, 200);
        assert.equal((await post("/auth/forgot-password", { email })).status, 429);
    });
});
