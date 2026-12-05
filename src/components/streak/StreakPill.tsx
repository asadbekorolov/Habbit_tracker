import { motion } from "framer-motion";
import { Flame } from "lucide-react";
import { useLang } from "../../store/LangContext";
import { getTashkentHour } from "../../utils/date";
import type { DayStreak } from "../../utils/streaks";

/** Seriya xavf ostida: bugun hali bajarilmagan (yoki kecha belgilanmagan), lekin zanjir bor. */
export function isStreakAtRisk(s: DayStreak): boolean {
  return (s.current > 0 && !s.doneToday) || s.needsYesterday;
}

/**
 * Tepa paneldagi doimiy olov: bugun saqlangan — yonib turadi; xavf ostida —
 * kulrang va qizil nuqta (kechqurun yanada sezilarli); 0 — o'chgan.
 */
export function StreakPill({ streak, onClick }: { streak: DayStreak; onClick: () => void }) {
  const { t } = useLang();
  const hot = streak.doneToday && !streak.needsYesterday;
  const risk = isStreakAtRisk(streak);
  const late = getTashkentHour() >= 18;

  const tone = hot
    ? "bg-orange-500/15 border-orange-400/40 text-orange-400 shadow-[0_0_14px_rgba(249,115,22,0.25)]"
    : risk
    ? late
      ? "bg-red-500/10 border-red-500/50 text-red-300"
      : "bg-slate-900/60 border-orange-500/30 text-slate-300"
    : "bg-slate-900/60 border-slate-800 text-slate-500";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t("streak_pill_aria").replace("{n}", String(streak.current))}
      className={`relative flex items-center gap-1 px-2.5 h-9 rounded-full border transition-all active:scale-95 cursor-pointer whitespace-nowrap ${tone}`}
    >
      <motion.span
        className="flex"
        animate={hot ? { scale: [1, 1.15, 1], rotate: [0, -4, 4, 0] } : risk ? { rotate: [0, -8, 8, 0] } : {}}
        transition={{ duration: hot ? 1.6 : 0.9, repeat: Infinity, repeatDelay: hot ? 0 : 1.5 }}
        style={{ transformOrigin: "50% 90%" }}
      >
        <Flame size={15} fill={hot ? "currentColor" : "none"} strokeWidth={2.2} />
      </motion.span>
      <motion.span
        key={streak.current}
        initial={{ scale: 1.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 420, damping: 18 }}
        className="text-xs font-black font-mono tracking-tight"
      >
        {streak.current}
      </motion.span>
      {risk && (
        <span className="absolute -top-0.5 -right-0.5 flex w-2.5 h-2.5" aria-hidden>
          <span className="absolute inline-flex w-full h-full rounded-full bg-red-500 opacity-75 animate-ping" />
          <span className="relative inline-flex w-2.5 h-2.5 rounded-full bg-red-500 border border-[#090D16]" />
        </span>
      )}
    </button>
  );
}
