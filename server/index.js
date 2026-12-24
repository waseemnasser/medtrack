const express = require("express");
const pool = require("./db");
const { applySecurity } = require("./security");
require("dotenv").config();
require("./env").assertEnv();

const app = express();

// ترويسات الأمان، العناوين المسموح لها، وحدّ المحاولات (security.js)
applySecurity(app);
// لا نقبل طلبات ضخمة: أكبر نموذج في التطبيق أقل من هذا بكثير
app.use(express.json({ limit: "100kb" }));
// كل نص من النماذج يُنظَّف ويُحدّ طوله قبل أي مسار (sanitize.js)
app.use(require("./sanitize").sanitizeBody);

// نص أخطاء قاعدة البيانات (أسماء جداول، أعمدة، قيود) لا يصل إلى المتصفح:
// يُسجَّل في سجل الخادم، والمستخدم يرى رسالة عامة
const SERVER_ERROR = "حدث خطأ في الخادم، حاول مرة أخرى";
app.use((req, res, next) => {
    const json = res.json.bind(res);
    res.json = (body) => {
        if (res.statusCode === 500 && body?.error && body.error !== SERVER_ERROR) {
            console.error(`[${req.method} ${req.baseUrl}${req.path}]`, body.error);
            body = { error: SERVER_ERROR };
        }
        return json(body);
    };
    next();
});

app.use("/api/auth", require("./routes/auth"));
app.use("/api/members", require("./routes/members"));
app.use("/api/medications", require("./routes/medications"));
app.use("/api/catalog", require("./routes/catalog"));
app.use("/api/doses", require("./routes/doses"));
app.use("/api/appointments", require("./routes/appointments"));
app.use("/api/share", require("./routes/share"));
app.use("/api/push", require("./routes/push"));
app.use("/api/notifications", require("./routes/notifications"));

app.get("/api/health", async (req, res) => {
    const result = await pool.query("SELECT NOW()");
    res.json({ ok: true, time: result.rows[0].now });
});

// أي خطأ لم يُلتقط في مسار (مثل رقم غير صالح في الرابط): JSON بلا تفاصيل داخلية
app.use((err, req, res, next) => {
    const status = err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status === 500) console.error(`[${req.method} ${req.baseUrl}${req.path}]`, err.message);
    res.status(status).json({ error: status === 500 ? SERVER_ERROR : "طلب غير صالح" });
});

module.exports = app;   // الاختبارات تشغّل التطبيق بنفسها (test/isolation.test.js)

// تحديثات قاعدة البيانات أولاً، ثم المجدول والخادم — عند التشغيل المباشر فقط
if (require.main === module) require("./migrate")()
    .then(() => {
        require("./push").startScheduler();
        // الاستضافة تحدد المنفذ بنفسها (PORT)، ومحلياً ٥٠٠٠
        const port = process.env.PORT || 5000;
        app.listen(port, () => console.log(`Server running on port ${port}`));
    })
    .catch((err) => {
        console.error("تعذّر تحديث قاعدة البيانات:", err.message);
        process.exit(1);
    });