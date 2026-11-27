import { useEffect, useRef, useState } from "react";
import { Pill, Gift, Heart, ChevronLeft } from "lucide-react";
import Logo from "../components/Logo";

/*
  صفحة عيد ميلاد بيسان — رابط خفي (/bisan) غير مذكور في أي قائمة.
  ───────────────────────────────────────────────────────────────
  كل ما يُعدَّل موجود في CONTENT أدناه:
   - doses: الجرعات، تظهر واحدة بعد واحدة. photo اختيارية:
     ضع الصورة في client/public/bisan/ واكتب اسمها فقط، مثل "1.jpg"
   - letter / signature: الرسالة الأخيرة
  لا عدّاد ولا موعد: الصفحة جاهزة دائماً، فتُرسَل عند منتصف الليل
  دون أن يكشف شيء منها المفاجأة قبل وقتها.
*/
const CONTENT = {
  name: "بيسان",
  doses: [
    { title: "الجرعة الأولى", text: "مع انك مدريدية بس بتستاهلي ⚽😏\nكل عام وانتي بخير 🎉", photo: null },
    { title: "الجرعة الثانية", text: "ما تنسي تشعلي الشمعة فوق محاضرات الداتا المتقدمة 🕯️📚😂", photo: null },
    { title: "الجرعة الثالثة", text: "المشروع كان صدفة بس احلى صدفة لانها عرفتنا على شخص لطيف كثير 🤍✨", photo: null },
    { title: "الجرعة الرابعة", text: "منتمنى سنة مليانة سعادة ولطافة مثلك تماما 🌸\nويكون مشروعنا افضل مشروع بالدفعة 🏆🔥", photo: null },
  ],
  letter: "بيسان 💛\nشكرا لانك بتخلي اصعب ايام المشروع اخف واطول المحاضرات احلى 🙏\nسنة حلوة مثلك وان شاء الله كل امنياتك تتحقق حتى لو ضل ريال مدريد يربح 😄\nكل عام وانتي بخير 🎂",
  signature: "فريق المشروع\nوسيم ودارين 🫶",
};

const photoUrl = (file) => `${import.meta.env.BASE_URL}bisan/${file}`;

// قصاصات احتفال خفيفة على canvas، بلا مكتبات. تُتجاهل مع «تقليل الحركة».
function useConfetti() {
  const ref = useRef(null);
  const fire = () => {
    const canvas = ref.current;
    if (!canvas || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    ctx.scale(dpr, dpr);
    const colors = ["#14B8A6", "#2DD4BF", "#5EEAD4", "#F472B6", "#FBBF24", "#FFFFFF"];
    const parts = Array.from({ length: 160 }, () => ({
      x: innerWidth / 2,
      y: innerHeight * 0.45,
      vx: (Math.random() - 0.5) * 16,
      vy: Math.random() * -16 - 4,
      s: Math.random() * 6 + 4,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      c: colors[(Math.random() * colors.length) | 0],
      pill: Math.random() < 0.35,
    }));
    const start = performance.now();
    const step = (t) => {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of parts) {
        p.vy += 0.35;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        if (p.pill) {
          ctx.beginPath();
          ctx.roundRect(-p.s, -p.s / 2.4, p.s * 2, p.s / 1.2, p.s / 2.4);
          ctx.fill();
        } else {
          ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6);
        }
        ctx.restore();
      }
      if (t - start < 4000) requestAnimationFrame(step);
      else ctx.clearRect(0, 0, innerWidth, innerHeight);
    };
    requestAnimationFrame(step);
  };
  return [ref, fire];
}

export default function Bisan() {
  // -1: لم تُؤخذ الجرعة بعد · 0..n-1: الجرعات · n: الرسالة الأخيرة
  const [step, setStep] = useState(-1);
  const [confettiRef, fire] = useConfetti();
  const total = CONTENT.doses.length;

  useEffect(() => {
    document.title = `كل عام وأنتِ بخير يا ${CONTENT.name} 🎂`;
  }, []);

  const next = () => {
    if (step === -1) fire();
    if (step === total - 1) setTimeout(fire, 200);
    setStep((s) => Math.min(s + 1, total));
  };

  return (
    <div className="min-h-dvh bg-hero-glow dark:bg-hero-glow-dark flex flex-col items-center justify-center px-4 py-10">
      <canvas ref={confettiRef} className="fixed inset-0 w-full h-full pointer-events-none z-50" />

      <div className="flex items-center gap-2 mb-8 animate-fade-down">
        <Logo size={32} />
        <span className="font-bold text-forest-900">نبض</span>
      </div>

      <main className="w-full max-w-md">
        {step === -1 && (
          <div className="card p-8 text-center animate-scale-in">
            <div className="relative w-24 h-24 mx-auto mb-5">
              <span className="absolute inset-0 rounded-full bg-forest-400/40 animate-pulse-ring" />
              <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-forest-400 to-forest-600 flex items-center justify-center shadow-lg shadow-forest-600/30 animate-float">
                <Gift className="w-11 h-11 text-white" />
              </div>
            </div>

            <span className="badge inline-flex items-center gap-1 text-xs font-semibold bg-forest-100 dark:bg-forest-800/60 text-forest-700 px-3 py-1 rounded-full">
              <Pill className="w-3.5 h-3.5" /> وصفة خاصة
            </span>
            <h1 className="text-2xl font-extrabold text-forest-950 mt-3">جرعة فرح لـ{CONTENT.name}</h1>

            <dl className="grid grid-cols-2 gap-2 text-sm mt-5 text-right">
              <div className="bg-sage-50 dark:bg-forest-800/40 rounded-xl p-3">
                <dt className="text-forest-700/60 text-xs">الجرعة</dt>
                <dd className="font-bold text-forest-900">بلا حدود</dd>
              </div>
              <div className="bg-sage-50 dark:bg-forest-800/40 rounded-xl p-3">
                <dt className="text-forest-700/60 text-xs">التكرار</dt>
                <dd className="font-bold text-forest-900">كل يوم واليوم اكثر</dd>
              </div>
            </dl>

            <button onClick={next} className="btn-primary w-full mt-6 text-lg">
              تناولي الجرعة 💊
            </button>
          </div>
        )}

        {step >= 0 && step < total && (
          <div key={step} className="card p-7 text-center animate-blur-in">
            <div className="flex justify-center gap-1.5 mb-5" aria-hidden="true">
              {CONTENT.doses.map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full transition-all ${i <= step ? "w-6 bg-forest-500" : "w-3 bg-sage-200 dark:bg-forest-800"}`} />
              ))}
            </div>
            <p className="text-sm font-semibold text-forest-600">{CONTENT.doses[step].title}</p>
            {CONTENT.doses[step].photo && (
              <img
                src={photoUrl(CONTENT.doses[step].photo)}
                alt=""
                className="w-full aspect-square object-cover rounded-2xl mt-4 shadow-md"
              />
            )}
            <p className="text-xl leading-relaxed font-semibold text-forest-950 mt-5 whitespace-pre-line">
              {CONTENT.doses[step].text}
            </p>
            <button onClick={next} className="btn-primary w-full mt-7 inline-flex items-center justify-center gap-1">
              {step === total - 1 ? "والجرعة الأخيرة" : "الجرعة التالية"}
              <ChevronLeft className="w-5 h-5" />
            </button>
          </div>
        )}

        {step === total && (
          <div className="card p-8 animate-fade-up">
            <div className="text-center">
              <div className="text-5xl mb-3">🎂</div>
              <h2 className="text-2xl font-extrabold text-forest-950">كل عام وأنتِ بخير يا {CONTENT.name}</h2>
            </div>
            <p className="text-lg leading-loose text-forest-900 mt-6 whitespace-pre-line">{CONTENT.letter}</p>
            <p className="mt-6 text-left font-bold text-forest-700 flex items-center justify-end gap-1.5 whitespace-pre-line">
              {CONTENT.signature} <Heart className="w-4 h-4 fill-pink-400 text-pink-400" />
            </p>
            <button onClick={() => { setStep(-1); }} className="btn-secondary w-full mt-7 text-sm">
              أعيدي الجرعة من البداية
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
