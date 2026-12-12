// Odat tafsilotlari — karta bosilganda ochiladi.
// Sarlavha (ikonka, nom, yo'nalish, tur, Tahrirlash/O'chirish/Yopish),
// 3 ta KPI, oylik bajarilish matritsasi (ochiq kunni shu yerda o'zgartirish),
// bugungi ijro, zanjirni muzlatish, eslatma, takrorlanish jadvali.
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Edit3, Trash2, Flame, Trophy, CalendarCheck, ChevronLeft, ChevronRight, Check, X,
  Minus, Plus, Shield, ShieldCheck, Bell, Clock, Repeat, Timer, Sunrise, Sun, Moon,
} from "lucide-react";
import { Modal } from "../../components/Modal";
import { CustomTimePickerModal } from "../../components/CustomTimePickerModal";
import { resolveHabitIcon, habitToneClass } from "./components/HabitItem";
import { cleanHabitName } from "../../components/HabitIcon";
import { friendlyError } from "../../utils/friendlyError";
import { useHabitDay, markHabitOnDate, doneValue } from "../../hooks/useHabitDay";
import { useAllTimeLogsQuery, useFreezeInfoQuery, useLogsRangeQuery } from "../../hooks/queries";
import { useHabitMutations, getHabitReminder, setHabitReminder, type HabitFormData } from "../../hooks/useHabitMutations";
import { applyStreakFreeze, FREE_FREEZES_PER_MONTH, getHabitCompletionTimes } from "../../services/db";
import { analyzeCompletionTimes, MIN_TIMED, type DayPart } from "../../utils/habitTiming";
import { detectPreset, normalizeDays } from "../../utils/weekdays";
import { addDays, getTashkentToday, isTashkentDateOpen } from "../../utils/date";
import { useTashkentDay } from "../../hooks/useTashkentDay";
import { getHabitDomain, domainLabel } from "../../utils/habitCategory";
import { unitLabel } from "../../utils/habitUnit";
import {
  buildMonthCalendar, isMeasurable, longestStreak, monthResult, progressPct, valueStep, type DayStatus,
} from "../../utils/habitMetrics";
import { MONTHS_FULL, DAYS_SHORT, DAYS_FULL } from "../../utils/i18n";
import { useLang } from "../../store/LangContext";
import { useHaptics } from "../../hooks/useHaptics";
import type { Habit } from "../../services/supabase";

const AddHabitModal = lazy(() => import("../../components/AddHabitModal").then((m) => ({ default: m.AddHabitModal })));

const MON_FIRST = [1, 2, 3, 4, 5, 6, 0];
const pad = (n: number) => String(n).padStart(2, "0");

const CELL_CLS: Record<DayStatus, string> = {
  done: "bg-emerald-500 text-slate-950 font-bold border border-emerald-400",
  fail: "bg-rose-500/80 text-white border border-rose-400/60",
  freeze: "bg-sky-500/25 border border-sky-400/50 text-sky-300",
  empty: "bg-slate-800/40 border border-slate-800 text-slate-400",
  off: "bg-slate-900/40 border border-dashed border-slate-800 text-slate-600",
  future: "bg-slate-900/30 border border-slate-800/40 text-slate-600",
};

interface HabitDetailModalProps {
  habit: Habit;
  userId: string;
  onClose: () => void;
}

export function HabitDetailModal({ habit, userId, onClose }: HabitDetailModalProps) {
  const { t, lang } = useLang();
  const haptics = useHaptics();
  const queryClient = useQueryClient();
  const { today } = useTashkentDay();
  const yesterday = addDays(today, -1);

  const day = useHabitDay(userId, today);
  // Kesh yangilangach (tahrirlashdan keyin) odatning eng so'nggi ko'rinishi
  const live = day.habits.find((h) => h.id === habit.id) ?? habit;
  const negative = live.type === "negative";
  const measurable = !negative && isMeasurable(live);
  const target = live.target_value || 1;
  const Icon = resolveHabitIcon(live.emoji, live.name);
  const todayEntry = day.entryOf(live.id);

  const { update, remove } = useHabitMutations(userId);
  const freezeQ = useFreezeInfoQuery(userId);
  const allTimeQ = useAllTimeLogsQuery(userId);

  // ── Oy tanlash ──────────────────────────────────────────────────
  const [ym, setYm] = useState(() => ({ y: +today.slice(0, 4), m: +today.slice(5, 7) }));
  const mFirst = `${ym.y}-${pad(ym.m)}-01`;
  const mLast = `${ym.y}-${pad(ym.m)}-${pad(new Date(Date.UTC(ym.y, ym.m, 0)).getUTCDate())}`;
  const isCurrentMonth = today.slice(0, 7) === mFirst.slice(0, 7);
  const createdDay = live.created_at ? getTashkentToday(new Date(live.created_at)) : null;
  const canGoBack = !createdDay || createdDay.slice(0, 7) < mFirst.slice(0, 7);
  const monthLogsQ = useLogsRangeQuery(userId, mFirst, mLast < today ? mLast : today, { keepPrevious: true });

  // Kalendarda bosilgan kunlar — server javobigacha darhol ko'rinadi
  const [overrides, setOverrides] = useState<Record<string, "done" | "fail" | "none">>({});
  // Server rad etsa (masalan, kecha 09:00 dan keyin yopilgan) — kalendar
  // server holatiga qaytadi, aks holda xato xabaridan keyin ham belgi turardi
  useEffect(() => {
    const onRejected = (e: Event) => {
      const d = (e as CustomEvent<{ habitId?: string; date?: string }>).detail;
      if (!d || d.habitId !== live.id || !d.date) return;
      setOverrides((o) => {
        if (!(d.date! in o)) return o;
        const { [d.date!]: _drop, ...rest } = o;
        return rest;
      });
    };
    window.addEventListener("habit-sync-rejected", onRejected);
    return () => window.removeEventListener("habit-sync-rejected", onRejected);
  }, [live.id]);

  const frozen = useMemo(() => new Set<string>(freezeQ.data?.dates || []), [freezeQ.data?.dates]);

  const { doneSet, failSet } = useMemo(() => {
    const done = new Set<string>();
    const fail = new Set<string>();
    for (const l of monthLogsQ.data || []) {
      if (l.habit_id !== live.id) continue;
      (l.completed ? done : fail).add(l.log_date);
    }
    // Bugun — har bosishda yangilanadigan kunlik keshdan
    if (isCurrentMonth) {
      done.delete(today); fail.delete(today);
      if (todayEntry.status === "done") done.add(today);
      else if (todayEntry.status === "fail" && !(measurable && todayEntry.value > 0)) fail.add(today);
    }
    for (const [d, s] of Object.entries(overrides)) {
      if (d === today) continue;
      done.delete(d); fail.delete(d);
      if (s === "done") done.add(d);
      else if (s === "fail") fail.add(d);
    }
    return { doneSet: done, failSet: fail };
  }, [monthLogsQ.data, live.id, isCurrentMonth, today, todayEntry, overrides, measurable]);

  // Hafta kunlari (052): rejalashtirilmagan kunlar matritsada xira, foizga kirmaydi
  const schedule = live.days_of_week;
  const cells = buildMonthCalendar(ym.y, ym.m, today, doneSet, failSet, frozen, schedule);
  const month = monthResult(ym.y, ym.m, today, createdDay, doneSet, frozen, schedule);

  // ── KPI ─────────────────────────────────────────────────────────
  const currentStreak = day.streaks[live.id] ?? 0;
  const recordStreak = useMemo(() => {
    const dates = (allTimeQ.data || []).filter((l: any) => l.habit_id === live.id).map((l: any) => l.log_date as string);
    if (todayEntry.status === "done") dates.push(today);
    return Math.max(longestStreak(dates, frozen, schedule), currentStreak);
  }, [allTimeQ.data, live.id, todayEntry.status, today, frozen, currentStreak, schedule]);

  // ── "Ko'pincha soat nechada" (053: completed_at) ─────────────────
  const timingQ = useQuery({
    queryKey: ["habitTiming", userId, live.id, todayEntry.status],
    queryFn: () => getHabitCompletionTimes(userId, live.id),
    staleTime: 5 * 60_000,
    meta: { persist: false },
  });
  const timing = useMemo(() => analyzeCompletionTimes(timingQ.data || []), [timingQ.data]);
  const days = normalizeDays(schedule);
  const daysPreset = detectPreset(days);

  // ── Kalendar kuni bosilganda ─────────────────────────────────────
  const onDayPress = (date: string, status: DayStatus) => {
    if (status === "future") return;
    if (!isTashkentDateOpen(date)) {
      toast.info(t("hd_day_locked"));
      return;
    }
    haptics.impactLight();
    if (date === today) {
      day.toggleDone(live);
      return;
    }
    const next = status === "done" ? "none" : "done";
    markHabitOnDate(userId, live, date, next, next === "done" ? doneValue(live) : 0);
    setOverrides((o) => ({ ...o, [date]: next }));
  };

  const shiftMonth = (delta: number) => {
    setYm(({ y, m }) => {
      const idx = y * 12 + (m - 1) + delta;
      return { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
    });
  };

  // ── Muzlatish ───────────────────────────────────────────────────
  const freezeLeft = Math.max(
    0,
    FREE_FREEZES_PER_MONTH + (freezeQ.data?.extra ?? 0) - (freezeQ.data?.monthly ?? 0)
  );
  const freezeTarget = !frozen.has(yesterday) ? yesterday : !frozen.has(today) ? today : null;
  const [freezing, setFreezing] = useState(false);
  const handleFreeze = async () => {
    if (!freezeTarget) return;
    if (freezeLeft <= 0) { toast.info(t("hd_freeze_none_left")); return; }
    setFreezing(true);
    try {
      const { remaining } = await applyStreakFreeze(freezeTarget);
      haptics.notificationSuccess();
      toast.success(t("hd_freeze_done").replace("{n}", String(remaining)));
      queryClient.invalidateQueries({ queryKey: ["freezes", userId] });
    } catch (e: any) {
      const msg = String(e?.message || "");
      if (msg.includes("no_freezes_left")) toast.info(t("hd_freeze_none_left"));
      else if (msg.includes("already_frozen")) toast.info(t("hd_freeze_already"));
      else if (msg.includes("date_not_allowed")) toast.error(t("log_locked_error"));
      else if (msg.includes("use_streak_freeze") || e?.code === "PGRST202") toast.error(t("hd_freeze_server_old"));
      else toast.error(t("hd_freeze_error"), { description: msg });
      queryClient.invalidateQueries({ queryKey: ["freezes", userId] });
    } finally {
      setFreezing(false);
    }
  };

  // ── Eslatma ─────────────────────────────────────────────────────
  const [reminder, setReminder] = useState<string | null>(() => getHabitReminder(live.id));
  const [reminderPickerOpen, setReminderPickerOpen] = useState(false);
  const saveReminder = async (time: string | null) => {
    const prev = reminder;
    setReminder(time);
    try {
      await setHabitReminder(live.id, time, userId);
      if (time) toast.success(t("hd_reminder_saved"));
    } catch (e: any) {
      // Qo'yilmadi — tugma haqiqiy holatga qaytadi
      setReminder(prev);
      const msg = String(e?.message);
      toast.error(t(msg.includes("notif_unsupported") ? "notif_web_only" : msg.includes("notif_denied") ? "hd_reminder_denied" : "hd_reminder_failed"));
    }
  };

  // ── Tahrirlash / o'chirish ──────────────────────────────────────
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const handleEditSave = async (data: HabitFormData) => {
    await update(live.id, data, live);
    setReminder(data.reminder || null);
    setEditing(false);
  };
  const handleDelete = async () => {
    try {
      await remove(live.id);
      toast.success(t("hd_deleted"));
      onClose();
    } catch (e: any) {
      toast.error(friendlyError(e, t("error")));
    }
  };

  const domain = getHabitDomain(live.name, live.emoji);

  const header = (
    <div className="flex items-center gap-3 min-w-0">
      <div className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${habitToneClass(live)}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-bold text-white truncate">{cleanHabitName(live.name)}</h2>
        <div className="flex items-center gap-1.5 mt-0.5">
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">{domainLabel(t, domain)}</span>
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${negative ? "bg-rose-500/10 text-rose-300" : "bg-emerald-500/10 text-emerald-300"}`}>
            {t(negative ? "hd_type_negative" : "hd_type_positive")}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <button type="button" onClick={() => setEditing(true)} aria-label={t("hd_edit")} className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer">
          <Edit3 className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => setConfirmDelete(true)} aria-label={t("hd_delete")} className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <>
      <Modal isOpen onClose={onClose} title={header}>
        {confirmDelete && (
          <div className="p-3 rounded-2xl border border-rose-500/30 bg-rose-950/30 space-y-2.5">
            <p className="text-xs text-rose-200">{t("hd_delete_confirm")}</p>
            <div className="flex gap-2">
              <button type="button" onClick={handleDelete} className="flex-1 min-h-10 py-2 rounded-xl bg-rose-500 text-white text-xs font-bold cursor-pointer">
                {t("hd_delete_yes")}
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="flex-1 min-h-10 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer">
                {t("hd_cancel")}
              </button>
            </div>
          </div>
        )}

        {/* KPI */}
        <div className="grid grid-cols-3 gap-2">
          <Kpi icon={Flame} color="text-orange-400" label={t("hd_kpi_current")} value={t("hd_days").replace("{n}", String(currentStreak))} />
          <Kpi icon={Trophy} color="text-amber-400" label={t("hd_kpi_record")} value={t("hd_days").replace("{n}", String(recordStreak))} />
          <Kpi icon={CalendarCheck} color="text-emerald-400" label={t("hd_kpi_month")} value={`${month.pct}%`} sub={`${month.done}/${month.eligible}`} />
        </div>

        {/* Oylik matritsa */}
        <section className="rounded-2xl border border-slate-800 bg-slate-950/40 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-200">{t("hd_calendar")}</h3>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => shiftMonth(-1)} disabled={!canGoBack} aria-label={t("anl_prev_month")} className="w-10 h-10 flex items-center justify-center rounded-xl bg-slate-800/70 text-slate-300 disabled:opacity-30 cursor-pointer">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-[11px] text-slate-200 w-24 text-center">{MONTHS_FULL[lang][ym.m - 1]} {ym.y}</span>
              <button type="button" onClick={() => shiftMonth(1)} disabled={isCurrentMonth} aria-label={t("anl_next_month")} className="w-10 h-10 flex items-center justify-center rounded-xl bg-slate-800/70 text-slate-300 disabled:opacity-30 cursor-pointer">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1">
            {MON_FIRST.map((d) => (
              <span key={d} className="text-center text-[10px] text-slate-500">{DAYS_SHORT[lang][d]}</span>
            ))}
            {cells.map((c, i) =>
              c ? (
                <button
                  key={c.date}
                  type="button"
                  onClick={() => onDayPress(c.date, c.status)}
                  disabled={c.status === "future"}
                  className={`aspect-square rounded-lg text-[11px] font-mono flex items-center justify-center transition-all active:scale-90 cursor-pointer disabled:cursor-default ${CELL_CLS[c.status]} ${c.isToday ? "ring-2 ring-emerald-400" : ""}`}
                >
                  {c.day}
                </button>
              ) : (
                <span key={`e${i}`} />
              )
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] text-slate-400">
            <Legend cls="bg-emerald-500" label={t("hd_legend_done")} />
            <Legend cls="bg-rose-500/80" label={t("hd_legend_fail")} />
            <Legend cls="bg-sky-500/40 border border-sky-400/50" label={t("hd_legend_freeze")} />
            <Legend cls="bg-slate-900 border border-dashed border-slate-700" label={t("hd_legend_off")} />
          </div>
        </section>

        {/* Ko'pincha soat nechada bajariladi */}
        <section className="rounded-2xl border border-slate-800 bg-slate-950/40 p-3 space-y-2.5">
          <h3 className="text-xs font-bold text-slate-200 flex items-center gap-2">
            <Timer className="w-4 h-4 text-cyan-400" /> {t("hd_timing_title")}
          </h3>
          {timingQ.isPending ? (
            <div className="h-16 rounded-xl bg-slate-800/40 animate-pulse" />
          ) : timing.total === 0 ? (
            <p className="text-[11px] text-slate-400">{t("hd_timing_no_days")}</p>
          ) : (
            <>
              {timing.peakWindow ? (
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-cyan-500/10 border border-cyan-500/25 p-2.5">
                    <p className="text-[10px] text-cyan-300/80">{t("hd_timing_peak")}</p>
                    <p className="font-mono text-sm font-bold text-white mt-0.5">{timing.peakWindow}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">{t("hd_timing_typical").replace("{time}", timing.typicalTime || "")}</p>
                  </div>
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-2.5">
                    <p className="text-[10px] text-emerald-300/80">{t("hd_timing_best_day")}</p>
                    <p className="text-sm font-bold text-white mt-0.5">
                      {timing.bestWeekdays.map((d) => DAYS_FULL[lang][d % 7]).join(", ") || "—"}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-[11px] text-slate-400">
                    {t("hd_timing_need_more").replace("{n}", String(MIN_TIMED)).replace("{have}", String(timing.timed))}
                  </p>
                  {timing.bestWeekdays.length > 0 && (
                    <p className="text-[11px] text-slate-300">
                      {t("hd_timing_best_day")}: <span className="font-semibold text-white">{timing.bestWeekdays.map((d) => DAYS_FULL[lang][d % 7]).join(", ")}</span>
                    </p>
                  )}
                </div>
              )}
              {timing.peakWindow && (
                <div className="space-y-1.5">
                  {([
                    ["morning", Sunrise, "bg-amber-400"],
                    ["afternoon", Sun, "bg-orange-400"],
                    ["evening", Moon, "bg-violet-400"],
                  ] as [DayPart, React.ElementType, string][]).map(([part, PartIcon, bar]) => (
                    <div key={part} className="flex items-center gap-2 text-[11px]">
                      <PartIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="w-20 text-slate-300">{t(`hd_part_${part}` as "hd_part_morning")}</span>
                      <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div className={`h-full rounded-full ${bar}`} style={{ width: `${timing.dayParts[part]}%` }} />
                      </div>
                      <span className="w-9 text-right font-mono text-slate-400">{timing.dayParts[part]}%</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>

        {/* Bugungi ijro */}
        <section className="space-y-2">
          <h3 className="text-xs font-bold text-slate-200">{t("hd_today")}</h3>
          {negative ? (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => day.toggleDone(live)} className={`py-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border ${todayEntry.status === "done" ? "bg-emerald-500 text-slate-950 border-emerald-400" : "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"}`}>
                <Check className="w-4 h-4" /> {t("hd_kept_today")}
              </button>
              <button type="button" onClick={() => day.toggleFail(live)} className={`py-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border ${todayEntry.status === "fail" ? "bg-rose-500 text-white border-rose-400" : "bg-rose-500/10 text-rose-300 border-rose-500/30"}`}>
                <X className="w-4 h-4" /> {t("hd_broke_today")}
              </button>
            </div>
          ) : measurable ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-950/40 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <button type="button" onClick={() => day.setValue(live, todayEntry.value - valueStep(target))} disabled={todayEntry.value <= 0} aria-label={t("log_decrease")} className="w-11 h-11 rounded-xl bg-slate-800 text-slate-200 flex items-center justify-center disabled:opacity-30 cursor-pointer active:scale-90">
                  <Minus className="w-5 h-5" />
                </button>
                <div className="text-center">
                  <p className="font-mono text-2xl font-bold text-white">
                    {todayEntry.value}<span className="text-sm text-slate-400"> / {target}</span>
                  </p>
                  <p className="text-[11px] text-slate-400">{live.unit ? unitLabel(t, live.unit) : t("minutes")}</p>
                </div>
                <button type="button" onClick={() => day.setValue(live, todayEntry.value + valueStep(target))} aria-label={t("log_increase")} className="w-11 h-11 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center cursor-pointer active:scale-90">
                  <Plus className="w-5 h-5" />
                </button>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${progressPct(todayEntry.value, target)}%` }} />
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => day.toggleDone(live)}
              className={`w-full py-3.5 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer border transition-all active:scale-[0.99] ${todayEntry.status === "done" ? "bg-emerald-500 text-slate-950 border-emerald-400" : "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"}`}
            >
              <Check className="w-4 h-4" />
              {todayEntry.status === "done" ? t("hd_marked_done") : t("hd_mark_done")}
            </button>
          )}
        </section>

        {/* Muzlatish */}
        <section className="rounded-2xl border border-sky-500/25 bg-sky-950/20 p-3 space-y-2">
          <div className="flex items-center gap-2">
            {freezeTarget ? <Shield className="w-4 h-4 text-sky-300" /> : <ShieldCheck className="w-4 h-4 text-sky-300" />}
            <h3 className="text-xs font-bold text-sky-100">{t("hd_freeze_title")}</h3>
          </div>
          <p className="text-[11px] text-sky-200/80">{t("hd_freeze_hint").replace("{n}", String(freezeLeft))}</p>
          {freezeTarget ? (
            <button
              type="button"
              onClick={handleFreeze}
              disabled={freezing || freezeQ.isPending}
              className="w-full py-2.5 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {freezeTarget === yesterday ? t("hd_freeze_yesterday") : t("hd_freeze_today")}
            </button>
          ) : (
            <p className="text-[11px] font-semibold text-sky-300">{t("hd_freeze_active")}</p>
          )}
        </section>

        {/* Eslatma */}
        <section className="rounded-2xl border border-slate-800 bg-slate-950/40 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className={`w-4 h-4 ${reminder ? "text-emerald-400" : "text-slate-500"}`} />
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-slate-200">{t("hd_reminder")}</h3>
                <p className="text-[11px] text-slate-400 truncate">
                  {reminder ? t("hd_reminder_on").replace("{time}", reminder) : t("hd_reminder_off")}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={!!reminder}
              aria-label={t("hd_reminder")}
              onClick={() => saveReminder(reminder ? null : "09:00")}
              className="h-11 w-12 flex items-center cursor-pointer shrink-0"
            >
              <span className={`w-12 h-6 rounded-full relative transition-colors ${reminder ? "bg-emerald-500" : "bg-slate-700"}`}>
                <span className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${reminder ? "left-7" : "left-1"}`} />
              </span>
            </button>
          </div>
          {reminder && (
            <button
              type="button"
              onClick={() => setReminderPickerOpen(true)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl bg-slate-900 border border-slate-800 hover:border-emerald-500/40 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2 text-xs text-slate-300">
                <Clock className="w-4 h-4 text-emerald-400" /> {t("hd_reminder")}
              </span>
              <span className="font-mono text-sm font-bold text-emerald-400">{reminder}</span>
            </button>
          )}
          <CustomTimePickerModal
            isOpen={reminderPickerOpen}
            title={t("tp_reminder")}
            initialTime={reminder || "09:00"}
            onConfirm={(v) => saveReminder(v)}
            onClear={() => saveReminder(null)}
            onClose={() => setReminderPickerOpen(false)}
          />
        </section>

        {/* Takrorlanish jadvali */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-200 flex items-center gap-2">
              <Repeat className="w-4 h-4 text-slate-400" /> {t("hd_schedule")}
            </h3>
            <span className="text-[11px] text-emerald-400">
              {daysPreset === "every" ? t("days_every") : daysPreset === "work" ? t("days_work") : daysPreset === "weekend" ? t("days_weekend") : `${days.length} / 7`}
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {MON_FIRST.map((d) => {
              const on = days.includes(d === 0 ? 7 : d);
              return (
                <span
                  key={d}
                  className={`py-1.5 rounded-lg text-center text-[11px] font-bold border ${on ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300" : "bg-slate-900/40 border-dashed border-slate-800 text-slate-600"}`}
                >
                  {DAYS_SHORT[lang][d]}
                </span>
              );
            })}
          </div>
          {measurable && (
            <p className="text-[11px] text-slate-400">
              {t("hd_target").replace("{n}", String(target)).replace("{unit}", live.unit ? unitLabel(t, live.unit) : t("minutes"))}
            </p>
          )}
        </section>
      </Modal>

      {editing && (
        <Suspense fallback={null}>
          <AddHabitModal
            isOpen={editing}
            onClose={() => setEditing(false)}
            onAdd={handleEditSave}
            initialData={{ ...live, reminder: reminder || undefined }}
          />
        </Suspense>
      )}
    </>
  );
}

function Kpi({ icon: Icon, color, label, value, sub }: { icon: React.ElementType; color: string; label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/40 p-2.5 text-center">
      <Icon className={`w-4 h-4 mx-auto ${color}`} />
      <p className="font-mono text-base font-bold text-white mt-1 leading-tight">{value}</p>
      {sub && <p className="text-[10px] text-slate-400">{sub}</p>}
      <p className="text-[10px] text-slate-400 mt-0.5 leading-tight">{label}</p>
    </div>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`w-2.5 h-2.5 rounded-sm ${cls}`} />
      {label}
    </span>
  );
}
