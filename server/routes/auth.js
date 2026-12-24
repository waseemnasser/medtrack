const express = require("express");
const crypto = require("crypto");
const pool = require("../db");
const auth = require("../middleware/auth");
const { signSession } = require("../middleware/auth");
const { sendMail } = require("../mailer");
const { checkEmail, normalizeEmail } = require("../emailCheck");
const { issueCode, verifyCode } = require("../emailVerify");
const { hashPassword, verifyPassword, passwordLengthError, dummyHash } = require("../passwords");

const router = express.Router();

const RESET_MINUTES = 30;
// رمز الاستعادة لا يُحفظ كما هو: من يقرأ القاعدة لا يستطيع استعماله
const sha256 = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");

router.post("/register", async (req, res) => {
    const { name, password } = req.body;
    const email = normalizeEmail(req.body.email);

    if (!name || !email || !password)
        return res.status(400).json({ error: "كل الحقول مطلوبة" });
    const badPassword = passwordLengthError(password);
    if (badPassword) return res.status(400).json({ error: badPassword });

    // صيغة، خطأ كتابة في نطاق مشهور، بريد مؤقت، نطاق لا يستقبل بريداً (emailCheck.js)
    const bad = await checkEmail(email, { allowTypo: req.body.keep_email === true });
    if (bad) return res.status(400).json(bad);

    try {
        const exists = await pool.query(
            "SELECT id, email_verified_at FROM users WHERE LOWER(email) = $1 ORDER BY id LIMIT 1",
            [email]
        );
        const hash = await hashPassword(password);
        let user;
        if (exists.rows.length && exists.rows[0].email_verified_at) {
            return res.status(400).json({ error: "هذا البريد مسجل مسبقاً" });
        } else if (exists.rows.length) {
            // حساب بهذا البريد لم يُؤكَّد قط: ربما كتبه غيرك خطأً. التسجيل من جديد
            // يحلّ محله، والرمز يذهب إلى صاحب البريد وحده — فلا يُحجز بريد أحد.
            user = (await pool.query(
                `UPDATE users SET name = $2, password_hash = $3, password_version = password_version + 1
                  WHERE id = $1 RETURNING id, name, email`,
                [exists.rows[0].id, name, hash]
            )).rows[0];
        } else {
            user = (await pool.query(
                "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email",
                [name, email, hash]
            )).rows[0];
        }

        // لا توكن بعد: الدخول بعد كتابة الرمز (POST /verify-email)
        let mailFailed = false;
        try {
            await issueCode(user, { force: true });
        } catch (err) {
            console.error("[auth] verification mail:", err.message);
            mailFailed = true;
        }
        res.status(201).json({ pending: true, email: user.email, mail_failed: mailFailed });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// الرمز من البريد ← الحساب مؤكَّد، ويدخل صاحبه
router.post("/verify-email", async (req, res) => {
    const { email, code } = req.body;
    if (!email || !code) return res.status(400).json({ error: "اكتب الرمز الذي وصلك" });
    try {
        const r = await verifyCode(email, code);
        if (r.error) return res.status(400).json({ error: r.error, expired: Boolean(r.expired) });
        const user = r.user;
        res.json({ token: signSession(user), user: { id: user.id, name: user.name, email: user.email } });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// «أرسل الرمز مجدداً»: الرد نفسه دائماً — لا نكشف أي البُرُد لها حسابات.
// لا يُرسل رمز ثانٍ قبل مرور دقيقة على الأول.
router.post("/resend-code", async (req, res) => {
    res.json({ ok: true });
    try {
        const u = await pool.query(
            `SELECT id, name, email FROM users
              WHERE LOWER(email) = LOWER($1) AND email_verified_at IS NULL ORDER BY id LIMIT 1`,
            [String(req.body.email || "").trim()]
        );
        if (u.rows.length) await issueCode(u.rows[0]);
    } catch (err) {
        console.error("[auth] resend-code:", err.message);
    }
});

router.post("/login", async (req, res) => {
    const { email, password } = req.body;
    try {
        // بلا حساسية لحالة الأحرف: Name@Gmail.com هو name@gmail.com
        const result = await pool.query(
            "SELECT * FROM users WHERE LOWER(email) = LOWER($1) ORDER BY id LIMIT 1",
            [String(email || "").trim()]
        );
        const user = result.rows[0];
        const { ok, needsRehash } = await verifyPassword(String(password || ""), user ? user.password_hash : await dummyHash());
        if (!user || !ok)
            return res.status(400).json({ error: "البريد أو كلمة المرور غير صحيحة" });

        // بصمة قديمة (bcrypt، أو Argon2 بإعدادات أضعف): كلمة المرور الصحيحة بين يدينا
        // الآن فقط، فنعيد كتابتها بالطريقة الحالية. لا تُمسّ إن تغيّرت في الأثناء
        if (needsRehash) {
            await pool.query("UPDATE users SET password_hash = $2 WHERE id = $1 AND password_hash = $3",
                [user.id, await hashPassword(String(password)), user.password_hash]);
        }

        // كلمة المرور صحيحة لكن البريد لم يُؤكَّد: رمز جديد (إن مضت دقيقة) وصفحة التأكيد
        if (!user.email_verified_at) {
            await issueCode(user).catch((err) => console.error("[auth] verification mail:", err.message));
            return res.status(403).json({
                error: "أكّد بريدك أولاً: أرسلنا رمزاً من 6 أرقام إلى بريدك.",
                code: "EMAIL_UNVERIFIED",
                email: user.email,
            });
        }

        res.json({ token: signSession(user), user: { id: user.id, name: user.name, email: user.email } });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// الحساب الحالي — الاسم في زاوية التطبيق
router.get("/me", auth, async (req, res) => {
    try {
        const r = await pool.query("SELECT id, name, email FROM users WHERE id = $1", [req.userId]);
        if (!r.rows.length) return res.status(404).json({ error: "الحساب غير موجود" });
        res.json(r.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// كلمة مرور جديدة: تُحفظ، ويرتفع الإصدار فتخرج الجلسات الأخرى، وتُلغى روابط
// الاستعادة المعلّقة. يُرجع المستخدم ليصنع منه توكن هذا الجهاز.
async function setPassword(client, userId, password) {
    const hash = await hashPassword(password);
    const r = await client.query(
        `UPDATE users SET password_hash = $2, password_version = password_version + 1
          WHERE id = $1 RETURNING id, password_version`,
        [userId, hash]
    );
    await client.query("DELETE FROM password_resets WHERE user_id = $1", [userId]);
    return r.rows[0];
}

// تغيير كلمة المرور من صفحة الحساب: القديمة أولاً
router.post("/change-password", auth, async (req, res) => {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password)
        return res.status(400).json({ error: "كل الحقول مطلوبة" });
    const badPassword = passwordLengthError(new_password);
    if (badPassword) return res.status(400).json({ error: badPassword });
    if (new_password === current_password)
        return res.status(400).json({ error: "كلمة المرور الجديدة هي نفسها الحالية" });

    try {
        const r = await pool.query("SELECT password_hash FROM users WHERE id = $1", [req.userId]);
        if (!r.rows.length) return res.status(404).json({ error: "الحساب غير موجود" });
        if (!(await verifyPassword(String(current_password), r.rows[0].password_hash)).ok)
            return res.status(400).json({ error: "كلمة المرور الحالية غير صحيحة" });

        const user = await setPassword(pool, req.userId, new_password);
        // هذا الجهاز يبقى داخلاً بتوكن جديد، والأجهزة الأخرى تخرج
        res.json({ token: signSession(user) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// «نسيت كلمة المرور»: الرد نفسه دائماً، سواء كان البريد مسجلاً أم لا —
// لا نكشف لأحد أي البُرُد عندنا حسابات. والبريد يُرسل في الخلفية، فلا
// يكشف زمن الرد شيئاً أيضاً.
router.post("/forgot-password", async (req, res) => {
    const email = String(req.body.email || "").trim();
    if (!email) return res.status(400).json({ error: "اكتب بريدك الإلكتروني" });

    res.json({ ok: true });

    try {
        const u = await pool.query(
            "SELECT id, name, email FROM users WHERE LOWER(email) = LOWER($1) ORDER BY id LIMIT 1",
            [email]
        );
        if (!u.rows.length) return;
        const user = u.rows[0];

        const token = crypto.randomBytes(32).toString("base64url");
        // رابط واحد صالح في كل وقت: طلب جديد يلغي ما قبله
        await pool.query("DELETE FROM password_resets WHERE user_id = $1", [user.id]);
        await pool.query(
            `INSERT INTO password_resets (user_id, token_hash, expires_at)
             VALUES ($1, $2, now() + make_interval(mins => $3))`,
            [user.id, sha256(token), RESET_MINUTES]
        );

        const base = (process.env.PUBLIC_URL || "http://localhost:5173").replace(/\/$/, "");
        const link = `${base}/reset-password?token=${token}`;
        await sendMail({
            to: user.email,
            subject: "استعادة كلمة المرور — نبض",
            text: `مرحباً ${user.name}،\n\nلتعيين كلمة مرور جديدة افتح هذا الرابط خلال ${RESET_MINUTES} دقيقة:\n${link}\n\nإن لم تطلب ذلك فتجاهل هذه الرسالة، وكلمة مرورك لن تتغيّر.`,
            html: `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:15px;line-height:1.8;color:#0b3b37">
<p>مرحباً ${escapeHtml(user.name)}،</p>
<p>لتعيين كلمة مرور جديدة لحسابك في نبض اضغط الزر خلال ${RESET_MINUTES} دقيقة:</p>
<p><a href="${link}" style="display:inline-block;background:#0F766E;color:#fff;text-decoration:none;padding:10px 22px;border-radius:10px;font-weight:bold">تعيين كلمة مرور جديدة</a></p>
<p style="font-size:13px;color:#557">أو انسخ الرابط: <span dir="ltr">${link}</span></p>
<p style="font-size:13px;color:#557">إن لم تطلب ذلك فتجاهل هذه الرسالة، وكلمة مرورك لن تتغيّر.</p>
</div>`,
        });
    } catch (err) {
        console.error("[auth] forgot-password:", err.message);
    }
});

// الرابط من البريد: كلمة مرور جديدة، مرة واحدة، قبل انتهاء الرابط
router.post("/reset-password", async (req, res) => {
    const { token, new_password } = req.body;
    if (!token) return res.status(400).json({ error: "الرابط ناقص. اطلب رابطاً جديداً." });
    const badPassword = passwordLengthError(new_password);
    if (badPassword) return res.status(400).json({ error: badPassword });

    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        // FOR UPDATE: ضغطتان متزامنتان على الرابط نفسه لا تستعملانه مرتين
        const r = await client.query(
            `SELECT id, user_id FROM password_resets
              WHERE token_hash = $1 AND expires_at > now()
              FOR UPDATE`,
            [sha256(token)]
        );
        if (!r.rows.length) {
            await client.query("ROLLBACK");
            return res.status(400).json({ error: "الرابط منتهٍ أو استُعمل من قبل. اطلب رابطاً جديداً." });
        }
        await setPassword(client, r.rows[0].user_id, new_password);
        // فتح رابط البريد يثبت ملكية البريد أيضاً: حساب لم يُؤكَّد يصير مؤكَّداً
        await client.query(
            "UPDATE users SET email_verified_at = now() WHERE id = $1 AND email_verified_at IS NULL",
            [r.rows[0].user_id]
        );
        await client.query("COMMIT");
        res.json({ ok: true });
    } catch (err) {
        await client.query("ROLLBACK").catch(() => { });
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

// «الخروج من كل الأجهزة»: كل توكن صدر لهذا الحساب يسقط فوراً (يحمل إصدار
// الجلسة pv، middleware/auth.js)، حتى توكن نُسخ من جهاز ما. ولا تبقى أجهزة
// مربوطة بالتذكيرات: إشعاراتها فيها أسماء أدوية
router.post("/logout-all", auth, async (req, res) => {
    try {
        await pool.query("UPDATE users SET password_version = password_version + 1 WHERE id = $1", [req.userId]);
        await pool.query("DELETE FROM push_subscriptions WHERE user_id = $1", [req.userId]);
        res.json({ ok: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// حذف الحساب نهائياً، بكلمة المرور: الجلسة وحدها (جهاز مفتوح، توكن مسروق) لا تكفي.
// القاعدة تحذف معه كل ما يخصّه (ON DELETE CASCADE): الأفراد، الأدوية، الجرعات،
// المواعيد، الحساسية، جهات الطوارئ، روابط المشاركة، الأجهزة، الإشعارات
router.delete("/account", auth, async (req, res) => {
    const password = req.body.password;
    if (!password) return res.status(400).json({ error: "اكتب كلمة المرور لتأكيد الحذف" });
    try {
        const r = await pool.query("SELECT name, email, password_hash FROM users WHERE id = $1", [req.userId]);
        const user = r.rows[0];
        if (!user) return res.status(404).json({ error: "الحساب غير موجود" });
        if (!(await verifyPassword(String(password), user.password_hash)).ok)
            return res.status(400).json({ error: "كلمة المرور غير صحيحة" });

        await pool.query("DELETE FROM users WHERE id = $1", [req.userId]);
        res.json({ ok: true });

        // تنبيه لصاحب البريد: إن لم يكن هو من حذف، يعرف فوراً
        sendMail({
            to: user.email,
            subject: "حُذف حسابك في نبض",
            text: `مرحباً ${user.name}،\n\nحُذف حسابك في نبض وكل بياناته نهائياً بناءً على طلبك.\n\nإن لم تكن أنت من طلب ذلك، أنشئ حساباً جديداً وغيّر كلمة مرور بريدك.`,
            html: `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:15px;line-height:1.8;color:#0b3b37">
<p>مرحباً ${escapeHtml(user.name)}،</p>
<p>حُذف حسابك في نبض وكل بياناته نهائياً بناءً على طلبك.</p>
<p style="font-size:13px;color:#557">إن لم تكن أنت من طلب ذلك، أنشئ حساباً جديداً وغيّر كلمة مرور بريدك.</p>
</div>`,
        }).catch((err) => console.error("[auth] delete-account mail:", err.message));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

module.exports = router;
