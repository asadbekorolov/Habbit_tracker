import { motion } from "framer-motion";
import { Flame, ChevronRight } from "lucide-react";
import { useLang } from "../../store/LangContext";
import { getTashkentHour } from "../../utils/date";
import type { DayStreak } from "../../utils/streaks";
import { isStreakAtRisk } from "./StreakPill";

/**
 * Bosh sahifadagi ogohlantirish: seriya bor, lekin bugun hali odat
 * bajarilmagan (yoki kecha belgilanmagan). Zanjirni uzishdan qo'rqish —
 * qaytib kelishning asosiy sababi.
 */
export function StreakRiskCard({ streak, onOpen }: { streak: DayStreak; onOpen: () => void }) {
  const { t } = useLang();
  if (!isStreakAtRisk(streak)) return null;

  const hour = getTashkentHour();
  const hoursLeft = Math.max(1, 24 - hour);
  const urgent = streak.needsYesterday || hour >= 18;
  const title = streak.needsYesterday
    ? t("streak_yesterday_title")
    : t("streak_risk_title").replace("{n}", String(streak.current));
  const sub = streak.needsYesterday
    ? t("streak_needs_yesterday")
    : t("streak_risk_sub").replace("{h}", String(hoursLeft));

  return (
    <motion.button
      type="button"
      onClick={onOpen}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      className={`w-full p-3.5 rounded-2xl border flex items-center gap-3 text-left active:scale-[0.98] transition-transform cursor-pointer ${
        urgent
          ? "bg-gradient-to-r from-red-500/15 to-orange-500/10 border-red-500/40"
          : "bg-gradient-to-r from-orange-500/15 to-amber-500/5 border-orange-500/30"
      }`}
    >
      <motion.div
        animate={{ rotate: [0, -10, 10, -6, 0] }}
        transition={{ duration: 0.8, repeat: Infinity, repeatDelay: urgent ? 0.8 : 2 }}
        style={{ transformOrigin: "50% 90%" }}
        className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${urgent ? "bg-red-500/20 text-red-300" : "bg-orange-500/20 text-orange-400"}`}
      >
        <Flame size={22} />
      </motion.div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-white leading-tight">{title}</p>
        <p className={`text-xs mt-0.5 leading-snug ${urgent ? "text-red-200/90" : "text-orange-200/80"}`}>{sub}</p>
      </div>
      <ChevronRight size={16} className="text-slate-500 shrink-0" />
    </motion.button>
  );
}
