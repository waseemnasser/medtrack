import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { MonitorSmartphone } from "lucide-react";
import api from "../api";
import { useFeedback } from "../feedback/context";
import { endSessionLocally } from "../utils/session";

// «الخروج من كل الأجهزة»: لهاتف ضائع، أو حساب تُرك مفتوحاً على حاسوب آخر.
// الخادم يُسقط كل جلسة لهذا الحساب ويفكّ ربط كل الأجهزة بالتذكيرات (POST /auth/logout-all)
export default function LogoutEverywhere() {
    const navigate = useNavigate();
    const { confirm, toast } = useFeedback();
    const [busy, setBusy] = useState(false);

    const run = async () => {
        const ok = await confirm({
            title: "الخروج من كل الأجهزة؟",
            message: "يخرج هذا الجهاز وكل جهاز آخر دخل إلى حسابك، وتتوقف تذكيرات الجرعات عليها حتى تسجّل الدخول من جديد.",
            confirmLabel: "اخرج من كل الأجهزة",
            danger: true,
        });
        if (!ok) return;
        setBusy(true);
        try {
            await api.post("/auth/logout-all");
            await endSessionLocally(navigate, "خرجت من كل الأجهزة. سجّل الدخول من جديد على الأجهزة التي تستعملها.");
        } catch (err) {
            setBusy(false);
            toast(!err.response ? "تعذّر الوصول إلى الخادم. حاول مجدداً." : err.response.data?.error || "تعذّر الخروج من كل الأجهزة.", "error");
        }
    };

    return (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <p className="flex-1 text-forest-800">
                فقدت هاتفك أو تركت حسابك مفتوحاً على جهاز آخر؟ أخرج كل الأجهزة دفعة واحدة، ثم ادخل من جديد على جهازك.
            </p>
            <button type="button" onClick={run} disabled={busy}
                className="btn-secondary flex items-center justify-center gap-2 flex-shrink-0 disabled:opacity-50">
                <MonitorSmartphone className="w-5 h-5" /> الخروج من كل الأجهزة
            </button>
        </div>
    );
}
