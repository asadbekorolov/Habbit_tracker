// Kun tartibi bloki: yaratish va tahrirlash.
// Nom yozilganda vaqt va ikonka o'zi taklif qilinadi (qo'lda o'zgartirilguncha).
// Ichiga mavjud odatlarni bir bosishda qo'shish yoki erkin vazifa yozish mumkin.
import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Plus, Loader2, Clock, ChevronUp, ChevronDown, WandSparkles, AlertTriangle, Check } from "lucide-react";
import { useLang } from "../store/LangContext";
import { useScrollLock } from "../hooks/useScrollLock";
import { CustomTimePickerModal } from "./CustomTimePickerModal";
import { HabitIcon } from "./HabitIcon";
import { DAYS_SHORT } from "../utils/i18n";
import { formatHoursMinutes } from "../utils/autoMetrics";
import { DAY_PRESETS, dayPresetOf, durationMinutes, habitsInWindow, hm, suggestBlock, type DayPreset } from "../utils/dayPlan";
import { ROUTINE_ICON_CHOICES, routineIcon } from "../features/routines/routineIcons";
import type { Habit, Routine } from "../services/supabase";

export interface RoutineFormData {
  title: string;
  time_start: string;
  time_end: string;
  icon_name: string;
  days_of_week: number[];
  is_active: boolean;
}

export interface RoutineFormItem {
  id?: string;
  title: string;
  habit_id?: string | null;
  order_index: number;
}

interface RoutineModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Xato bo'lsa — tashlaydi (oyna ochiq qoladi va sababni ko'rsatadi) */
  onSave: (data: RoutineFormData, items: RoutineFormItem[]) => Promise<void>;
  initialRoutine?: Routine | null;
  userHabits: Habit[];
}

type Draft = { key: string; id?: string; title: string; habit_id: string | null };

let seq = 0;
const newKey = () => `d${++seq}`;
const WEEK = [1, 2, 3, 4, 5, 6, 7];

export function RoutineModal({ isOpen, onClose, onSave, initialRoutine, userHabits }: RoutineModalProps) {
  const { t, lang } = useLang();
  useScrollLock(isOpen);

  const [title, setTitle] = useState("");
  const [start, setStart] = useState("06:30");
  const [end, setEnd] = useState("08:00");
  const [icon, setIcon] = useState("Sunrise");
  const [days, setDays] = useState<number[]>(DAY_PRESETS.every);
  const [isActive, setIsActive] = useState(true);
  const [items, setItems] = useState<Draft[]>([]);
  const [task, setTask] = useState("");
  // Foydalanuvchi qo'lda o'zgartirmaguncha nomga qarab taklif qilamiz
  const [autoFill, setAutoFill] = useState(true);
  const [suggested, setSuggested] = useState(false);
  const [picker, setPicker] = useState<"start" | "end" | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const r = initialRoutine;
    setTitle(r?.title ?? "");
    setStart(hm(r?.time_start) || "06:30");
    setEnd(hm(r?.time_end) || "08:00");
    setIcon(r?.icon_name || "Sunrise");
    setDays(r?.days_of_week?.length ? [...r.days_of_week].sort() : DAY_PRESETS.every);
    setIsActive(r?.is_active ?? true);
    setItems((r?.items || []).map((it) => ({ key: newKey(), id: it.id, title: it.title, habit_id: it.habit_id ?? null })));
    setTask("");
    setAutoFill(!r);
    setSuggested(false);
    setError("");
    setSaving(false);
  }, [isOpen, initialRoutine]);

  const habitById = useMemo(() => new Map(userHabits.map((h) => [h.id, h])), [userHabits]);
  const usedHabits = new Set(items.map((i) => i.habit_id).filter(Boolean) as string[]);
  const fitting = useMemo(() => new Set(habitsInWindow(userHabits, start, end).map((h) => h.id)), [userHabits, start, end]);
  const habitChoices = userHabits
    .filter((h) => !usedHabits.has(h.id))
    .sort((a, b) => Number(fitting.has(b.id)) - Number(fitting.has(a.id)));

  function onTitle(v: string) {
    setTitle(v);
    setError("");
    if (!autoFill) return;
    const s = suggestBlock(v);
    setSuggested(!!s);
    if (s) {
      setStart(s.start);
      setEnd(s.end);
      setIcon(s.icon);
      setDays(s.days);
    }
  }

  const touch = () => { setAutoFill(false); setSuggested(false); };
  const preset = dayPresetOf(days);

  function toggleDay(d: number) {
    touch();
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));
  }

  function addTask() {
    const v = task.trim();
    if (!v) return;
    setItems((prev) => [...prev, { key: newKey(), title: v, habit_id: null }]);
    setTask("");
  }

  function addHabit(h: Habit) {
    setItems((prev) => [...prev, { key: newKey(), title: h.name, habit_id: h.id }]);
  }

  function move(index: number, dir: -1 | 1) {
    setItems((prev) => {
      const next = [...prev];
      const j = index + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });
  }

  async function save() {
    if (!title.trim()) { setError(t("rt_err_title")); return; }
    if (days.length === 0) { setError(t("rt_err_days")); return; }
    // Yozib qo'yilgan, lekin "+" bosilmagan vazifa ham qo'shiladi
    const pending = task.trim();
    const all = pending ? [...items, { key: newKey(), title: pending, habit_id: null }] : items;
    setSaving(true);
    setError("");
    try {
      await onSave(
        { title: title.trim(), time_start: start, time_end: end, icon_name: icon, days_of_week: days, is_active: isActive },
        all.map((it, i) => ({ id: it.id, title: it.title, habit_id: it.habit_id, order_index: i })),
      );
      onClose();
    } catch (e: any) {
      setError(e?.message || t("routine_err_unknown"));
    } finally {
      setSaving(false);
    }
  }

  const duration = durationMinutes(start, end);
  const Icon = routineIcon(icon);

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md overscroll-contain touch-none"
            onClick={() => !saving && onClose()}
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 26, stiffness: 220 }}
              className="w-full sm:max-w-md max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-slate-900 border border-slate-800/90 text-white shadow-2xl"
              style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Sarlavha */}
              <div className="flex items-center justify-between px-5 pt-5 pb-3">
                <h3 className="text-base font-bold">{initialRoutine ? t("rt_edit_block") : t("rt_new_block")}</h3>
                <button type="button" onClick={onClose} data-modal-close-trigger aria-label={t("close")} className="p-2 rounded-full bg-white/[0.06]">
                  <X size={16} className="text-slate-400" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain touch-pan-y px-5 pb-4 space-y-5">
                {/* Nomi */}
                <div>
                  <Label>{t("rt_name")}</Label>
                  <div className="relative">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center pointer-events-none">
                      <Icon size={16} />
                    </span>
                    <input
                      value={title}
                      onChange={(e) => onTitle(e.target.value)}
                      placeholder={t("rt_name_ph")}
                      maxLength={60}
                      className="w-full pl-13 pr-4 py-3 rounded-2xl bg-white/5 border border-white/10 text-sm font-medium outline-none focus:border-emerald-500"
                      style={{ paddingLeft: 52 }}
                    />
                  </div>
                  {suggested && (
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] text-emerald-400">
                      <WandSparkles size={12} /> {t("rt_auto_time")}
                    </p>
                  )}
                </div>

                {/* Vaqti */}
                <div>
                  <Label>{t("rt_time")}</Label>
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                    <TimeButton label={t("rt_start")} value={start} onClick={() => setPicker("start")} />
                    <span className="text-[11px] font-mono text-slate-500 text-center px-1">{formatHoursMinutes(duration, lang)}</span>
                    <TimeButton label={t("rt_end")} value={end} onClick={() => setPicker("end")} />
                  </div>
                </div>

                {/* Kunlari */}
                <div>
                  <Label>{t("rt_days")}</Label>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-white/[0.04] border border-white/[0.06]">
                    {(["every", "weekdays", "weekend"] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => { touch(); setDays(DAY_PRESETS[p]); }}
                        className={`py-2 rounded-xl text-[11px] font-bold transition-colors ${
                          preset === p ? "bg-emerald-500/20 text-emerald-300" : "text-slate-400"
                        }`}
                      >
                        {t(PRESET_LABEL[p])}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 grid grid-cols-7 gap-1.5">
                    {WEEK.map((d) => {
                      const on = days.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleDay(d)}
                          aria-pressed={on}
                          className={`h-9 rounded-xl text-[11px] font-bold border transition-colors ${
                            on ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300" : "bg-white/[0.03] border-white/[0.06] text-slate-500"
                          }`}
                        >
                          {DAYS_SHORT[lang][d % 7]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Belgisi */}
                <div>
                  <Label>{t("rt_icon")}</Label>
                  <div className="grid grid-cols-7 gap-1.5">
                    {ROUTINE_ICON_CHOICES.map((key) => {
                      const I = routineIcon(key);
                      const on = icon === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-label={key}
                          aria-pressed={on}
                          onClick={() => { touch(); setIcon(key); }}
                          className={`h-10 rounded-xl flex items-center justify-center border transition-colors ${
                            on ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300" : "bg-white/[0.03] border-white/[0.06] text-slate-400"
                          }`}
                        >
                          <I size={17} />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ishlar */}
                <div>
                  <Label>{t("rt_items")}</Label>
                  {items.length > 0 && (
                    <ul className="space-y-1.5 mb-2">
                      {items.map((it, i) => {
                        const habit = it.habit_id ? habitById.get(it.habit_id) : null;
                        return (
                          <li key={it.key} className="flex items-center gap-2 rounded-xl bg-white/[0.04] border border-white/[0.06] pl-2.5 pr-1 py-1.5">
                            {habit ? (
                              <HabitIcon emoji={habit.emoji} name={habit.name} size={14} noWrapper />
                            ) : (
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-500 mx-1" />
                            )}
                            <span className="flex-1 min-w-0 text-xs font-medium text-slate-200 truncate">{habit?.name ?? it.title}</span>
                            <button type="button" aria-label="up" disabled={i === 0} onClick={() => move(i, -1)} className="p-1 text-slate-500 disabled:opacity-30">
                              <ChevronUp size={14} />
                            </button>
                            <button type="button" aria-label="down" disabled={i === items.length - 1} onClick={() => move(i, 1)} className="p-1 text-slate-500 disabled:opacity-30">
                              <ChevronDown size={14} />
                            </button>
                            <button type="button" aria-label={t("delete")} onClick={() => setItems((p) => p.filter((x) => x.key !== it.key))} className="p-1 text-slate-500">
                              <X size={14} />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <div className="flex gap-2">
                    <input
                      value={task}
                      onChange={(e) => setTask(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTask(); } }}
                      placeholder={t("rt_task_ph")}
                      maxLength={80}
                      className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={addTask}
                      disabled={!task.trim()}
                      aria-label={t("rt_add_task")}
                      className="w-10 shrink-0 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 flex items-center justify-center disabled:opacity-40"
                    >
                      <Plus size={16} />
                    </button>
                  </div>

                  {habitChoices.length > 0 && (
                    <div className="mt-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">{t("rt_from_habits")}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {habitChoices.map((h) => (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => addHabit(h)}
                            className={`flex items-center gap-1.5 pl-2 pr-2.5 py-1.5 rounded-full border text-[11px] font-semibold active:scale-95 transition-transform ${
                              fitting.has(h.id) ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200" : "bg-white/[0.04] border-white/[0.08] text-slate-300"
                            }`}
                          >
                            <Plus size={11} className="shrink-0" />
                            <span className="max-w-[140px] truncate">{h.name}</span>
                            {fitting.has(h.id) && h.scheduled_start && (
                              <span className="font-mono text-[10px] text-emerald-400/80">{hm(h.scheduled_start)}</span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Saqlash */}
              <div className="px-5 pt-3 pb-5 border-t border-white/[0.06] space-y-2">
                {error && (
                  <p className="flex items-start gap-1.5 text-xs text-rose-300">
                    <AlertTriangle size={13} className="shrink-0 mt-px" /> {error}
                  </p>
                )}
                <button
                  type="button"
                  onClick={save}
                  disabled={saving}
                  className="w-full py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-70"
                >
                  {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                  {t("rt_save")}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <CustomTimePickerModal
        isOpen={picker !== null}
        onClose={() => setPicker(null)}
        title={picker === "start" ? t("rt_start") : t("rt_end")}
        initialTime={picker === "start" ? start : end}
        onConfirm={(v) => {
          touch();
          if (picker === "start") {
            // Davomiylik saqlanadi: boshlanish surilsa, tugash ham suriladi
            const d = durationMinutes(start, end);
            setStart(v);
            const total = (Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5)) + d) % (24 * 60);
            setEnd(`${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`);
          } else if (picker === "end") {
            setEnd(v);
          }
          setPicker(null);
        }}
      />
    </>
  );
}

const PRESET_LABEL: Record<Exclude<DayPreset, "custom">, "rt_days_every" | "rt_days_weekdays" | "rt_days_weekend"> = {
  every: "rt_days_every",
  weekdays: "rt_days_weekdays",
  weekend: "rt_days_weekend",
};

function Label({ children }: { children: React.ReactNode }) {
  return <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500 mb-2">{children}</p>;
}

function TimeButton({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-2xl bg-white/5 border border-white/10 px-3 py-2.5 text-left active:scale-[0.98] transition-transform"
    >
      <span className="flex items-center gap-1 text-[10px] font-semibold text-slate-500">
        <Clock size={11} /> {label}
      </span>
      <span className="block font-mono text-lg font-bold text-white">{value}</span>
    </button>
  );
}
