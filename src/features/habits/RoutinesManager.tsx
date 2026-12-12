// Kun tartibi: "Bugun" vaqt chizig'i (bloklar + vaqtli odatlar) va bloklar ro'yxati.
//
// Ishonchlilik qoidalari:
//  * xato yashirilmaydi — sababi aytiladi (RoutineError);
//  * odatga bog'langan band odatning o'zi orqali belgilanadi (markHabitOnDate),
//    shuning uchun bosh sahifa, kundalik va bu yerda holat bir xil;
//  * belgini olib tashlash odatni "bajarilmadi" qilmaydi — "kutilmoqda"ga qaytaradi;
//  * o'chirishni 5 soniya ichida qaytarish mumkin.
import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  Plus, Trash2, Check, ChevronDown, Loader2, AlertTriangle, RefreshCw,
  CalendarClock, Bell, Sunrise, Briefcase, Moon,
} from "lucide-react";
import type { Habit, Profile, Routine, RoutineItem } from "../../services/supabase";
import { createRoutine, updateRoutine, deleteRoutine, setRoutineItemDone } from "../../services/db";
import { RoutineModal, type RoutineFormData, type RoutineFormItem } from "../../components/RoutineModal";
import { HabitIcon } from "../../components/HabitIcon";
import { useHaptics } from "../../hooks/useHaptics";
import { useRoutines } from "../../hooks/useRoutines";
import { useDayLogsQuery } from "../../hooks/queries";
import { useTashkentClock } from "../../hooks/useTashkentClock";
import { useRoutineEarlyReminder } from "../../hooks/useRoutineReminders";
import { markHabitOnDate, doneValue } from "../../hooks/useHabitDay";
import { useLang } from "../../store/LangContext";
import { DAYS_FULL, DAYS_SHORT, MONTHS_SHORT, type TKey } from "../../utils/i18n";
import { tashkentTodayAnchor } from "../../utils/date";
import {
  buildDayPlan, dayPresetOf, habitsInWindow, hm, DAY_PRESETS,
  type PlanBlock, type PlanEntry, type PlanStatus,
} from "../../utils/dayPlan";
import { routineIcon } from "../routines/routineIcons";

interface RoutinesManagerProps {
  profile: Profile;
  userHabits: Habit[];
}

const TEMPLATES = [
  { id: "morning", title: "rt_tpl_morning", start: "06:30", end: "08:00", icon: "Sunrise", Icon: Sunrise, days: DAY_PRESETS.every, items: ["rt_tpl_m1", "rt_tpl_m2", "rt_tpl_m3"] },
  { id: "focus", title: "rt_tpl_focus", start: "09:00", end: "13:00", icon: "Briefcase", Icon: Briefcase, days: DAY_PRESETS.weekdays, items: ["rt_tpl_f1", "rt_tpl_f2", "rt_tpl_f3"] },
  { id: "evening", title: "rt_tpl_evening", start: "21:30", end: "23:00", icon: "Moon", Icon: Moon, days: DAY_PRESETS.every, items: ["rt_tpl_e1", "rt_tpl_e2", "rt_tpl_e3"] },
] as const satisfies ReadonlyArray<{ id: string; title: TKey; items: readonly TKey[] } & Record<string, unknown>>;

export function RoutinesManager({ profile, userHabits }: RoutinesManagerProps) {
  const { t, lang } = useLang();
  const qc = useQueryClient();
  const haptics = useHaptics();
  const uid = profile.id;
  const key = ["routines", uid];

  const routinesQ = useRoutines(uid);
  const routines = routinesQ.data ?? [];
  const { hm: nowHM, weekday, today } = useTashkentClock();
  const logsQ = useDayLogsQuery(uid, today);
  const doneIds = useMemo(
    () => new Set((logsQ.data || []).filter((l: any) => l.completed).map((l: any) => l.habit_id as string)),
    [logsQ.data],
  );
  const plan = useMemo(
    () => buildDayPlan({ routines, habits: userHabits, doneHabitIds: doneIds, nowHM, weekday }),
    [routines, userHabits, doneIds, nowHM, weekday],
  );

  const [modal, setModal] = useState<{ open: boolean; routine: Routine | null }>({ open: false, routine: null });
  const [busyTpl, setBusyTpl] = useState<string | null>(null);
  const [early, setEarly] = useRoutineEarlyReminder();

  const setRoutines = (fn: (old: Routine[]) => Routine[]) => qc.setQueryData<Routine[]>(key, (old = []) => fn(old));
  const fail = (e: any) => toast.error(e?.message || t("routine_err_unknown"));

  // ─── Amallar ──────────────────────────────────────────────────────────
  function toggleHabit(habit: Habit, done: boolean) {
    haptics.impactMedium();
    markHabitOnDate(uid, habit, today, done ? "none" : "done", doneValue(habit));
    if (!done) haptics.notificationSuccess();
  }

  async function toggleFreeItem(routineId: string, item: RoutineItem) {
    haptics.impactMedium();
    const next = !item.is_completed_today;
    setRoutines((old) => old.map((r) => (r.id !== routineId ? r : {
      ...r, items: (r.items || []).map((it) => (it.id === item.id ? { ...it, is_completed_today: next } : it)),
    })));
    try {
      await setRoutineItemDone(item.id, next);
      if (next) haptics.notificationSuccess();
    } catch (e) {
      fail(e);
      qc.invalidateQueries({ queryKey: key });
    }
  }

  async function handleSave(data: RoutineFormData, items: RoutineFormItem[]) {
    const editing = modal.routine;
    if (editing) {
      const updated = await updateRoutine(editing.id, data, items);
      setRoutines((old) => old.map((r) => (r.id === updated.id ? updated : r)));
      toast.success(t("rt_updated"));
    } else {
      const created = await createRoutine(uid, data, items);
      setRoutines((old) => [...old, created]);
      toast.success(t("rt_created"));
    }
  }

  async function setActive(r: Routine, active: boolean) {
    haptics.impactLight();
    setRoutines((old) => old.map((x) => (x.id === r.id ? { ...x, is_active: active } : x)));
    try {
      await updateRoutine(r.id, { is_active: active });
    } catch (e) {
      fail(e);
      qc.invalidateQueries({ queryKey: key });
    }
  }

  function handleDelete(r: Routine) {
    haptics.impactHeavy();
    const index = routines.findIndex((x) => x.id === r.id);
    setRoutines((old) => old.filter((x) => x.id !== r.id));
    let undone = false;
    const timer = window.setTimeout(async () => {
      if (undone) return;
      try {
        await deleteRoutine(r.id);
      } catch (e) {
        fail(e);
        qc.invalidateQueries({ queryKey: key });
      }
    }, 5000);
    toast(t("rt_deleted"), {
      duration: 5000,
      icon: <Trash2 className="w-[18px] h-[18px]" />,
      action: {
        label: t("rt_undo"),
        onClick: () => {
          undone = true;
          window.clearTimeout(timer);
          setRoutines((old) => {
            if (old.some((x) => x.id === r.id)) return old;
            const next = [...old];
            next.splice(Math.max(0, index), 0, r);
            return next;
          });
        },
      },
    });
  }

  async function addTemplate(tp: (typeof TEMPLATES)[number]) {
    if (busyTpl) return;
    haptics.impactMedium();
    setBusyTpl(tp.id);
    try {
      // Shu vaqtga to'g'ri keladigan odatlaringiz ham avtomatik qo'shiladi
      const linked = habitsInWindow(userHabits, tp.start, tp.end);
      const items: RoutineFormItem[] = [
        ...linked.map((h) => ({ title: h.name, habit_id: h.id, order_index: 0 })),
        ...tp.items.map((k) => ({ title: t(k), habit_id: null, order_index: 0 })),
      ].map((it, i) => ({ ...it, order_index: i }));
      const created = await createRoutine(uid, { title: t(tp.title), time_start: tp.start, time_end: tp.end, icon_name: tp.icon, days_of_week: [...tp.days] }, items);
      setRoutines((old) => [...old, created]);
      toast.success(t("rt_tpl_created").replace("{title}", t(tp.title)));
    } catch (e) {
      fail(e);
    } finally {
      setBusyTpl(null);
    }
  }

  const tplAdded = (title: TKey) => routines.some((r) => r.title.trim().toLowerCase() === t(title).toLowerCase());
  const openNew = () => { haptics.impactLight(); setModal({ open: true, routine: null }); };

  // ─── Ko'rinish ────────────────────────────────────────────────────────
  const loading = routinesQ.isLoading && !routinesQ.data;
  const isEmpty = !loading && !routinesQ.isError && routines.length === 0;
  const anchor = tashkentTodayAnchor();
  const units = plan.entries.reduce((a, e) => a + (e.kind === "block" ? Math.max(1, e.total) : 1), 0);
  const unitsDone = plan.entries.reduce((a, e) => a + (e.kind === "block" ? (e.total ? e.done : e.status === "done" ? 1 : 0) : e.done ? 1 : 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-white">{t("rt_title")}</h2>
          <p className="text-xs text-slate-400 leading-snug">{t("rt_sub")}</p>
        </div>
        {!isEmpty && (
          <button
            type="button"
            onClick={openNew}
            className="shrink-0 min-h-10 flex items-center gap-1.5 py-2.5 px-3.5 rounded-2xl bg-emerald-500 text-slate-950 text-xs font-bold active:scale-95 transition-transform"
          >
            <Plus size={15} strokeWidth={2.6} /> {t("rt_add_block")}
          </button>
        )}
      </div>

      {routinesQ.isError && (
        <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-4 space-y-3">
          <p className="flex items-start gap-2 text-sm text-amber-200">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            <span>
              <span className="font-bold block">{t("rt_load_error")}</span>
              <span className="text-xs text-amber-200/80">{(routinesQ.error as Error)?.message}</span>
            </span>
          </p>
          <button
            type="button"
            onClick={() => routinesQ.refetch()}
            className="min-h-10 flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.06] text-xs font-semibold text-slate-200"
          >
            <RefreshCw size={13} className={routinesQ.isFetching ? "animate-spin" : ""} /> {t("rt_retry")}
          </button>
        </div>
      )}

      {loading && (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 text-emerald-500 animate-spin" />
        </div>
      )}

      {/* Bugun */}
      {!loading && plan.entries.length > 0 && (
        <section className="card-surface p-4">
          <div className="flex items-end justify-between mb-4">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-400">{t("rt_today")}</p>
              <p className="text-sm font-bold text-white">
                {DAYS_FULL[lang][anchor.getDay()]}, {anchor.getDate()} {MONTHS_SHORT[lang][anchor.getMonth()]}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-lg font-bold text-white leading-none">
                {unitsDone}<span className="text-slate-500">/{units}</span>
              </p>
              <p className="text-[10px] text-slate-500 mt-1">{t("rt_done_label")}</p>
            </div>
          </div>

          <ol>
            {plan.entries.map((e, i) => (
              <li key={e.key}>
                {!plan.current && i === plan.nowIndex && <NowLine time={nowHM} label={t("rt_now_badge")} />}
                <TimelineRow
                  entry={e}
                  last={i === plan.entries.length - 1 && (!!plan.current || plan.nowIndex !== plan.entries.length)}
                  onToggleHabit={toggleHabit}
                  onToggleFree={toggleFreeItem}
                  t={t}
                />
              </li>
            ))}
            {!plan.current && plan.nowIndex === plan.entries.length && <NowLine time={nowHM} label={t("rt_now_badge")} />}
          </ol>
        </section>
      )}

      {!loading && !routinesQ.isError && routines.length > 0 && plan.entries.length === 0 && (
        <p className="rounded-2xl border border-dashed border-slate-700/80 p-4 text-center text-xs text-slate-400">{t("rt_day_free")}</p>
      )}

      {/* Bo'sh holat */}
      {isEmpty && (
        <section className="rounded-3xl border border-emerald-500/20 bg-gradient-to-b from-emerald-500/[0.07] to-transparent p-5 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
            <CalendarClock size={22} />
          </div>
          <h3 className="mt-3 text-base font-bold text-white">{t("rt_empty_title")}</h3>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed max-w-xs mx-auto">{t("rt_empty_sub")}</p>
          <button
            type="button"
            onClick={openNew}
            className="mt-4 inline-flex items-center gap-1.5 py-2.5 px-4 rounded-2xl bg-emerald-500 text-slate-950 text-xs font-bold active:scale-95 transition-transform"
          >
            <Plus size={15} strokeWidth={2.6} /> {t("rt_create_own")}
          </button>
        </section>
      )}

      {/* Bloklarim */}
      {routines.length > 0 && (
        <section className="space-y-2">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">{t("rt_blocks")}</p>
          <AnimatePresence initial={false}>
            {routines.map((r) => (
              <motion.div
                key={r.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0, marginTop: 0 }}
              >
                <BlockRow
                  routine={r}
                  daysLabel={daysLabel(r.days_of_week, lang, t)}
                  onEdit={() => { haptics.impactLight(); setModal({ open: true, routine: r }); }}
                  onDelete={() => handleDelete(r)}
                  onActive={(v) => setActive(r, v)}
                  t={t}
                />
              </motion.div>
            ))}
          </AnimatePresence>

          <label className="card-surface flex items-center gap-3 px-3.5 py-3 cursor-pointer">
            <Bell size={16} className="text-slate-400 shrink-0" />
            <span className="flex-1 min-w-0">
              <span className="block text-xs font-semibold text-slate-200">{t("rt_remind_early")}</span>
              <span className="block text-[10.5px] text-slate-500">{t("rt_remind_early_sub")}</span>
            </span>
            <Switch checked={early} onChange={setEarly} label={t("rt_remind_early")} />
          </label>
        </section>
      )}

      {/* Tayyor andozalar */}
      {!loading && !routinesQ.isError && TEMPLATES.some((tp) => !tplAdded(tp.title)) && (
        <section className="space-y-2">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">{t("rt_templates")}</p>
          <div className="grid grid-cols-3 gap-2">
            {TEMPLATES.map((tp) => {
              const added = tplAdded(tp.title);
              return (
                <button
                  key={tp.id}
                  type="button"
                  disabled={added || !!busyTpl}
                  onClick={() => addTemplate(tp)}
                  className={`rounded-2xl border p-3 text-left transition-all active:scale-[0.97] ${
                    added ? "bg-slate-900/30 border-slate-800/60 opacity-60" : "bg-slate-900/60 border-slate-800 hover:border-emerald-500/40"
                  }`}
                >
                  <span className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                    {busyTpl === tp.id ? <Loader2 size={15} className="animate-spin" /> : added ? <Check size={15} /> : <tp.Icon size={15} />}
                  </span>
                  <span className="mt-2 block text-[11px] font-bold text-white leading-tight">{t(tp.title)}</span>
                  <span className="block font-mono text-[10px] text-slate-500 mt-0.5">{tp.start}–{tp.end}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <RoutineModal
        isOpen={modal.open}
        onClose={() => setModal((m) => ({ ...m, open: false }))}
        onSave={handleSave}
        initialRoutine={modal.routine}
        userHabits={userHabits}
      />
    </div>
  );
}

type T = (k: TKey) => string;

function daysLabel(days: number[], lang: keyof typeof DAYS_SHORT, t: T): string {
  const p = dayPresetOf(days);
  if (p === "every") return t("rt_days_every");
  if (p === "weekdays") return t("rt_days_weekdays");
  if (p === "weekend") return t("rt_days_weekend");
  return [...days].sort().map((d) => DAYS_SHORT[lang][d % 7]).join(", ");
}

function NowLine({ time, label }: { time: string; label: string }) {
  return (
    <div className="flex items-center gap-2 py-1.5">
      <span className="w-11 text-right font-mono text-[10px] font-bold text-emerald-400">{time}</span>
      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgb(var(--brand-light-rgb)/0.8)] shrink-0" />
      <span className="flex-1 h-px bg-gradient-to-r from-emerald-400/70 to-transparent" />
      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">{label}</span>
    </div>
  );
}

const DOT: Record<PlanStatus, string> = {
  done: "bg-emerald-500 border-emerald-500",
  now: "bg-slate-950 border-emerald-400 ring-4 ring-emerald-400/15",
  upcoming: "bg-slate-950 border-slate-600",
  past: "bg-slate-800 border-slate-700",
};

function TimelineRow({ entry, last, onToggleHabit, onToggleFree, t }: {
  entry: PlanEntry;
  last: boolean;
  onToggleHabit: (h: Habit, done: boolean) => void;
  onToggleFree: (routineId: string, item: RoutineItem) => void;
  t: T;
}) {
  const dim = entry.status === "past";
  return (
    <div className="grid grid-cols-[44px_16px_minmax(0,1fr)] gap-x-2">
      <span className={`pt-3 text-right font-mono text-[11px] font-semibold ${entry.status === "now" ? "text-emerald-300" : dim ? "text-slate-600" : "text-slate-400"}`}>
        {entry.start}
      </span>
      <span className="relative flex justify-center">
        <span className={`relative z-10 mt-3.5 w-3 h-3 rounded-full border-2 flex items-center justify-center ${DOT[entry.status]}`}>
          {entry.status === "done" && <Check size={8} strokeWidth={4} className="text-slate-950" />}
        </span>
        {!last && <span className="absolute top-5 bottom-0 w-px bg-slate-800" />}
      </span>
      <div className="pb-2.5 min-w-0">
        {entry.kind === "block" ? (
          <BlockEntry entry={entry} onToggleHabit={onToggleHabit} onToggleFree={onToggleFree} t={t} />
        ) : (
          <button
            type="button"
            onClick={() => onToggleHabit(entry.habit, entry.done)}
            className={`w-full flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left active:scale-[0.99] transition-all ${
              entry.status === "now" ? "bg-emerald-500/[0.07] border-emerald-500/30" : "bg-white/[0.025] border-white/[0.06]"
            } ${dim ? "opacity-60" : ""}`}
          >
            <HabitIcon emoji={entry.habit.emoji} name={entry.habit.name} size={15} noWrapper />
            <span className="flex-1 min-w-0">
              <span className={`block text-xs font-semibold truncate ${entry.done ? "text-slate-400 line-through" : "text-slate-100"}`}>{entry.habit.name}</span>
              {entry.end && <span className="block font-mono text-[10px] text-slate-500">{entry.start}–{entry.end}</span>}
            </span>
            <CheckCircle done={entry.done} />
          </button>
        )}
      </div>
    </div>
  );
}

function BlockEntry({ entry, onToggleHabit, onToggleFree, t }: {
  entry: PlanBlock;
  onToggleHabit: (h: Habit, done: boolean) => void;
  onToggleFree: (routineId: string, item: RoutineItem) => void;
  t: T;
}) {
  const [open, setOpen] = useState(entry.status === "now");
  const Icon = routineIcon(entry.routine.icon_name);
  const now = entry.status === "now";
  const pct = entry.total ? Math.round((entry.done / entry.total) * 100) : 0;
  return (
    <div className={`rounded-2xl border transition-colors ${now ? "bg-emerald-500/[0.07] border-emerald-500/35" : "bg-white/[0.025] border-white/[0.06]"} ${entry.status === "past" ? "opacity-70" : ""}`}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left">
        <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${now ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-800/80 text-slate-300"}`}>
          <Icon size={16} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-1.5">
            <span className="text-[13px] font-bold text-white truncate">{entry.routine.title}</span>
            {now && <span className="shrink-0 px-1.5 py-px rounded-md bg-emerald-500 text-[9px] font-black uppercase text-slate-950">{t("rt_now_badge")}</span>}
          </span>
          <span className="block font-mono text-[10px] text-slate-500">{entry.start}–{entry.end}</span>
        </span>
        {entry.total > 0 && (
          <span className={`font-mono text-[11px] font-bold ${entry.done === entry.total ? "text-emerald-400" : "text-slate-400"}`}>
            {entry.done}/{entry.total}
          </span>
        )}
        {entry.total > 0 && <ChevronDown size={15} className={`text-slate-500 transition-transform ${open ? "rotate-180" : ""}`} />}
      </button>
      {now && entry.total > 0 && (
        <div className="mx-3 -mt-1 mb-2 h-1 rounded-full bg-slate-800 overflow-hidden">
          <motion.div className="h-full bg-emerald-400 rounded-full" initial={false} animate={{ width: `${pct}%` }} />
        </div>
      )}
      <AnimatePresence initial={false}>
        {open && entry.total > 0 && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden px-2 pb-2 space-y-1"
          >
            {entry.items.map(({ item, habit, done }) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => (habit ? onToggleHabit(habit, done) : onToggleFree(entry.routine.id, item))}
                  className="w-full flex items-center gap-2.5 rounded-xl px-2 py-2 text-left hover:bg-white/[0.03] active:scale-[0.99] transition-all"
                >
                  <CheckCircle done={done} small />
                  <span className={`flex-1 min-w-0 text-xs font-medium truncate ${done ? "text-slate-500 line-through" : "text-slate-200"}`}>
                    {habit?.name ?? item.title}
                  </span>
                  {habit && <HabitIcon emoji={habit.emoji} name={habit.name} size={13} noWrapper />}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

function CheckCircle({ done, small }: { done: boolean; small?: boolean }) {
  const size = small ? "w-[18px] h-[18px]" : "w-6 h-6";
  return (
    <span className={`${size} shrink-0 rounded-full border-2 flex items-center justify-center transition-colors ${done ? "bg-emerald-500 border-emerald-500" : "border-slate-600"}`}>
      {done && <Check size={small ? 11 : 14} strokeWidth={3.5} className="text-slate-950" />}
    </span>
  );
}

function BlockRow({ routine, daysLabel, onEdit, onDelete, onActive, t }: {
  routine: Routine;
  daysLabel: string;
  onEdit: () => void;
  onDelete: () => void;
  onActive: (v: boolean) => void;
  t: T;
}) {
  const Icon = routineIcon(routine.icon_name);
  const n = (routine.items || []).length;
  return (
    <div className={`card-surface flex items-center gap-3 px-3 py-2.5 ${routine.is_active ? "" : "opacity-60"}`}>
      <button type="button" onClick={onEdit} className="flex items-center gap-3 flex-1 min-w-0 text-left">
        <span className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
          <Icon size={17} />
        </span>
        <span className="min-w-0">
          <span className="block text-[13px] font-bold text-white truncate">{routine.title}</span>
          <span className="block font-mono text-[10.5px] text-slate-400">{hm(routine.time_start)}–{hm(routine.time_end)}</span>
          <span className="block text-[10.5px] text-slate-500 truncate">
            {daysLabel}
            {n > 0 && <> · {t("rt_items_count").replace("{n}", String(n))}</>}
            {!routine.is_active && <> · {t("rt_paused")}</>}
          </span>
        </span>
      </button>
      <Switch checked={routine.is_active} onChange={onActive} label={t("rt_active_label")} />
      <button type="button" onClick={onDelete} aria-label={t("delete")} className="w-10 h-10 -mr-1.5 shrink-0 flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400">
        <Trash2 size={15} />
      </button>
    </div>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => { e.preventDefault(); onChange(!checked); }}
      className="h-10 w-11 shrink-0 flex items-center justify-center"
    >
      <span className={`relative w-9 h-5 rounded-full transition-colors ${checked ? "bg-emerald-500" : "bg-slate-700"}`}>
        <motion.span
          className="absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow"
          animate={{ x: checked ? 16 : 0 }}
          transition={{ type: "spring", stiffness: 500, damping: 30 }}
        />
      </span>
    </button>
  );
}
