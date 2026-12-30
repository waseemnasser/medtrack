// أدوية ناقصة من الكتالوغ الأصلي، وتصحيحات لبعض صفوفه.
// ----------------------------------------------------------------
// تُطبَّق عند تشغيل الخادم (migrate.js)، فتصل إلى القاعدة المستضافة
// وإلى أي تثبيت جديد دون استيراد يدوي. آمنة للتكرار: الصف يُضاف مرة
// واحدة (يُعرف باسمه وعياره وشكله)، والتصحيح يُعاد كتابته بالقيمة نفسها.
//
// الأسماء المكتوبة هنا عامة (اسم المادة)؛ أما التجارية فمن قائمة وزارة الصحة
// (catalogMoh.js) ومن ورقة الصيدلانية (catalogPharmacy.js).
// لإضافة دواء: سطر جديد في EXTRAS، ثم ارفع INGREDIENTS_VERSION في
// ingredients.js ليُعاد ربط الكتالوغ بالمواد الفعّالة (أساس فحص الحساسية).

const { mergeDuplicates } = require("./catalogClean");
const { MOH_EXTRAS, MOH_STRENGTHS } = require("./catalogMoh");
const { PHARMACY_EXTRAS, PHARMACY_STRENGTHS } = require("./catalogPharmacy");

// [الاسم، المادة الفعّالة كما يكتبها الكتالوغ، العيار، الشكل، الاسم العربي، الشركة إن عُرفت]
const EXTRAS = [
    // فيتامين د3 وحده (كوليكالسيفيرول): كان موجوداً فقط مع الكالسيوم
    ["VITAMIN D3", "VITAMIN D3", "1000 IU/TAB.", "أقراص", "فيتامين د3"],
    ["VITAMIN D3", "VITAMIN D3", "5000 IU/CAP.", "محافظ", "فيتامين د3"],
    ["VITAMIN D3", "VITAMIN D3", "10000 IU/CAP.", "محافظ", "فيتامين د3"],
    ["VITAMIN D3", "VITAMIN D3", "50000 IU/CAP.", "محافظ", "فيتامين د3"],
    ["VITAMIN D3", "VITAMIN D3", "400 IU/DROP", "قطرة", "فيتامين د3"],
    ["VITAMIN D3", "VITAMIN D3", "200000 IU/AMP.", "حبابات", "فيتامين د3"],
    ...MOH_EXTRAS,
    ...PHARMACY_EXTRAS,
];

// تصحيحات صفوف المصدر: { id: { عمود: [القيمة الخاطئة، الصحيحة] } }.
// لا نكتب إلا إن كانت القيمة ما تزال الخاطئة، فلا نمحو تعديلاً لاحقاً.
// القيمة الخاطئة "" تطابق الخانة الفارغة وNULL معاً.
const FIXES = {
    487: { name_ar: ["فيتامين ك أزيا", "فيتامين سي أزيا"] },            // VITAMIN C ASIA — «ك» تعني فيتامين K
    488: { name_ar: ["فيتامين ك أولتراميديكا", "فيتامين سي أولتراميديكا"] },
    6068: { form: ["كريم", "قطرة"] },                                   // VALPROVITAL DROP 200 MG/ML

    // ---- من تدقيق الكتالوغ (data/audit/_fix_log.csv) ----
    // أعمدة مُزاحة في المصدر: كلمة الشكل («BILAYER»، «R.CTD») وقعت مكان المادة،
    // والمادة التصقت باسم العلامة. فحص الحساسية كان يعرف موادها من ROW_FIXES
    // في ingredients.js؛ هنا يصير المعروض للمستخدم صحيحاً أيضاً.
    1: {                                                                // العيار كان في خانة المادة، والمادة ملتصقة بالاسم
        brand_name: ["NEW ERGOVIT VITAMIN D2 ERGOCALCIFEROL", "NEW ERGOVIT-D"],
        name_ar: ["نيو إرغوفيت فيتامين د2 إرغوكالسيفيرول", "نيو إرغوفيت د"],
        active_ingredient: ["=20.000 I.U", "ERGOCALCIFEROL"],
        form: ["", "قطرة"],
        manufacturer: ["", "راما فارما"],
    },
    782: { active_ingredient: ["BILAYER", "GUAIFENESIN"], form: ["", "أقراص مديدة التحرر"] },
    783: { active_ingredient: ["BILAYER", "DEXTROMETHORPHAN HBR+GUAIFENESIN"], form: ["", "أقراص مديدة التحرر"] },
    854: {
        brand_name: ["IBUPROFEN+FAMOTIDINE ASIAPROFEN", "ASIAPROFEN"],
        name_ar: ["إبوبروفين+فاموتيدين أزيابروفين", "أزيابروفين"],
        active_ingredient: ["BITAB", "IBUPROFEN+FAMOTIDINE"],
        form: ["", "أقراص ملبسة"],
    },
    2326: {
        brand_name: ["BISACODYL BISACODYL OSHAR", "BISACODYL OSHAR"],
        name_ar: ["بيزاكوديل بيزاكوديل أوشار", "بيزاكوديل أوشار"],
        active_ingredient: ["ENTERIC", "BISACODYL"],
        form: ["", "أقراص ملبسة معوية"],
    },
    // GLIFOLONG: سبعة صفوف باسمين؛ بعد التوحيد يتطابق 5529 و5530 مع 5527 و5528 فيُدمجان
    ...rows([5524, 5525, 5526, 5527, 5528], () => glifolong("GLIFOLONG DAPAGLIFLOZIN +METFORMIN", "غليفولونغ داباغليفلوزين +ميتفورمين")),
    ...rows([5529, 5530], () => glifolong("METFORMIN+DAPAGLIFLOZIN GLIFOLONG", "ميتفورمين+داباغليفلوزين غليفولونغ")),
    5531: {
        brand_name: ["ALMADOXINE DOXYLAMINE SUCCINATE+VIT.B6", "ALMADOXINE"],
        name_ar: ["ألمادوكسين دوكسيلامين سوكينات+فيت.ب6", "ألمادوكسين"],
        active_ingredient: ["", "DOXYLAMINE SUCCINATE+VITAMIN B6"],
        form: ["", "أقراص مديدة التحرر"],
    },
    6094: {
        brand_name: ["SODIUM FUSIDATE FUCIDATE SPIRAMYCINE BALSAM", "SPIRAMYCINE BALSAM"],
        name_ar: ["سوديوم فوزيدات فوسيدات سبيراميسين بالسام", "سبيراميسين بالسام"],
    },
    6739: { brand_name: ["VITAMIN", "VITAMIN-A"], name_ar: ["فيتامين", "فيتامين أ"] },
    // الشكل كان في بادئة المادة («G.CAP.»، «R.TAB.»، «DROP») فضاع حين حُذفت البادئة
    2243: { form: ["", "قطرة"] },
    ...rows([2744, 2745, 2746, 2747, 2748, 2749, 2750, 2751, 2753, 2754, 2755, 2756], () => ({ form: ["", "محافظ هلامية"] })),
    ...rows([5532, 5533, 5535, 5536, 5538, 5539, 5542, 5543, 5544, 5546, 5547, 5548], () => ({ form: ["", "أقراص مديدة التحرر"] })),
};

// العيارات التي ضاع رقمها، من قائمة وزارة الصحة وورقة الصيدلانية. تُكتب فقط ما دام الباقي وحدةً بلا رقم
for (const [id, wrong, right] of [...MOH_STRENGTHS, ...PHARMACY_STRENGTHS]) FIXES[id] = { ...FIXES[id], strength: [wrong, right] };

function rows(ids, make) { return Object.fromEntries(ids.map((id) => [id, make()])); }
function glifolong(brand, nameAr) {
    return {
        brand_name: [brand, "GLIFOLONG"],
        name_ar: [nameAr, "غليفولونغ"],
        active_ingredient: ["", "METFORMIN+DAPAGLIFLOZIN"],
        form: ["", "أقراص مديدة التحرر"],
    };
}

async function applyCatalogExtras(pool) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        // الكتالوغ استُورد بأرقام صريحة، فقد يكون العدّاد متأخراً عنها
        await client.query(
            "SELECT setval(pg_get_serial_sequence('medicines_catalog', 'id'), GREATEST((SELECT MAX(id) FROM medicines_catalog), 1))"
        );
        for (const [brand, ingredient, strength, form, nameAr, manufacturer = null] of EXTRAS) {
            await client.query(
                `INSERT INTO medicines_catalog (brand_name, active_ingredient, strength, form, name_ar, manufacturer, source)
                 SELECT $1::text, $2::text, $3::text, $4::text, $5::text, $6::text, 'added'
                 WHERE NOT EXISTS (
                     SELECT 1 FROM medicines_catalog
                     WHERE brand_name = $1::text AND strength = $3::text AND form = $4::text
                 )`,
                [brand, ingredient, strength, form, nameAr, manufacturer]
            );
        }
        for (const [id, cols] of Object.entries(FIXES)) {
            for (const [col, [wrong, right]] of Object.entries(cols)) {
                // col من القائمة أعلاه فقط، لا من المستخدم
                await client.query(
                    `UPDATE medicines_catalog SET ${col} = $1 WHERE id = $2 AND coalesce(${col}, '') = $3`,
                    [right, Number(id), wrong]
                );
            }
        }
        // التصحيحات قد تجعل صفين متطابقين (GLIFOLONG أعلاه)
        const merged = await mergeDuplicates(client);
        if (merged) console.log(`[catalog] دُمج ${merged} صفاً بعد التصحيحات`);
        await client.query("COMMIT");
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    } finally {
        client.release();
    }
}

module.exports = { applyCatalogExtras, EXTRAS, FIXES };
