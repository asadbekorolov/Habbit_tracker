// Tahlil (Analytics) — pullik AI tahlil uchun tasdiq oynasi.
// Har qanday pullik yo'l shu yerdan o'tadi: narx ko'rinadi, ikki marta yechilmaydi.
import { motion } from "framer-motion";
import { Loader2, Sparkles, Coins, Target, Clock, HeartHandshake } from "lucide-react";
import type { AnalyticsData } from "../useAnalyticsData";

export function PremiumAiModal({ s }: { s: AnalyticsData }) {
  const { t, coachLoading, setShowPremiumAI, confirmPremiumAI, PREMIUM_AI_COST, canGenerateCoachNote, premiumIsUpdate } = s;
  const close = () => { if (!coachLoading) setShowPremiumAI(false); };

  const points = [
    { icon: Target, text: t("ai_modal_point_weak") },
    { icon: Clock, text: t("ai_modal_point_time") },
    { icon: HeartHandshake, text: t("ai_modal_point_mind") },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={close}
    >
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="w-full max-w-md p-6 rounded-3xl bg-slate-900 border border-amber-500/30 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 shrink-0 rounded-2xl bg-amber-500/15 flex items-center justify-center">
            <Sparkles className="w-6 h-6 text-amber-400" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-white">
              {premiumIsUpdate ? t("ai_modal_title_update") : t("ai_modal_title")}
            </h2>
            <p className="text-xs text-slate-400">{t("ai_modal_sub")}</p>
          </div>
        </div>

        <ul className="space-y-2.5 mb-5 p-4 rounded-2xl bg-white/5 border border-white/10">
          {points.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-2.5 text-[13px] text-slate-300 leading-snug">
              <Icon className="w-4 h-4 mt-0.5 shrink-0 text-amber-400/80" />
              <span>{text}</span>
            </li>
          ))}
        </ul>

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
            data-modal-close-trigger
            onClick={close}
            disabled={coachLoading}
            className="flex-1 h-12 rounded-2xl bg-white/5 text-slate-300 text-sm font-semibold active:scale-95 transition-all disabled:opacity-50"
          >
            {t("cancel")}
          </button>
          <button
            type="button"
            onClick={confirmPremiumAI}
            disabled={coachLoading || !canGenerateCoachNote}
            className="flex-1 h-12 rounded-2xl bg-amber-500 text-black text-sm font-bold active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {coachLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : t("ai_modal_confirm")}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
