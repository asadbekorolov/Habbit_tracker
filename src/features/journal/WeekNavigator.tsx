// Kundalik — yagona hafta navigatori: tanlangan kun sarlavhasi, hafta
// almashtirish (< >) va 7 ta kun katagi (hafta kuni, sana, bajarilish foizi).
// Kun bosilsa — faqat tanlanadi (eslatma/kayfiyat o'sha kunga o'tadi);
// odatlar ro'yxati pastdagi "Kun odatlari" tugmasi bilan ochiladi.
// Foiz — o'sha kuni rejalashtirilgan odatlarga nisbatan (days_of_week).
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ListChecks } from "lucide-react";
import { useHabitsQuery, useLogsRangeQuery, useDayLogsQuery } from "../../hooks/queries";
import { addDays, getTashkentToday, parseDateStr } from "../../utils/date";
import { DAYS_SHORT, DAYS_FULL, MONTHS_FULL } from "../../utils/i18n";
import { weekDates, weekStartOf } from "../../utils/weekdays";
import { useLang } from "../../store/LangContext";
import { useHaptics } from "../../hooks/useHaptics";
import { isScheduledOn } from "../../utils/streaks";

interface WeekNavigatorProps {
  userId: string;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  /** "Kun odatlari" tugmasi — tanlangan kunning odatlari oynasi */
  onOpenDay: (date: string) => void;
}

export function WeekNavigator({ userId, selectedDate, onSelectDate, onOpenDay }: WeekNavigatorProps) {
  const { t, lang } = useLang();
  const haptics = useHaptics();
  const today = getTashkentToday();
  const [weekStart, setWeekStart] = useState(() => weekStartOf(selectedDate));

  // Tanlangan sana boshqa haftaga o'tsa — ko'rinadigan hafta ham ergashadi
  useEffect(() => { setWeekStart(weekStartOf(selectedDate)); }, [selectedDate]);

  const days = weekDates(weekStart);
  const weekEnd = days[6];
  const isCurrentWeek = weekStart === weekStartOf(today);

  const habitsQ = useHabitsQuery(userId);
  const logsQ = useLogsRangeQuery(userId, weekStart, weekEnd < today ? weekEnd : today, { keepPrevious: true });
  const todayQ = useDayLogsQuery(userId, today);

  const positive = useMemo(
    () => (habitsQ.data || []).filter((h) => h.type !== "negative"),
    [habitsQ.data]
  );

  // Har kun uchun: o'sha kuni rejalashtirilgan (va allaqachon yaratilgan)
  // ijobiy odatlardan nechtasi bajarildi. Rejada yo'q kun — foizsiz ("—").
  const statByDate = useMemo(() => {
    const done = new Map<string, Set<string>>();
    const add = (d: string, id: string) => {
      if (!done.has(d)) done.set(d, new Set());
      done.get(d)!.add(id);
    };
    for (const l of logsQ.data || []) if (l.completed && l.log_date !== today) add(l.log_date, l.habit_id);
    for (const l of todayQ.data || []) if (l.completed) add(today, l.habit_id);
    const out = new Map<string, { done: number; total: number; pct: number | null }>();
    for (const d of days) {
      if (d > today) continue;
      const planned = positive.filter(
        (h) => isScheduledOn(h.days_of_week, d) && (!h.created_at || getTashkentToday(new Date(h.created_at)) <= d)
      );
      const ids = done.get(d);
      const n = planned.filter((h) => ids?.has(h.id)).length;
      out.set(d, { done: n, total: planned.length, pct: planned.length ? Math.round((n / planned.length) * 100) : null });
    }
    return out;
  }, [logsQ.data, todayQ.data, positive, today, days.join()]);

  const sel = parseDateStr(selectedDate);
  const title = `${selectedDate === today ? `${t("today")} — ` : ""}${DAYS_FULL[lang][sel.getDay()]}`;
  const subtitle = `${sel.getDate()} ${MONTHS_FULL[lang][sel.getMonth()]}`;

  const shiftWeek = (delta: number) => {
    haptics.impactLight();
    setWeekStart((w) => addDays(w, delta * 7));
  };

  return (
    <section className="card-surface p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => shiftWeek(-1)}
          aria-label={t("journal_prev_week")}
          className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl bg-slate-800/70 text-slate-300 active:scale-95 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="text-center min-w-0">
          <p className="text-sm font-semibold text-slate-100 truncate">{title}</p>
          <p className="text-[11px] text-slate-400">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => shiftWeek(1)}
          disabled={isCurrentWeek}
          aria-label={t("journal_next_week")}
          className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl bg-slate-800/70 text-slate-300 active:scale-95 cursor-pointer disabled:opacity-30 disabled:cursor-default"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {days.map((d) => {
          const isFuture = d > today;
          const isSelected = d === selectedDate;
          const pct = statByDate.get(d)?.pct ?? 0;
          const free = !isFuture && statByDate.get(d)?.pct === null;
          const tone = isFuture
            ? "bg-slate-900/30 border-slate-800/40 text-slate-600"
            : free
            ? "bg-slate-800/40 border-slate-800 text-slate-500"
            : pct === 100
            ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
            : pct > 0
            ? "bg-emerald-950/30 border-emerald-500/20 text-emerald-400/90"
            : "bg-slate-800/40 border-slate-800 text-slate-400";
          return (
            <button
              key={d}
              type="button"
              disabled={isFuture}
              aria-pressed={isSelected}
              onClick={() => {
                haptics.impactLight();
                onSelectDate(d);
              }}
              className={`rounded-xl border py-2 flex flex-col items-center gap-0.5 transition-all active:scale-95 cursor-pointer disabled:cursor-default ${
                isSelected ? "bg-emerald-500 border-emerald-400 text-slate-950 shadow-[0_0_12px_rgb(var(--brand-rgb)/0.35)]" : tone
              } ${d === today && !isSelected ? "ring-1 ring-emerald-400/70" : ""}`}
            >
              <span className="text-[10px] opacity-80">{DAYS_SHORT[lang][parseDateStr(d).getDay()]}</span>
              <span className="text-sm font-mono font-bold leading-none">{+d.slice(8)}</span>
              <span className="text-[9px] font-mono opacity-80">{isFuture || free ? "—" : `${pct}%`}</span>
            </button>
          );
        })}
      </div>

      {/* Tanlangan kun odatlari — alohida, aniq amal */}
      {(() => {
        const st = statByDate.get(selectedDate);
        return (
          <button
            type="button"
            onClick={() => { haptics.impactLight(); onOpenDay(selectedDate); }}
            className="w-full h-11 px-3 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center gap-2.5 text-left active:scale-[0.99] transition-transform cursor-pointer"
          >
            <ListChecks className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="flex-1 min-w-0 text-sm font-semibold text-slate-200 truncate">{t("journal_view_day")}</span>
            <span className="text-xs text-slate-400 shrink-0">
              {st && st.total > 0
                ? <span className="tabular-nums">{t("journal_day_done").replace("{d}", String(st.done)).replace("{n}", String(st.total))}</span>
                : st ? t("journal_day_free") : null}
            </span>
            <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
          </button>
        );
      })()}
    </section>
  );
}
