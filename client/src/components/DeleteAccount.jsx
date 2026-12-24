import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Trash2 } from "lucide-react";
import api from "../api";
import PasswordInput from "./PasswordInput";
import Field, { FormError } from "./Field";
import { useFeedback } from "../feedback/context";
import { endSessionLocally } from "../utils/session";

// حذف الحساب نهائياً (DELETE /auth/account). يطلب كلمة المرور ثم تأكيداً أخيراً:
// لا تراجع بعده، والخادم يحذف كل البيانات معه ويرسل رسالة إلى البريد
export default function DeleteAccount() {
    const navigate = useNavigate();
    const { confirm } = useFeedback();
    const [open, setOpen] = useState(false);
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [deleting, setDeleting] = useState(false);

    const cancel = () => {
        setOpen(false);
        setPassword("");
        setError("");
    };

    const submit = async (e) => {
        e.preventDefault();
        if (!password) return setError("اكتب كلمة المرور لتأكيد الحذف");
        const ok = await confirm({
            title: "حذف الحساب نهائياً؟",
            message: "يُحذف الحساب وكل أفراد العائلة وأدويتهم وجرعاتهم ومواعيدهم وحساسيتهم وروابط المشاركة.\nلا يمكن التراجع عن هذا.",
            confirmLabel: "احذف حسابي",
            danger: true,
        });
        if (!ok) return;
        setError("");
        setDeleting(true);
        try {
            await api.delete("/auth/account", { data: { password } });
            await endSessionLocally(navigate, "حُذف حسابك وكل بياناته. أرسلنا تأكيداً إلى بريدك.");
        } catch (err) {
            setDeleting(false);
            setError(!err.response
                ? "تعذّر الوصول إلى الخادم. حاول مجدداً."
                : err.response.data?.error || "تعذّر حذف الحساب.");
        }
    };

    if (!open) {
        return (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <p className="flex-1 text-forest-800">
                    يحذف حسابك وكل ما فيه نهائياً من خوادم نبض. لا يمكن استرجاعه بعد ذلك.
                </p>
                <button type="button" onClick={() => setOpen(true)}
                    className="btn-secondary !text-red-600 !border-red-200 hover:!bg-red-50 flex items-center justify-center gap-2 flex-shrink-0">
                    <Trash2 className="w-5 h-5" /> حذف الحساب
                </button>
            </div>
        );
    }

    return (
        <form className="space-y-4" onSubmit={submit} noValidate>
            <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-800 dark:text-red-200 space-y-1">
                <strong className="block">سيُحذف نهائياً:</strong>
                <p>الحساب، وكل أفراد العائلة، وأدويتهم وجرعاتهم ومواعيدهم، والحساسية وجهات الطوارئ، وروابط المشاركة والإشعارات.</p>
            </div>

            <Field label="كلمة المرور الحالية" htmlFor="delete-password">
                <PasswordInput
                    id="delete-password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                />
            </Field>

            <FormError>{error}</FormError>

            <div className="flex flex-col-reverse sm:flex-row gap-3">
                <button type="button" onClick={cancel} className="btn-secondary">إلغاء</button>
                <button type="submit" disabled={deleting}
                    className="btn-primary !bg-red-600 hover:!bg-red-700 !shadow-none flex items-center justify-center gap-2 disabled:opacity-50">
                    {deleting
                        ? <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" aria-label="جارٍ الحذف" />
                        : <><Trash2 className="w-5 h-5" /> احذف حسابي نهائياً</>}
                </button>
            </div>
        </form>
    );
}
