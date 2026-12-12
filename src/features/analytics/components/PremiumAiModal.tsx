// Tahlil (Analytics) — pullik AI tahlil uchun tasdiq oynasi.
// Har qanday pullik yo'l shu yerdan o'tadi: narx ko'rinadi, ikki marta yechilmaydi.
import { Loader2, Sparkles, Coins, Target, Clock, HeartHandshake, ShieldCheck } from "lucide-react";
import { Sheet, sheetBtn } from "../../../components/Sheet";
import type { AnalyticsData } from "../useAnalyticsData";

export function PremiumAiModal({ s }: { s: AnalyticsData }) {
  const { t, showPremiumAI, coachLoading, setShowPremiumAI, confirmPremiumAI, PREMIUM_AI_COST, canGenerateCoachNote, premiumIsUpdate } = s;
  const close = () => { if (!coachLoading) setShowPremiumAI(false); };

  const points = [
    { icon: Target, text: t("ai_modal_point_weak") },
    { icon: Clock, text: t("ai_modal_point_time") },
    { icon: HeartHandshake, text: t("ai_modal_point_mind") },
  ];

  return (
    <Sheet
      open={showPremiumAI}
      onClose={close}
      variant="dialog"
      widthClass="max-w-md"
      tone="warning"
      icon={<Sparkles className="w-5 h-5" />}
      title={premiumIsUpdate ? t("ai_modal_title_update") : t("ai_modal_title")}
      description={t("ai_modal_sub")}
      dismissible={!coachLoading}
    >
      <ul className="space-y-2.5 mb-5 p-4 rounded-2xl bg-white/5 border border-white/10">
        {points.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-2.5 text-[13px] text-slate-300 leading-snug">
            <Icon className="w-4 h-4 mt-0.5 shrink-0 text-amber-400/80" />
            <span>{text}</span>
          </li>
        ))}
      </ul>

      {/* Ma'lumot uchinchi tomon AI'ga ketadi — har to'lovdan oldin ochiq aytiladi */}
      <div className="mb-5 p-3.5 rounded-2xl border border-white/10" role="note" aria-label={t("ai_consent_title")}>
        <p className="flex items-center gap-2 text-xs font-semibold mb-1.5" style={{ color: "var(--foreground)" }}>
          <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400" /> {t("ai_consent_title")}
        </p>
        <p className="text-[11px] leading-snug" style={{ color: "var(--muted-foreground)" }}>{t("ai_consent_body")}</p>
      </div>

      <div className="flex justify-between items-center px-1 mb-5">
        <span className="text-sm text-slate-400">{t("ai_modal_price")}</span>
        <span className="flex items-center gap-1.5">
          <span className="font-mono text-base font-bold text-amber-400">{PREMIUM_AI_COST}</span>
          <Coins className="w-4 h-4 text-amber-400" />
        </span>
      </div>

      {!canGenerateCoachNote && (
        <p className="text-xs text-slate-400 text-center mb-4">{t("ai_coach_not_enough_data")}</p>
      )}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={close}
          disabled={coachLoading}
          className={`${sheetBtn.secondary} flex-1`}
        >
          {t("cancel")}
        </button>
        <button
          type="button"
          onClick={confirmPremiumAI}
          disabled={coachLoading || !canGenerateCoachNote}
          className="flex-1 h-12 rounded-2xl bg-amber-500 text-slate-950 text-sm font-bold active:scale-[0.98] transition flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {coachLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : t("ai_modal_confirm")}
        </button>
      </div>
    </Sheet>
  );
}
