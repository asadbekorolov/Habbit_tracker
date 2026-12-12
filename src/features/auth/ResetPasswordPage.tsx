// Parolni tiklash havolasidan kelganda — yangi parol o'rnatish.
// Ko'rinishi kirish sahifasi bilan bir xil (shisha karta, emerald urg'u).
import React, { useState } from "react";
import { supabase } from "../../services/supabase";
import { KeyRound, Lock, ShieldCheck, ArrowRight, Loader2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { useLang } from "../../store/LangContext";
import { InputField } from "./AuthInput";

export const ResetPasswordPage = ({ onComplete, onCancel }: { onComplete: () => void; onCancel?: () => void }) => {
  const { t } = useLang();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 6) return setError(t("auth_err_password_min"));
    if (password !== confirmPassword) return setError(t("auth_err_password_mismatch"));

    setLoading(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) throw err;
      toast.success(t("reset_success"));
      onComplete();
    } catch (err: any) {
      const msg = String(err?.message || "").toLowerCase();
      console.warn("updateUser", err);
      setError(msg.includes("different from the old") ? t("reset_same_error") : t("reset_error"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-950 text-white flex flex-col justify-center items-center px-4 py-8 relative overflow-clip">
      <div className="absolute top-1/4 -left-32 w-96 h-96 bg-emerald-500/15 rounded-full blur-[128px] pointer-events-none" />
      <div className="absolute bottom-1/4 -right-32 w-96 h-96 bg-teal-500/15 rounded-full blur-[128px] pointer-events-none" />

      <div className="flex flex-col items-center text-center w-full max-w-sm mb-6 z-10">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-400/20 to-teal-600/10 border border-emerald-500/30 flex items-center justify-center shadow-xl shadow-emerald-500/10 mb-4">
          <KeyRound size={30} className="text-emerald-400" />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight">{t("reset_new_title")}</h1>
        <p className="text-xs text-slate-400 mt-1.5 max-w-xs font-medium leading-relaxed">{t("reset_new_sub")}</p>
      </div>

      <form
        onSubmit={handleUpdatePassword}
        className="w-full max-w-sm rounded-3xl bg-slate-900/80 backdrop-blur-2xl border border-white/10 p-6 shadow-2xl relative z-10"
      >
        <InputField
          icon={Lock}
          label={t("reset_new_label")}
          placeholder={t("login_password_min_ph")}
          isPassword
          showPassword={showPass}
          onTogglePassword={() => setShowPass((v) => !v)}
          value={password}
          onChange={(v: string) => { setPassword(v); setError(""); }}
          autoFocus
        />
        <InputField
          icon={ShieldCheck}
          label={t("auth_confirm_password_label")}
          placeholder={t("login_repeat_ph")}
          isPassword
          showPassword={showConfirm}
          onTogglePassword={() => setShowConfirm((v) => !v)}
          value={confirmPassword}
          onChange={(v: string) => { setConfirmPassword(v); setError(""); }}
        />

        {error && (
          <div role="alert" className="mb-3.5 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-medium flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full h-12 mt-1 rounded-2xl bg-emerald-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60"
        >
          {loading ? <Loader2 size={18} className="animate-spin" /> : <>{t("reset_submit")}<ArrowRight size={18} /></>}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="w-full min-h-11 mt-2 rounded-2xl text-slate-400 text-xs font-semibold hover:text-white transition-colors disabled:opacity-60"
          >
            {t("reset_cancel")}
          </button>
        )}
      </form>
    </div>
  );
};
