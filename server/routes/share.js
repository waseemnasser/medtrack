const express = require("express");
const crypto = require("crypto");
const QRCode = require("qrcode");
const pool = require("../db");
const { listAllergies } = require("../allergy");
const { shareLimiter } = require("../security");
const { adherence } = require("../adherence");
const { courses, daysBetween } = require("../course");
const { todayStr } = require("../supply");
const auth = require("../middleware/auth");

const router = express.Router();
const sha256 = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");

/* ========== 1) إنشاء رابط مشاركة — يتطلب تسجيل دخول ========== */
router.post("/:memberId", auth, async (req, res) => {
    try {
        const { memberId } = req.params;
        // المدد التي تعرضها الواجهة فقط (Emergency.jsx): لا رابط عام يعيش سنوات
        const hours = [24, 72, 168].includes(Number(req.body.hours)) ? Number(req.body.hours) : 24;

        // تأكد أن هذا الفرد يتبع للمستخدم الحالي
        const own = await pool.query(
            "SELECT * FROM members WHERE id = $1 AND user_id = $2",
            [memberId, req.userId]
        );
        if (own.rows.length === 0) {
            return res.status(404).json({ error: "هذا الفرد غير موجود" });
        }

        // الرابط يحمل الرمز، والقاعدة تحفظ بصمته فقط (SHA-256)
        const token = crypto.randomBytes(16).toString("hex");

        const result = await pool.query(
            `INSERT INTO share_links (member_id, user_id, token, expires_at)
       VALUES ($1, $2, $3, NOW() + ($4 || ' hours')::interval)
       RETURNING expires_at`,
            [memberId, req.userId, sha256(token), String(hours)]
        );

        const base = process.env.PUBLIC_URL || "http://localhost:5173";
        const url = `${base}/share/${token}`;
        const qr_data_url = await QRCode.toDataURL(url);

        res.status(201).json({
            url,
            expires_at: result.rows[0].expires_at,
            qr_data_url,
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "خطأ في إنشاء رابط المشاركة" });
    }
});

/* ========== 2) فتح الرابط — عام، بدون تسجيل دخول ========== */
router.get("/:token", shareLimiter, async (req, res) => {
    try {
        const link = await pool.query(
            "SELECT * FROM share_links WHERE token = $1",
            [sha256(req.params.token)]
        );
        if (link.rows.length === 0) {
            return res.status(404).json({ error: "رابط غير صحيح" });
        }
        if (new Date(link.rows[0].expires_at) < new Date()) {
            return res.status(410).json({ error: "انتهت صلاحية هذا الرابط" });
        }

        const memberId = link.rows[0].member_id;

        const member = await pool.query(
            "SELECT id, name, birth_date, chronic_conditions, allergies, blood_type, gender, emergency_notes FROM members WHERE id = $1",
            [memberId]
        );

        // الأدوية الفعّالة فقط، مع استثناء الأدوية الخاصة
        const meds = await pool.query(
            `SELECT m.id, m.name, m.active_ingredient, m.strength, m.form,
              m.instructions, m.start_date, m.end_date, m.units_per_dose,
              COALESCE(
                json_agg(json_build_object('time_of_day', ds.time_of_day,
                                           'days_of_week', ds.days_of_week))
                FILTER (WHERE ds.id IS NOT NULL), '[]'
              ) AS schedules
       FROM medications m
       LEFT JOIN dose_schedules ds ON ds.medication_id = m.id
       WHERE m.member_id = $1
         AND COALESCE(m.is_private, FALSE) = FALSE
         AND COALESCE(m.is_active, TRUE) = TRUE
       GROUP BY m.id
       ORDER BY m.id DESC`,
            [memberId]
        );

        const appts = await pool.query(
            `SELECT id, title, doctor_name, location, scheduled_at, notes
       FROM appointments
       WHERE member_id = $1 AND scheduled_at >= NOW()
       ORDER BY scheduled_at ASC`,
            [memberId]
        );

        const logs = await pool.query(
            `SELECT dl.id, dl.scheduled_at, dl.confirmed_at, dl.status,
              m.name AS medication_name
       FROM dose_logs dl
       JOIN medications m ON m.id = dl.medication_id
       WHERE m.member_id = $1
         AND COALESCE(m.is_private, FALSE) = FALSE
       ORDER BY dl.scheduled_at DESC
       LIMIT 50`,
            [memberId]
        );

        // أرقام الطوارئ: الرابط هو رمز QR في بطاقة الطوارئ، ومن يمسحه
        // قد يكون مسعفاً يحتاج أن يتصل بالأهل
        const contacts = await pool.query(
            "SELECT id, name, phone, relation FROM emergency_contacts WHERE member_id = $1 ORDER BY position, id",
            [memberId]
        );

        // الحساسية منظّمة مع شدّتها ونوع التفاعل — أهم ما يقرؤه الطبيب
        const allergies = (await listAllergies(pool, memberId)).map((x) => ({
            label: x.label,
            kind: x.kind,
            latin: x.kind === "class" ? x.class_name : x.kind === "ingredient" ? x.ingredient_name : null,
            severity: x.severity,
            reaction: x.reaction,
        }));

        // الكورسات (بلا الخاصة): تقدّم الجارية، والتي أُوقفت قبل نهايتها آخر ٣٠ يوماً
        const progress = await courses(pool, { memberId, includePrivate: false });
        for (const m of meds.rows) m.course = progress.get(m.id)?.course || null;
        const stoppedEarly = [...progress.values()]
            .filter(({ course: c }) => c.status === "stopped_early"
                && daysBetween(c.stopped_on, todayStr()) <= 30)
            .map(({ medication_id, name, strength, course }) => ({ id: medication_id, name, strength, course }));

        res.json({
            member: member.rows[0],
            allergies,
            contacts: contacts.rows,
            // الالتزام آخر ٣٠ يوماً، بلا الأدوية الخاصة
            adherence: await adherence(pool, memberId, 30, { includePrivate: false }),
            medications: meds.rows,
            stopped_courses: stoppedEarly,
            upcoming_appointments: appts.rows,
            self_reported_confirmations: logs.rows,
            note: "هذه البيانات مُدخلة من قبل المستخدم نفسه (سجل تأكيد ذاتي) وليست سجلاً طبياً موثقاً.",
            expires_at: link.rows[0].expires_at,
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "خطأ في قراءة بيانات المشاركة" });
    }
});

module.exports = router;