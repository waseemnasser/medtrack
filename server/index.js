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

// تحديثات قاعدة البيانات أولاً، ثم المجدول والخادم
require("./migrate")()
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