// بيانات كتبتها صيدلانية بخط اليد على ورقة أسئلتنا — ٣٠-١٢-٢٠٢٦.
// ----------------------------------------------------------------
// ليست من قائمة وزارة الصحة (تلك في catalogMoh.js). ما تركته فارغاً أو
// لم يُقرأ بقي فارغاً هنا أيضاً: الشركات، وشكل السيفالكسين.
// تُطبَّق من catalogExtras.js.

// [رقم الصف، ما بقي من العيار، العيار الكامل]
const PHARMACY_STRENGTHS = [
    [4548, "IU/CTD TAB.", "500000 IU/CTD TAB."], // NYSTATIN APHAMEA
    [6096, "IU+250MG/TAB.", "1500000 IU+250MG/TAB."], // ANTIGUMBOIL FORT
];

// [الاسم، المادة الفعّالة، العيار، الشكل، الاسم العربي، الشركة إن عُرفت]
const PHARMACY_EXTRAS = [
    // الاسم والشركة والشكل من قائمة الوزارة، والعيار من الورقة
    ["ANTI TUBRA", "RIFAMPICIN+ISONIAZID+PYRAZINAMIDE+ETHAMBUTOL HCL", "150 MG+75 MG+400 MG+275 MG/CTD TAB.", "أقراص ملبسة", "أنتي توبرا", "عمريت للدواء"],
    ["TUBOZID", "ISONIAZID", "100 MG/TAB.", "أقراص", "توبوزيد"],
    ["TUBOZID", "ISONIAZID", "300 MG/TAB.", "أقراص", "توبوزيد"],
    ["METHOTREXATE SANDOZ", "METHOTREXATE", "2.5 MG/TAB.", "أقراص", "ميتوتريكسات ساندوز", "ساندوز"],
    ["IMURAN", "AZATHIOPRINE", "50 MG/TAB.", "أقراص", "إيموران"],
    // كُتب الاسم بالعربية فقط (اللاتيني نقل حرفي له)، والعيار «500» بلا وحدة ولا شكل
    ["KEFLEXIN", "CEFALEXIN", "500 MG", "", "كيفلكسين"],
];

module.exports = { PHARMACY_STRENGTHS, PHARMACY_EXTRAS };
