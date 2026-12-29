// فحص الكتالوغ: يقرأ جدول medicines_catalog من القاعدة نفسها (المحلية، أو
// المستضافة إن ضُبط DATABASE_URL) ويقول ما بقي بالضبط.
//
//     npm run check:catalog
//
// نُقل من data/audit/check_db.py (كان يفحص ملف CSV لا القاعدة). الفحوص الثمانية
// نفسها، لكن التكرار الظاهري يُفحص بقاعدة الدمج نفسها في catalogClean.js،
// وفيتامين د3 وب6 يُعرفان باسمهما في الكتالوغ أيضاً.
// المرجع: data/audit/eml_2022.csv (لائحة الأدوية الأساسية 2022).

const fs = require("fs");
const path = require("path");
const pool = require("../db");
const { nearDuplicateForm } = require("../catalogClean");

const EML_FILE = path.join(__dirname, "..", "..", "data", "audit", "eml_2022.csv");

function readCsv(file) {
    if (!fs.existsSync(file)) return [];
    const text = fs.readFileSync(file, "utf8").replace(/^﻿/, "");
    const rows = [];
    let row = [], cur = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quoted) {
            if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
            else if (c === '"') quoted = false;
            else cur += c;
        } else if (c === '"') quoted = true;
        else if (c === ",") { row.push(cur); cur = ""; }
        else if (c === "\n") { row.push(cur.replace(/\r$/, "")); rows.push(row); row = []; cur = ""; }
        else cur += c;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    const [head, ...data] = rows;
    return data.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((k, i) => [k, r[i] || ""])));
}

const STOP = new Set(["SODIUM", "NA", "HCL", "SULFATE", "SULPHATE", "ACETATE", "MALEATE", "TARTRATE",
    "CITRATE", "PHOSPHATE", "MESYLATE", "BESYLATE", "BESILATE", "FUMARATE", "SUCCINATE",
    "MONOHYDRATE", "ANHYDROUS", "DIHYDRATE", "DIPROPIONATE", "PROPIONATE", "VALERATE",
    "NITRATE", "CHLORIDE", "BROMIDE", "TRIHYDRATE"]);
const ALIAS = { ACICLOVIR: "ACYCLOVIR", CICLOSPORIN: "CYCLOSPORIN", COLECALCIFEROL: "CHOLECALCIFEROL", ISOSORBID: "ISOSORBIDE",
    // إملاء المرجع يختلف عن الكتالوغ، والدواء نفسه موجود
    CLOMIFENE: "CLOMIPHENE", GLYCERYL: "NITROGLYCERIN", PENICILAMINE: "PENICILLAMINE", RETINOL: "VITAMIN A" };
// أسماء في الكتالوغ أولها كلمة عامة («VITAMIN D3») تقابل اسماً علمياً في المرجع
const WHOLE = { "VITAMIN D3": "CHOLECALCIFEROL", "D3": "CHOLECALCIFEROL", "VITAMIN B6": "PYRIDOXINE", "B6": "PYRIDOXINE",
    "VITAMIN A": "VITAMIN A", "ACETYL CYSTEINE": "ACETYLCYSTEINE",
    // في المرجع اسم فئة لا مادة: HUMAN INSULIN-N متوسط المفعول، وLANTUS مديد المفعول
    "IINTERMEDIATE ACTING INSULIN": "INSULIN", "LONG ACTING INSULIN ANALOGUES": "INSULIN" };
const PRE = /^(R\.TAB\.?|R\.CTD\.?|G\.CAP\.?|GEL\.CAP\.?|I\.M\.INJ\.?|I\.V\.INJ\.?|INJ\.?|DROPS?|OF[\d.]+ML\.?|ENTERIC|BILAYER|BITAB|S\.R\.?|E\.C\.?)\s/i;
const FORMWORD = new Set(["BILAYER", "BITAB", "ENTERIC", "R.CTD", "R.TAB", "G.CAP", "FORT", "FORTE", "PLUS"]);

const norm = (s) => String(s || "").toUpperCase().replace(/\([^)]*\)/g, " ").replace(/[^A-Z0-9+ ]/g, " ").replace(/\s+/g, " ").trim();
function core(s) {
    const n = norm(s);
    if (WHOLE[n]) return WHOLE[n];
    const w = n.split(" ").filter((x) => x && !STOP.has(x));
    return w[0] || "";
}
const parts = (s, re = /\s*\+\s*/) => String(s || "").split(re).filter((p) => p.trim());

async function main() {
    const cat = (await pool.query(
        `SELECT id, brand_name, coalesce(name_ar,'') AS name_ar, coalesce(active_ingredient,'') AS active_ingredient,
                coalesce(strength,'') AS strength, coalesce(form,'') AS form, coalesce(manufacturer,'') AS manufacturer
         FROM medicines_catalog ORDER BY id`
    )).rows;
    const eml = readCsv(EML_FILE);
    const catset = new Set(cat.flatMap((r) => parts(r.active_ingredient).map(core)).filter(Boolean));
    const known = (c) => catset.has(c) || catset.has(ALIAS[c] || "");
    const results = [];
    const check = (name, ok, detail) => results.push({ ok, name, detail });
    const first = (list, f) => `${list.length} صفاً، أوّلها: ${f(list[0])}`;

    // ١ — لا بادئة شكل صيدلاني في خانة المادة الفعّالة
    const prefixed = cat.filter((r) => PRE.test(r.active_ingredient));
    check("لا بادئة شكل في المادة الفعّالة", !prefixed.length,
        prefixed.length ? first(prefixed, (r) => `#${r.id} ${r.brand_name}`) : "نظيف");

    // ٢ — لا كلمة شكل مكان المادة الفعّالة
    const formWord = cat.filter((r) => FORMWORD.has(r.active_ingredient.trim().toUpperCase()));
    check("لا كلمة شكل مكان مادة فعّالة", !formWord.length,
        formWord.length ? first(formWord, (r) => `#${r.id} ${r.brand_name}`) : "نظيف");

    // ٣ — لا عيار ضاع رقمه: «000 IU» من المصدر، أو الوحدة وحدها بعد أن حذف catalogClean الرقم الخاطئ
    // («IU/5 ML.» و«IU+125MG/TAB.» فيهما أرقام، لكن العيار لا يبدأ برقم)
    const broken = cat.filter((r) => r.strength && (!/^\s*[\d.]/.test(r.strength)
        || /^\s*0+(?!\.)\D/.test(r.strength) || /(?<![\d.])000(?!\d)/.test(r.strength)));
    check("لا عيار ينقصه رقمه (000)", !broken.length,
        broken.length ? first(broken, (r) => `#${r.id} ${r.brand_name} = ${r.strength}`) + " — data/audit/_strengths_to_verify.csv" : "نظيف");

    // ٤ — كل صف له اسم واسم عربي ومادة فعّالة وعيار
    const holes = ["brand_name", "name_ar", "active_ingredient", "strength"]
        .map((c) => [c, cat.filter((r) => !String(r[c] || "").trim()).length]).filter(([, n]) => n);
    check("لا خانة أساسية فارغة", !holes.length,
        holes.length ? "فراغ في: " + holes.map(([c, n]) => `${c} (${n})`).join("، ") : "نظيف");

    // ٥ — المواد اليومية الشائعة موجودة كلها
    const DAILY = ["LEVOTHYROXINE", "METFORMIN", "INSULIN", "BISOPROLOL", "AMLODIPINE", "ATORVASTATIN",
        "LOSARTAN", "VALSARTAN", "OMEPRAZOLE", "ACETYLSALICYLIC", "CLOPIDOGREL", "WARFARIN",
        "LEVETIRACETAM", "SERTRALINE", "QUETIAPINE", "SALBUTAMOL", "BUDESONIDE",
        "MONTELUKAST", "ALLOPURINOL", "FUROSEMIDE", "SPIRONOLACTONE", "PREDNISOLONE",
        "GLICLAZIDE", "SITAGLIPTIN", "TAMSULOSIN", "LEVODOPA", "GABAPENTIN", "PREGABALIN",
        "CHOLECALCIFEROL", "ISONIAZID", "RIFAMPICIN", "METHOTREXATE", "HYDROXYCHLOROQUINE",
        "AZATHIOPRINE", "CEFALEXIN", "TRIMETHOPRIM", "PYRIDOXINE"];
    const gone = DAILY.filter((d) => !known(d));
    check("كل الأدوية اليومية الحرجة موجودة", !gone.length,
        gone.length ? "ناقص: " + gone.join(", ") + " — data/audit/missing_medicines.csv" : `${DAILY.length}/${DAILY.length}`);

    // ٦ — تغطية لائحة الأدوية الأساسية داخل النطاق المنزلي ≥ ٨٠٪
    if (eml.length) {
        const SELF = /tablet|capsule|oral liquid|oral solution|oral powder|solid oral|inhalation|inhaler|transdermal|prefilled|pen|sublingual|syrup/i;
        const SKIP = /anaesthe|antidote|poisoning|vaccin|immunoglob|blood|radiocontrast|dialysis|disinfect|antiseptic|medical gas|diagnostic|neonate/i;
        const home = eml.filter((r) => SELF.test(r.dosage_and_strength) && !SKIP.test(r.section || ""));
        const has = (med) => parts(med, /\s*\+\s*|\s*\/\s*/).every((p) => !core(p) || known(core(p)));
        const covered = home.filter((r) => has(r.medicine)).length;
        const pct = home.length ? (100 * covered) / home.length : 0;
        check("تغطية الأدوية الأساسية المنزلية ≥ ٨٠٪", pct >= 80, `${covered}/${home.length} = ${Math.round(pct)}%`);
    } else {
        check("تغطية الأدوية الأساسية المنزلية ≥ ٨٠٪", false, "data/audit/eml_2022.csv غير موجود");
    }

    // ٧ — لا صفّين متطابقين في الأعمدة الستة
    const seen = new Set();
    let dup = 0;
    for (const r of cat) {
        const k = ["brand_name", "name_ar", "active_ingredient", "strength", "form", "manufacturer"]
            .map((c) => String(r[c]).toUpperCase()).join("|");
        if (seen.has(k)) dup++;
        seen.add(k);
    }
    check("لا صفوف متطابقة", !dup, dup ? `${dup} صفاً` : "نظيف");

    // ٨ — لا تكرار يراه المستخدم: المنتج نفسه بصيغتَي شكل (قاعدة catalogClean نفسها)
    const groups = new Map();
    for (const r of cat) {
        const k = `${r.brand_name}|${r.active_ingredient}|${r.strength}`;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(r);
    }
    const mergeable = [...groups.values()].filter((g) => nearDuplicateForm(g)).reduce((n, g) => n + g.length - 1, 0);
    check("لا تكرار ظاهري في نتائج البحث", !mergeable,
        mergeable ? `${mergeable} صفاً قابلاً للدمج — شغّل الخادم ليدمجها` : "نظيف");

    const brands = new Set(cat.map((r) => r.brand_name)).size;
    console.log(`\nالكاتالوغ: ${cat.length} صفاً | ${brands} علامة | ${catset.size} مادة فعّالة\n`);
    for (const r of results) console.log(`  [${r.ok ? "✓" : "✗"}] ${r.name.padEnd(40)} ${r.detail}`);
    const passed = results.filter((r) => r.ok).length;
    console.log(`\n${passed}/${results.length} فحصاً ناجحاً`);
    console.log(passed === results.length ? "الكتالوغ مكتمل." : "لم يكتمل بعد — ما عليه ✗ هو ما بقي.");
    return passed === results.length;
}

main()
    .then((ok) => { process.exitCode = ok ? 0 : 1; })
    .catch((err) => { console.error(err.message); process.exitCode = 2; })
    .finally(() => pool.end());
