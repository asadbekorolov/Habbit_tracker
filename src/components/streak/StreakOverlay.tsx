import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Flame, Snowflake, Moon, AlertTriangle } from "lucide-react";
import { useLang } from "../../store/LangContext";
import { DAYS_SHORT } from "../../utils/i18n";
import { isoWeekdayOf } from "../../utils/date";
import { isStreakMilestone, type DayMark, type DayStreak } from "../../utils/streaks";
import { streakHaptic } from "../../services/streakHaptics";
import { soundService } from "../../services/soundService";
import { useScrollLock } from "../../hooks/useScrollLock";

export type StreakOverlayMode = "celebrate" | "info";

// Olov atrofidan sachraydigan uchqunlar (burchak, masofa)
const SPARKS = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2;
  const r = 90 + (i % 3) * 22;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r - 20, size: 4 + (i % 3) * 2, delay: 0.12 + (i % 4) * 0.04 };
});

// Nishonlash ketma-ketligi (ms): olov → son almashadi → bugungi kun to'ladi
const T_NUMBER = 650;
const T_TODAY = 1050;

/**
 * Seriya oynasi.
 *  - celebrate — kunning birinchi odati: olov otilib chiqadi, son N → N+1,
 *    bugungi kun to'ladi, har bosqichda vibratsiya.
 *  - info — tepa paneldagi olov bosilganda: joriy holat va xavf.
 */
export function StreakOverlay({ mode, streak, onClose }: { mode: StreakOverlayMode; streak: DayStreak; onClose: () => void }) {
  const { t, lang } = useLang();
  useScrollLock(true);
  const celebrate = mode === "celebrate";
  const [shown, setShown] = useState(celebrate ? Math.max(0, streak.current - 1) : streak.current);
  const [todayLit, setTodayLit] = useState(!celebrate);

  useEffect(() => {
    if (!celebrate) {
      if (streak.current > 0 && !streak.doneToday) void streakHaptic("warning");
      return;
    }
    void streakHaptic("pop");
    soundService.play("streak_levelup");
    const a = window.setTimeout(() => {
      setShown(streak.current);
      void streakHaptic("tick");
    }, T_NUMBER);
    const b = window.setTimeout(() => {
      setTodayLit(true);
      void streakHaptic("success");
    }, T_TODAY);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
    // Faqat ochilganda bir marta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!celebrate) setShown(streak.current);
  }, [celebrate, streak.current]);

  const lit = streak.doneToday || (celebrate && todayLit);
  const n = streak.current;
  const subtitle = celebrate
    ? isStreakMilestone(n)
      ? t("streak_sub_milestone").replace("{n}", String(n))
      : n <= 1
      ? t("streak_sub_new")
      : t("streak_sub_keep")
    : streak.needsYesterday
    ? t("streak_needs_yesterday")
    : streak.doneToday
    ? t("streak_info_done")
    : n > 0
    ? t("streak_info_pending")
    : t("streak_info_zero");
  const warn = !celebrate && (streak.needsYesterday || (!streak.doneToday && n > 0));

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={t("streak_info_title")}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center px-6 bg-app/95 backdrop-blur-md overscroll-contain"
      style={{ paddingTop: "env(safe-area-inset-top, 0px)", paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="w-full max-w-sm flex flex-col items-center text-center">
        {/* Olov */}
        <div className="relative w-44 h-44 flex items-center justify-center mb-2">
          <motion.div
            className="absolute inset-4 rounded-full blur-3xl"
            style={{ background: lit ? "rgba(249,115,22,0.45)" : "rgba(100,116,139,0.25)" }}
            animate={{ scale: [1, 1.2, 1], opacity: [0.7, 1, 0.7] }}
            transition={{ duration: 1.8, repeat: Infinity }}
          />
          {celebrate &&
            SPARKS.map((s, i) => (
              <motion.span
                key={i}
                className="absolute rounded-full bg-amber-300"
                style={{ width: s.size, height: s.size }}
                initial={{ x: 0, y: 10, opacity: 0, scale: 0.4 }}
                animate={{ x: s.x, y: s.y, opacity: [0, 1, 0], scale: [0.4, 1, 0.6] }}
                transition={{ duration: 0.9, delay: s.delay, ease: "easeOut" }}
              />
            ))}
          <motion.div
            initial={celebrate ? { scale: 0, rotate: -25, y: 30 } : { scale: 0.9 }}
            animate={celebrate ? { scale: [0, 1.3, 0.92, 1], rotate: [-25, 12, -4, 0], y: 0 } : { scale: 1 }}
            transition={{ duration: celebrate ? 0.75 : 0.3, ease: "easeOut" }}
            className="relative"
          >
            <motion.div
              animate={{ scaleY: [1, 1.07, 0.97, 1], scaleX: [1, 0.96, 1.03, 1] }}
              transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
              style={{ transformOrigin: "50% 95%" }}
              className="relative"
            >
              <Flame
                size={136}
                strokeWidth={1.4}
                className={lit ? "text-orange-500" : "text-slate-600"}
                fill="currentColor"
              />
              <Flame
                size={64}
                strokeWidth={0}
                className={`absolute left-1/2 -translate-x-1/2 bottom-3 ${lit ? "text-amber-300" : "text-slate-500"}`}
                fill="currentColor"
              />
            </motion.div>
          </motion.div>
        </div>

        {/* Son: eski yuqoriga chiqib ketadi, yangisi pastdan */}
        <div className="relative h-[84px] w-full overflow-hidden flex justify-center">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={shown}
              initial={{ y: 70, opacity: 0, scale: 0.7 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: -70, opacity: 0, scale: 0.7 }}
              transition={{ type: "spring", stiffness: 380, damping: 20 }}
              className={`text-7xl font-black font-mono tracking-tight leading-none ${lit ? "text-orange-400" : "text-slate-400"}`}
            >
              {shown}
            </motion.span>
          </AnimatePresence>
        </div>

        <motion.h2
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: celebrate ? 0.8 : 0.1 }}
          className="text-2xl font-black text-white mt-1"
        >
          {t("streak_title").replace("{n}", String(n))}
        </motion.h2>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: celebrate ? 0.95 : 0.15 }}
          className={`text-sm mt-2 leading-snug px-2 flex items-start justify-center gap-1.5 ${warn ? "text-amber-300" : "text-slate-300"}`}
        >
          {warn && <AlertTriangle size={16} className="shrink-0 mt-0.5" />}
          <span>{subtitle}</span>
        </motion.p>

        {/* Oxirgi 7 kun */}
        <div className="w-full mt-7 p-4 rounded-3xl bg-slate-900/70 border border-slate-800 grid grid-cols-7 gap-1.5">
          {streak.week.map((d, i) => {
            const isToday = i === streak.week.length - 1;
            const mark: DayMark = isToday && celebrate ? (todayLit ? "done" : "today") : d.mark;
            return (
              <div key={d.date} className="flex flex-col items-center gap-1.5">
                <span className={`text-[10px] font-bold ${isToday ? "text-orange-300" : "text-slate-500"}`}>
                  {DAYS_SHORT[lang][isoWeekdayOf(d.date) % 7]}
                </span>
                <DayDot mark={mark} pop={isToday && celebrate && todayLit} />
              </div>
            );
          })}
        </div>

        <motion.button
          type="button"
          onClick={onClose}
          data-modal-close-trigger
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: celebrate ? 1.25 : 0.2 }}
          whileTap={{ scale: 0.96 }}
          className="w-full mt-6 h-13 py-3.5 rounded-2xl bg-emerald-500 text-slate-950 text-sm font-black uppercase tracking-wider shadow-[0_5px_0_var(--color-emerald-700)] active:shadow-none active:translate-y-[5px] transition-[box-shadow,transform]"
        >
          {celebrate ? t("streak_continue") : t("streak_close")}
        </motion.button>
      </div>
    </motion.div>
  );
}

function DayDot({ mark, pop }: { mark: DayMark; pop: boolean }) {
  const base = "w-9 h-9 rounded-full flex items-center justify-center";
  if (mark === "done") {
    return (
      <motion.div
        initial={pop ? { scale: 0 } : false}
        animate={{ scale: pop ? [0, 1.35, 1] : 1 }}
        transition={{ duration: 0.45 }}
        className={`${base} bg-gradient-to-b from-amber-400 to-orange-600 shadow-[0_0_12px_rgba(249,115,22,0.45)]`}
      >
        <Flame size={17} className="text-white" fill="currentColor" />
      </motion.div>
    );
  }
  if (mark === "freeze") {
    return (
      <div className={`${base} bg-sky-500/15 border border-sky-400/40`}>
        <Snowflake size={15} className="text-sky-300" />
      </div>
    );
  }
  if (mark === "rest") {
    return (
      <div className={`${base} bg-slate-800/80 border border-slate-700`}>
        <Moon size={14} className="text-slate-400" />
      </div>
    );
  }
  if (mark === "today") {
    return <div className={`${base} border-2 border-dashed border-orange-400/70 animate-pulse`} />;
  }
  return <div className={`${base} bg-slate-800/50 border border-slate-700/60`} />;
}
