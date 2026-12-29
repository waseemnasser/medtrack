// بيانات من قائمة «الأدوية المحلية» في موقع وزارة الصحة السورية
// https://moh.gov.sy/drugs — قُرئت في ٢٩-١٢-٢٠٢٦.
// ----------------------------------------------------------------
// كل رقم هنا منقول من القائمة للمنتج نفسه وشركته، بلا تخمين. الفواصل في الأرقام
// حُذفت («500 000» و«1.200.000») حتى لا تُقرأ كسوراً. تُطبَّق من catalogExtras.js.

// عيارات ضاعت أرقامها في مصدرنا: [رقم الصف، ما بقي منها، العيار الكامل]
const MOH_STRENGTHS = [
    [889, "IU/CTD TAB.", "100000 IU/CTD TAB."], // RINASE
    [4524, "IU/5 ML.", "500000 IU/5 ML."], // BARKASTATIN
    [4525, "IU/CTD TAB.", "500000 IU/CTD TAB."], // BARKASTATIN
    [4527, "IU/100G.", "10000000 IU/100G."], // KANASTATIN
    [4528, "IU/100G.", "10000000 IU/100G."], // KANASTATIN
    [4529, "IU/TAB.", "500000 IU/TAB."], // KANASTATIN
    [4530, "IU/VAG.", "100000 IU/VAG."], // KANASTATIN
    [4532, "IU/CTD TAB.", "500000 IU/CTD TAB."], // MICORIN
    [4535, "IU/VAG.", "100000 IU/VAG."], // NEOSTATIN
    [4536, "IU/5 ML.", "500000 IU/5 ML."], // NEOSTATINE
    [4537, "IU/CTD TAB.", "500000 IU/CTD TAB."], // NEOSTATINE
    [4540, "IU/CTD TAB.", "500000 IU/CTD TAB."], // NYSTAFUNG
    [4542, "IU/CTD TAB.", "500000 IU/CTD TAB."], // NYSTAMED
    [4545, "IU/CTD TAB.", "500000 IU/CTD TAB."], // NYSTAMIIN
    [4546, "IU/5 ML.", "500000 IU/5 ML."], // NYSTATIN
    [4547, "IU/CTD TAB.", "500000 IU/CTD TAB."], // NYSTATIN
    [4551, "IU/CTD TAB.", "500000 IU/CTD TAB."], // NYSTATIN-IBN ROSHED
    [6092, "IU/CTD TAB.", "1500000 IU/CTD TAB."], // ORAMYCINE
    [6093, "IU/TAB.", "1500000 IU/TAB."], // ROVACINA-ASIA
    [6094, "IU/CTD TAB.", "1500000 IU/CTD TAB."], // SODIUM FUSIDATE FUCIDATE SPIRAMYCINE BALSAM
    [6095, "IU+125MG/TAB.", "750000 IU+125MG/TAB."], // ANTIGUMBOIL
    [6097, "IU+125MG/TAB.", "750000 IU+125MG/TAB."], // DENTAFAMIA
    [6098, "IU+125MG/TAB.", "750000 IU+125MG/TAB."], // DIASPIROGYL
    [6099, "IU+125MG/TAB.", "750000 IU+125MG/TAB."], // DOUBLENIX
    [6100, "IU+125MG/TAB.", "750000 IU+125MG/TAB."], // HASY-DENT
    [6101, "IU+250MG/TAB.", "1500000 IU+250MG/TAB."], // HASY-DENT FORTE
    [6102, "IU+125MG/TAB.", "750000 IU+125MG/TAB."], // LOMIN
    [6103, "IU+250MG/TAB.", "1500000 IU+250MG/TAB."], // LOMIN FORTE
    [6105, "IU+125MG/TAB.", "750000 IU+125MG/TAB."], // OFOMETROCIN
    [6106, "IU+125MG/TAB.", "750000 IU+125MG/TAB."], // ORIENTOCIN
    [6107, "IU+125MG/TAB.", "750000 IU+125MG/TAB."], // SEPOMYCIN
    [6108, "IU+250MG/TAB.", "1500000 IU+250MG/TAB."], // SEPOMYCIN FORT
    [6113, "IU+125MG/TAB.", "750000 IU+125MG/TAB."], // SPIRAGYL
    [6114, "IU+250MG/TAB.", "1500000 IU+250MG/TAB."], // SPIRAGYL FORTE
    [6115, "IU+125MG/TAB.", "750000 IU+125MG/TAB."], // SPIRAZOLE
    [6525, "U/CTD TAB.", "100000 U/CTD TAB."], // HASY CHYMO
    [6526, "U/CTD TAB.", "100000 U/CTD TAB."], // ORTAZYM
    [6527, "U/CTD TAB.", "100000 U/CTD TAB."], // TRYPSIN-PLUS SHAHBA
    [6731, "IU+70 MG/CAP.", "30000 IU+70 MG/CAP."], // BARIGON
    [6735, "IU/CAP.", "50000 IU/CAP."], // AVITON
    [6737, "IU/CAP.", "50000 IU/CAP."], // BARKAVIT-A
    [6738, "IU/CAP.", "50000 IU/CAP."], // PHARMAVIT-A
    [6739, "IU/CAP.", "50000 IU/CAP."], // VITAMIN
];

// أدوية ناقصة: [الاسم، المادة الفعّالة، العيار، الشكل، الاسم العربي، الشركة]
const MOH_EXTRAS = [
    ["BENZATHINE PENICILLIN", "BENZATHINE BENZYLPENICILLIN", "1200000 IU/VIAL", "فيال", "بنزاثين بنسلين", "أسيا"],
    ["BENZATHINE PENICILLIN", "BENZATHINE BENZYLPENICILLIN", "600000 IU/VIAL", "فيال", "بنزاثين بنسلين", "أسيا"],
    ["DEPOPEN", "BENZATHINE BENZYLPENICILLIN", "1200000 IU/VIAL", "فيال", "ديبوبين", "الفا"],
    ["DEPOPEN", "BENZATHINE BENZYLPENICILLIN", "600000 IU/VIAL", "فيال", "ديبوبين", "الفا"],
    ["LONGERPEN", "BENZATHINE BENZYLPENICILLIN", "1200000 IU/VIAL", "فيال", "لونجربين", "السعد"],
    ["LONGERPEN", "BENZATHINE BENZYLPENICILLIN", "600000 IU/VIAL", "فيال", "لونجربين", "السعد"],
    ["PENITARD", "BENZATHINE BENZYLPENICILLIN", "1200000 IU/VIAL", "فيال", "بينيتارد", "شفا"],
    ["PENITARD", "BENZATHINE BENZYLPENICILLIN", "2400000 IU/VIAL", "فيال", "بينيتارد", "شفا"],
    ["PENITARD", "BENZATHINE BENZYLPENICILLIN", "600000 IU/VIAL", "فيال", "بينيتارد", "شفا"],
    ["VIPEN-DEPOT", "BENZATHINE BENZYLPENICILLIN", "1200000 IU/VIAL", "فيال", "فيبين ديبو", "أوبري"],
    ["VIPEN-DEPOT", "BENZATHINE BENZYLPENICILLIN", "600000 IU/VIAL", "فيال", "فيبين ديبو", "أوبري"],
    ["CHLOROQUINE PHOSPHATE", "CHLOROQUINE DIPHOSPHATE", "1.6 %", "شراب", "كلوروكين فوسفات", "ماجيكو"],
    ["BLACO", "HYDROXYCHLOROQUINE SULFATE", "200 MG/CTD TAB.", "أقراص ملبسة", "بلاكو", "ميغا فارما"],
    ["HAYAQUINON", "HYDROXYCHLOROQUINE SULFATE", "200 MG/CTD TAB.", "أقراص ملبسة", "هاياكينون", "ابن حيان"],
    ["QUINORIN", "HYDROXYCHLOROQUINE SULFATE", "200 MG/CTD TAB.", "أقراص ملبسة", "كينورين", "ابن رشد"],
    ["ALPEN-V", "PHENOXYMETHYLPENICILLIN POTASSIUM", "500 MG/TAB.", "أقراص", "ألبين في", "الفا"],
    ["HAYACILLINE V", "PHENOXYMETHYLPENICILLIN POTASSIUM", "500000 IU/TAB.", "أقراص", "هاياسيلين في", "ابن حيان"],
    ["HAYACILLINE V", "PHENOXYMETHYLPENICILLIN POTASSIUM", "1000000 IU/TAB.", "أقراص", "هاياسيلين في", "ابن حيان"],
    ["ORALPEN", "PHENOXYMETHYLPENICILLIN POTASSIUM", "400000 IU/5 ML.", "معلق جاف", "أورالبين", "أسيا"],
    ["ORALPEN", "PHENOXYMETHYLPENICILLIN POTASSIUM", "1000000 IU/TAB.", "أقراص", "أورالبين", "أسيا"],
    ["ORALPEN", "PHENOXYMETHYLPENICILLIN POTASSIUM", "500000 IU/TAB.", "أقراص", "أورالبين", "أسيا"],
    ["OSPENINE", "PHENOXYMETHYLPENICILLIN POTASSIUM", "1000000 IU/TAB.", "أقراص", "أوسبينين", "الوطنية"],
    ["OSPENINE", "PHENOXYMETHYLPENICILLIN POTASSIUM", "1500000 IU/CTD TAB.", "أقراص ملبسة", "أوسبينين", "الوطنية"],
    ["OSPENINE", "PHENOXYMETHYLPENICILLIN POTASSIUM", "400000 IU/5 ML.", "معلق جاف", "أوسبينين", "الوطنية"],
    ["OSPENINE", "PHENOXYMETHYLPENICILLIN POTASSIUM", "500000 IU/TAB.", "أقراص", "أوسبينين", "الوطنية"],
    ["PENCILLIN", "PHENOXYMETHYLPENICILLIN POTASSIUM", "1000000 IU/TAB.", "أقراص", "بنسلين", "البلسم"],
    ["PENI-V", "PHENOXYMETHYLPENICILLIN POTASSIUM", "500000 IU/CTD TAB.", "أقراص ملبسة", "بيني في", "شفا"],
    ["PENI-V", "PHENOXYMETHYLPENICILLIN POTASSIUM", "400000 IU/5 ML.", "معلق جاف", "بيني في", "شفا"],
    ["PENICILLIN", "PHENOXYMETHYLPENICILLIN POTASSIUM", "500000 IU/5 ML.", "معلق جاف", "بنسلين", "البلسم"],
    ["PENICILLIN-V", "PHENOXYMETHYLPENICILLIN POTASSIUM", "1000000 IU/TAB.", "أقراص", "بنسلين في", "بركات"],
    ["VIPEN", "PHENOXYMETHYLPENICILLIN POTASSIUM", "125 MG/5 ML.", "معلق جاف", "فيبين", "أوبري"],
    ["VIPEN", "PHENOXYMETHYLPENICILLIN POTASSIUM", "250 MG/5 ML.", "معلق جاف", "فيبين", "أوبري"],
    ["VIPEN", "PHENOXYMETHYLPENICILLIN POTASSIUM", "250 MG/TAB.", "أقراص", "فيبين", "أوبري"],
    ["VIPEN", "PHENOXYMETHYLPENICILLIN POTASSIUM", "500 MG/TAB.", "أقراص", "فيبين", "أوبري"],
    ["ALPHATRIM FORTE", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "800 MG+160 MG/TAB.", "أقراص", "ألفاتريم فورت", "الفا"],
    ["ALPHATRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "200 MG+40 MG/5 ML.", "معلق", "ألفاتريم", "الفا"],
    ["ALPHATRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/TAB.", "أقراص", "ألفاتريم", "الفا"],
    ["AMRITRIM FORTE", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "800 MG+160 MG/TAB.", "أقراص", "أمريتريم فورت", "عمريت للدواء"],
    ["AMRITRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "200 MG+40 MG/5 ML.", "معلق", "أمريتريم", "عمريت للدواء"],
    ["AMRITRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/TAB.", "أقراص", "أمريتريم", "عمريت للدواء"],
    ["BACTRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "200 MG+40 MG/5 ML.", "معلق", "باكتريم", "المتوسط"],
    ["BARKATRIM FORT", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/5 ML.", "معلق", "باركاتريم فورت", "بركات"],
    ["BARKATRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "200 MG+40 MG/5 ML.", "معلق", "باركاتريم", "بركات"],
    ["BARKATRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/TAB.", "أقراص", "باركاتريم", "بركات"],
    ["BATRAM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/TAB.", "أقراص", "باترام", "بحري"],
    ["BATRAM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "800 MG+160 MG/TAB.", "أقراص", "باترام", "بحري"],
    ["CIPLI", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "200 MG+40 MG/5 ML.", "معلق", "سيبلي", "مسعود فارما"],
    ["CIPLI", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/TAB.", "أقراص", "سيبلي", "مسعود فارما"],
    ["CIPLI", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "800 MG+160 MG/TAB.", "أقراص", "سيبلي", "مسعود فارما"],
    ["COTRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "200 MG+40 MG/5 ML.", "معلق", "كوتريم", "أسيا"],
    ["COTRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/TAB.", "أقراص", "كوتريم", "أسيا"],
    ["COTRIM FORTE", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "800 MG+160 MG/CTD TAB.", "أقراص ملبسة", "كوتريم فورت", "أسيا"],
    ["DIOTRIM FORT", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "800 MG+160 MG/TAB.", "أقراص", "ديوتريم فورت", "راشا"],
    ["DIOTRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/TAB.", "أقراص", "ديوتريم", "راشا"],
    ["FAMITRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "200 MG+40 MG/5 ML.", "معلق", "فاميتريم", "أفاميا"],
    ["GERMOTRIM FORTE", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/5 ML.", "معلق", "جيرموتريم فورت", "دلتا"],
    ["GERMOTRIM FORTE", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "800 MG+160 MG/TAB.", "أقراص", "جيرموتريم فورت", "دلتا"],
    ["GERMOTRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "200 MG+40 MG/5 ML.", "معلق", "جيرموتريم", "دلتا"],
    ["GERMOTRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/TAB.", "أقراص", "جيرموتريم", "دلتا"],
    ["KANASAMTRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "200 MG+40 MG/5 ML.", "معلق", "كاناسامتريم", "المنواتي"],
    ["KIMITRIM FORT", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/5 ML.", "معلق", "كيميتريم فورت", "كيمي"],
    ["KIMITRIM FORT", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "800 MG+160 MG/TAB.", "أقراص", "كيميتريم فورت", "كيمي"],
    ["KIMITRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "200 MG+40 MG/5 ML.", "معلق", "كيميتريم", "كيمي"],
    ["KIMITRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/TAB.", "أقراص", "كيميتريم", "كيمي"],
    ["MEDIOCID", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/TAB.", "أقراص", "ميديوسيد", "ميديوتيك"],
    ["PARATHRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "200 MG+40 MG/5 ML.", "معلق", "باراثريم", "ميديكو"],
    ["PARATHRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/TAB.", "أقراص", "باراثريم", "ميديكو"],
    ["SEPTRIN D.S.", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "800 MG+160 MG/TAB.", "أقراص", "سبترين د.س", "يونيفارما"],
    ["SEPTRIN", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "200 MG+40 MG/5 ML.", "معلق", "سبترين", "يونيفارما"],
    ["SEPTRIN", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/TAB.", "أقراص", "سبترين", "يونيفارما"],
    ["SUPRA FORT", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/5 ML.", "معلق", "سوبرا فورت", "كسبار وشعباني"],
    ["SYPHCOPRIM FORT", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/5 ML.", "معلق", "سيفكوبريم فورت", "سيفكو"],
    ["SYPHCOPRIM", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "200 MG+40 MG/5 ML.", "معلق", "سيفكوبريم", "سيفكو"],
    ["TRIMEZOL FORT", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "800 MG+160 MG/CTD TAB.", "أقراص ملبسة", "تريميزول فورت", "الرازي"],
    ["TRIMEZOL FORT", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "400 MG+80 MG/5 ML.", "معلق", "تريميزول فورت", "الرازي"],
    ["TRIMEZOL", "SULFAMETHOXAZOLE+TRIMETHOPRIM", "200 MG+40 MG/5 ML.", "معلق", "تريميزول", "الرازي"],
    ["CALCIFEROL", "ERGOCALCIFEROL", "15 MG/AMP.", "حبابات", "كالسيفيرول", "أسيا"],
    ["CALCIFEROL", "ERGOCALCIFEROL", "0.5 MG/ML.", "قطرة", "كالسيفيرول", "ميديفارم"],
    ["STEROGYL-PRO", "ERGOCALCIFEROL", "600000 IU/AMP.", "حبابات", "ستيروجيل برو", "أوبري"],
    ["STEROVIT", "ERGOCALCIFEROL", "0.5 MG/ML.", "قطرة", "ستيروفيت", "دومنا"],
    ["ZIDOVIR", "ZIDOVUDINE", "300 MG/CTD TAB.", "أقراص ملبسة", "زيدوفير", "سيفكو"],
    ["VORICONAZOLE LEM", "VORICONAZOLE", "50 MG/CTD TAB.", "أقراص ملبسة", "فوريكونازول ليم", "شرق المتوسط"],
    ["VORICONAZOLE LEM", "VORICONAZOLE", "200 MG/CTD TAB.", "أقراص ملبسة", "فوريكونازول ليم", "شرق المتوسط"],
    ["ZIDIMA", "CEFTAZIDIME", "1 G/VIAL", "فيال", "زيديما", "شفا"],
    ["ZIDIMA", "CEFTAZIDIME", "2 G/VIAL", "فيال", "زيديما", "شفا"],
    ["ZIDIMA", "CEFTAZIDIME", "500 MG/VIAL", "فيال", "زيديما", "شفا"],
    ["LAMIDIM", "CEFTAZIDIME", "500 MG/VIAL", "فيال", "لاميديم", "لاما فارما"],
    ["LAMIDIM", "CEFTAZIDIME", "1 G/VIAL", "فيال", "لاميديم", "لاما فارما"],
    ["HAYATAZIM", "CEFTAZIDIME", "500 MG/VIAL", "فيال", "هاياتازيم", "ابن حيان"],
    ["HAYATAZIM", "CEFTAZIDIME", "1 G/VIAL", "فيال", "هاياتازيم", "ابن حيان"],
    ["FORTAMIN", "CEFTAZIDIME", "2 G/VIAL", "فيال", "فورتامين", "أسيا"],
    ["FORTAMIN", "CEFTAZIDIME", "0.5 G/VIAL", "فيال", "فورتامين", "أسيا"],
    ["FORTAMIN", "CEFTAZIDIME", "1 G/VIAL", "فيال", "فورتامين", "أسيا"],
    ["FORTACEF", "CEFTAZIDIME", "500 MG/VIAL", "فيال", "فورتاسيف", "الفا"],
    ["FORTACEF", "CEFTAZIDIME", "1 G/VIAL", "فيال", "فورتاسيف", "الفا"],
    ["CEFTAZ", "CEFTAZIDIME", "1 G/VIAL", "فيال", "سيفتاز", "الوطنية"],
    ["CEFTADIME", "CEFTAZIDIME", "500 MG/VIAL", "فيال", "سيفتاديم", "السعد"],
    ["CEFTADIME", "CEFTAZIDIME", "1000 MG/VIAL", "فيال", "سيفتاديم", "السعد"],
    ["CEFTACIF", "CEFTAZIDIME", "1 G/VIAL", "فيال", "سيفتاسيف", "أوبري"],
    ["TRINITRATE", "NITROGLYCERIN", "25 MG/AMP.", "حبابات", "ترينيترات", "الفا"],
    ["RIMONITRIN", "NITROGLYCERIN", "500 MCG/TAB.", "أقراص تحت اللسان", "ريمونيترين", "سيتي فارما"],
    ["NITRECTAL", "NITROGLYCERIN", "0.4 %", "مرهم", "نيتريكتال", "راما فارما"],
    ["NITROBARCIN", "NITROGLYCERIN", "0.5 MG/TAB.", "أقراص تحت اللسان", "نيتروبارسين", "بركات"],
    ["NITROGLYCERIN ASIA", "NITROGLYCERIN", "500 MCG/TAB.", "أقراص تحت اللسان", "نيتروغليسيرين أسيا", "أسيا"],
    ["NITROGLYCERINE", "NITROGLYCERIN", "500 MCG/TAB.", "أقراص تحت اللسان", "نيتروغليسيرين", "عمريت للدواء"],
    ["CORO-NITRO", "NITROGLYCERIN", "6.5 MG/CAP.", "محافظ", "كورو نيترو", "بحري"],
    ["SELENIUM SHAMPOO", "SELENIUM SULFIDE", "2.5 %", "شامبو", "سيلينيوم شامبو", "ابن سينا"],
    ["SELSURAM", "SELENIUM SULFIDE", "2.5 %", "محلول", "سيلسورام", "راما فارما"],
    ["GESTROMED", "MEDROXYPROGESTERONE ACETATE", "10 MG/TAB.", "أقراص", "جيسترومد", "الدولية"],
    ["GESTROMED", "MEDROXYPROGESTERONE ACETATE", "2.5 MG/TAB.", "أقراص", "جيسترومد", "الدولية"],
    ["GESTROMED", "MEDROXYPROGESTERONE ACETATE", "5 MG/TAB.", "أقراص", "جيسترومد", "الدولية"],
    ["NATAMYCIN RAMA", "NATAMYCIN", "5 %", "قطرة", "ناتاميسين راما", "راما فارما"],
];

module.exports = { MOH_STRENGTHS, MOH_EXTRAS };
