"""
بوّابة الإغلاق: تشغَّل على الكاتالوغ فتقول «جاهز» أو تقول ما بقي بالضبط.

    python3 check_db.py catalog.csv

لا تُعدّ القاعدة نهائية قبل أن تمرّ الفحوص السبعة كلها.
المرجعان (national_2017.csv و eml_2022.csv) يجب أن يكونا في المجلد نفسه.
"""
import csv, io, re, sys, os

SRC = sys.argv[1] if len(sys.argv) > 1 else 'catalog.csv'
HERE = os.path.dirname(os.path.abspath(SRC)) or '.'


def rd(p):
    for d in (HERE, '.', 'work', os.path.join(HERE, 'work')):
        fp = os.path.join(d, os.path.basename(p))
        if os.path.exists(fp):
            return list(csv.DictReader(io.open(fp, encoding='utf-8-sig')))
    return []


cat = rd(SRC)
eml = rd('eml_2022.csv')

STOP = {'SODIUM', 'NA', 'HCL', 'SULFATE', 'SULPHATE', 'ACETATE', 'MALEATE', 'TARTRATE',
        'CITRATE', 'PHOSPHATE', 'MESYLATE', 'BESYLATE', 'BESILATE', 'FUMARATE', 'SUCCINATE',
        'MONOHYDRATE', 'ANHYDROUS', 'DIHYDRATE', 'DIPROPIONATE', 'PROPIONATE', 'VALERATE',
        'NITRATE', 'CHLORIDE', 'BROMIDE', 'TRIHYDRATE'}
ALIAS = {'ACICLOVIR': 'ACYCLOVIR', 'CICLOSPORIN': 'CYCLOSPORIN',
         'COLECALCIFEROL': 'CHOLECALCIFEROL', 'ISOSORBID': 'ISOSORBIDE'}
PRE = re.compile(r'^(R\.TAB\.?|R\.CTD\.?|G\.CAP\.?|GEL\.CAP\.?|I\.M\.INJ\.?|I\.V\.INJ\.?'
                 r'|INJ\.?|DROPS?|OF[\d.]+ML\.?|ENTERIC|BILAYER|BITAB|S\.R\.?|E\.C\.?)\s', re.I)
FORMWORD = {'BILAYER', 'BITAB', 'ENTERIC', 'R.CTD', 'R.TAB', 'G.CAP', 'FORT', 'FORTE', 'PLUS'}


def norm(s):
    s = re.sub(r'\([^)]*\)', ' ', (s or '').upper())
    s = re.sub(r'[^A-Z0-9+ ]', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def core(s):
    w = [x for x in norm(s).split() if x and x not in STOP]
    return w[0] if w else ''


catset = {core(p) for r in cat for p in re.split(r'\s*\+\s*', r['active_ingredient']) if core(p)}
results = []


def check(name, ok, detail):
    results.append((ok, name, detail))


# ١ — لا بادئة شكل صيدلاني في خانة المادة الفعّالة
bad = [r for r in cat if PRE.match(r['active_ingredient'])]
check('لا بادئة شكل في المادة الفعّالة', not bad,
      'نظيف' if not bad else f'{len(bad)} صفاً، أوّلها: {bad[0]["brand_name"]}')

# ٢ — لا كلمة شكل مكان مادة فعّالة
fw = [r for r in cat if r['active_ingredient'].strip().upper() in FORMWORD]
check('لا كلمة شكل مكان مادة فعّالة', not fw,
      'نظيف' if not fw else f'{len(fw)} صفاً')

# ٣ — لا عيار فقد ما قبل فاصل الآلاف
z = [r for r in cat if re.match(r'^\s*0+(?!\.)\D', r['strength'])
     or re.search(r'(?<![\d.])000(?![\d])', r['strength'])]
check('لا عيار مكسور (000)', not z,
      'نظيف' if not z else f'{len(z)} صفاً، أوّلها: {z[0]["brand_name"]} = {z[0]["strength"]}')

# ٤ — كل صف له اسم عربي ومادة فعّالة وعيار
holes = [c for c in ('brand_name', 'name_ar', 'active_ingredient', 'strength')
         if any(not (r.get(c) or '').strip() for r in cat)]
check('لا خانة أساسية فارغة', not holes,
      'نظيف' if not holes else 'فراغ في: ' + ', '.join(holes))

# ٥ — المواد اليومية الشائعة موجودة كلها
DAILY = ['LEVOTHYROXINE', 'METFORMIN', 'INSULIN', 'BISOPROLOL', 'AMLODIPINE', 'ATORVASTATIN',
         'LOSARTAN', 'VALSARTAN', 'OMEPRAZOLE', 'ACETYLSALICYLIC', 'CLOPIDOGREL', 'WARFARIN',
         'LEVETIRACETAM', 'SERTRALINE', 'QUETIAPINE', 'SALBUTAMOL', 'BUDESONIDE',
         'MONTELUKAST', 'ALLOPURINOL', 'FUROSEMIDE', 'SPIRONOLACTONE', 'PREDNISOLONE',
         'GLICLAZIDE', 'SITAGLIPTIN', 'TAMSULOSIN', 'LEVODOPA', 'GABAPENTIN', 'PREGABALIN',
         'CHOLECALCIFEROL', 'ISONIAZID', 'RIFAMPICIN', 'METHOTREXATE', 'HYDROXYCHLOROQUINE',
         'AZATHIOPRINE', 'CEFALEXIN', 'TRIMETHOPRIM', 'PYRIDOXINE']
gone = [d for d in DAILY if d not in catset and ALIAS.get(d, '') not in catset]
check('كل الأدوية اليومية الحرجة موجودة', not gone,
      f'{len(DAILY)}/{len(DAILY)}' if not gone else 'ناقص: ' + ', '.join(gone))

# ٦ — تغطية لائحة الأدوية الأساسية داخل النطاق المنزلي ≥ ٨٠٪
if eml:
    SELF = re.compile(r'tablet|capsule|oral liquid|oral solution|oral powder|solid oral|'
                      r'inhalation|inhaler|transdermal|prefilled|pen|sublingual|syrup', re.I)
    SKIP = re.compile(r'anaesthe|antidote|poisoning|vaccin|immunoglob|blood|radiocontrast|'
                      r'dialysis|disinfect|antiseptic|medical gas|diagnostic|neonate', re.I)
    home = [r for r in eml if SELF.search(r['dosage_and_strength'])
            and not SKIP.search(r['section'] or '')]

    def has(med):
        return all((not core(p)) or core(p) in catset or ALIAS.get(core(p), '') in catset
                   for p in re.split(r'\s*\+\s*|\s*/\s*', med) if p.strip())

    cov = [r for r in home if has(r['medicine'])]
    pct = 100 * len(cov) / len(home) if home else 0
    check('تغطية الأدوية الأساسية المنزلية ≥ ٨٠٪', pct >= 80,
          f'{len(cov)}/{len(home)} = {pct:.0f}%')
else:
    check('تغطية الأدوية الأساسية المنزلية ≥ ٨٠٪', False, 'eml_2022.csv غير موجود')

# ٧ — لا صفّين متطابقين في الأعمدة الستة
COLS6 = ['brand_name', 'name_ar', 'active_ingredient', 'strength', 'form', 'manufacturer']
seen, dup = set(), 0
for r in cat:
    k = tuple((r.get(c) or '').upper() for c in COLS6)
    if k in seen:
        dup += 1
    seen.add(k)
check('لا صفوف متطابقة', dup == 0, 'نظيف' if not dup else f'{dup} صفاً')

# ٨ — لا تكرار يراه المستخدم: نفس المنتج بصياغتَي شكل مترادفتين
SYN = [{'حبابات', 'محلول'}, {'حبابات', 'بودرة'}]
groups = {}
for r in cat:
    groups.setdefault((r['brand_name'], r['active_ingredient'], r['strength']), []).append(r)
mergeable = 0
for v in groups.values():
    if len(v) < 2:
        continue
    forms = {r['form'] for r in v}
    if '' in forms or any(forms <= s for s in SYN):
        mergeable += len(v) - 1
check('لا تكرار ظاهري في نتائج البحث', mergeable == 0,
      'نظيف' if not mergeable else f'{mergeable} صفاً قابلاً للدمج (شكل فارغ أو صياغة مترادفة)')

print(f'\nالكاتالوغ: {len(cat)} صفاً | '
      f'{len({r["brand_name"] for r in cat})} علامة | {len(catset)} مادة فعّالة\n')
for ok, name, detail in results:
    print(f'  [{"✓" if ok else "✗"}] {name:42} {detail}')
passed = sum(1 for ok, _, _ in results if ok)
print(f'\n{passed}/{len(results)} فحصاً ناجحاً')
print('القاعدة جاهزة نهائياً.' if passed == len(results)
      else 'لم تُغلق بعد — أصلح ما عليه ✗ ثم أعد التشغيل.')
sys.exit(0 if passed == len(results) else 1)
