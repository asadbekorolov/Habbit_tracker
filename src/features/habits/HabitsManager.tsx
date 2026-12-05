import { useState, useEffect, useMemo } from "react";
import { PageHeader } from "../../components/PageHeader";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Plus, Trash2, Loader2, CheckCircle2, XCircle, Pencil, Check, X,
  GripVertical, ArrowUpDown, Sparkles, ChevronUp, ChevronDown, TrendingUp, Activity,
  ShieldAlert, Trees, Clock, Shield, ClipboardList, CheckSquare, CalendarCheck,
  Footprints, Dumbbell, Utensils, Droplets, Moon, Target, BookOpen, PenTool, Music, Smartphone, Zap, Sun, Timer, Sunrise, Heart, ArrowRight, Flame, Trophy,
  AlertTriangle
} from "lucide-react";
import { RoutinesManager } from "./RoutinesManager";
import { useNavigate, useSearchParams } from "react-router-dom";
import { addHabit, deleteHabit, restoreHabit, updateHabit } from "../../services/db";
import { supabase } from "../../services/supabase";
import { tashkentTodayAnchor, toDateStr } from "../../utils/date";
import { sortByOrder, setHabitOrder } from "../../utils/habitOrder";
import type { Habit, Profile } from "../../services/supabase";
import { useLang } from "../../store/LangContext";
import { useHabitsQuery, habitCache } from "../../hooks/queries";
import { useAddHabit } from "../../hooks/useAddHabit";
import { useQueryClient } from "@tanstack/react-query";
import { trackEvent } from "../../utils/analytics";
import { HabitIcon, cleanHabitName } from "../../components/HabitIcon";
import { getHabitCategory, getCategoryTheme } from "../../utils/categoryTheme";
import { notificationService } from "../../services/notificationService";
import { Bell, BellOff } from "lucide-react";
import { AddHabitModal } from "../../components/AddHabitModal";
import { useHabitMutations, getHabitReminder } from "../../hooks/useHabitMutations";
import { HabitDetailModal } from "./HabitDetailModal";
import { useProfile } from "../../store/UserContext";
import { ShareHabitsModal } from "./ShareHabitsModal";
import { EnterPackCodeModal } from "./EnterPackCodeModal";
import { ImportHabitPackModal } from "./ImportHabitPackModal";
import { Share2, KeyRound } from "lucide-react";
import { unitLabel } from "../../utils/habitUnit";

interface HabitsManagerProps {
}

type Tpl = { emoji: string; name: string; metric: "check" | "count" | "time"; target: number; unit: string };

type PackHabit = Tpl & { type: "positive" | "negative" };
const GOAL_PACKS: { id: string; emoji: string; labelKey: string; descKey: string; color: string; habits: PackHabit[] }[] = [
  {
    id: "soghlom", emoji: "Activity", labelKey: "goal_healthy_life", descKey: "goal_healthy_life_desc", color: "#4ADE80",
    habits: [
      { emoji: "Footprints", name: "Yugurish",       metric: "check", target: 1,  unit: "",       type: "positive" },
      { emoji: "Droplets", name: "Suv ichish",      metric: "count", target: 8,  unit: "stakan", type: "positive" },
      { emoji: "Dumbbell", name: "Sport qilish",  metric: "time",  target: 30, unit: "",       type: "positive" },
      { emoji: "Sparkles", name: "Meditatsiya",     metric: "time",  target: 10, unit: "",       type: "positive" },
      { emoji: "Sunrise", name: "Erta turish",     metric: "check", target: 1,  unit: "",       type: "positive" },
      { emoji: "Moon", name: "Erta yotish",     metric: "check", target: 1,  unit: "",       type: "positive" },
    ],
  },
  {
    id: "samarali", emoji: "TrendingUp", labelKey: "goal_productivity", descKey: "goal_productivity_desc", color: "#60A5FA",
    habits: [
      { emoji: "BookOpen", name: "Kitob o'qish",    metric: "count", target: 20, unit: "bet",    type: "positive" },
      { emoji: "Code2", name: "Dasturlash amaliyoti", metric: "time",  target: 30, unit: "",       type: "positive" },
      { emoji: "Target", name: "Ingliz tili",      metric: "time",  target: 20, unit: "",       type: "positive" },
      { emoji: "PenTool", name: "Kundalik yozish", metric: "check", target: 1,  unit: "",       type: "positive" },
      { emoji: "Brain", name: "Podcast tinglash", metric: "time",  target: 20, unit: "",       type: "positive" },
    ],
  },
  {
    id: "stress", emoji: "Sparkles", labelKey: "goal_stress", descKey: "goal_stress_desc", color: "#A78BFA",
    habits: [
      { emoji: "Sparkles", name: "Meditatsiya",     metric: "time",  target: 15, unit: "",       type: "positive" },
      { emoji: "Footprints", name: "Piyoda yurish",   metric: "time",  target: 20, unit: "",       type: "positive" },
      { emoji: "Trees", name: "Tabiatda dam",     metric: "time",  target: 15, unit: "",       type: "positive" },
      { emoji: "Music", name: "Musiqa mashq",     metric: "time",  target: 20, unit: "",       type: "positive" },
      { emoji: "Smartphone", name: "Ijtimoiy tarmoqlar", metric: "time",  target: 30, unit: "",       type: "negative" },
    ],
  },
  {
    id: "detoks", emoji: "ShieldAlert", labelKey: "goal_detox", descKey: "goal_detox_desc", color: "#F87171",
    habits: [
      { emoji: "Smartphone", name: "Ijtimoiy tarmoqlar", metric: "time",  target: 30, unit: "",       type: "negative" },
      { emoji: "Gamepad2", name: "Ortiqcha o'yin",   metric: "time",  target: 60, unit: "",       type: "negative" },
      { emoji: "Coins", name: "Keraksiz xarid",   metric: "check", target: 1,  unit: "",       type: "negative" },
      { emoji: "Moon", name: "Erta yotish",      metric: "check", target: 1,  unit: "",       type: "positive" },
    ],
  },
];


export function HabitsManager({}: HabitsManagerProps) {
  const profile = useProfile();
  const { t } = useLang();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: habitsData, isLoading: queryLoading } = useHabitsQuery(profile.id);
  const addHabitMutation = useAddHabit();
  const habitMutations = useHabitMutations(profile.id);

  // /habits?section=routines — "Kun tartibi tuzish" havolalari to'g'ridan-to'g'ri shu bo'limni ochadi
  const [searchParams] = useSearchParams();
  const sectionParam = searchParams.get('section');
  const [activeTab, setActiveTab] = useState<'habits' | 'routines'>(sectionParam === 'routines' ? 'routines' : 'habits');
  useEffect(() => {
    if (sectionParam === 'routines') setActiveTab('routines');
  }, [sectionParam]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Individual Habit Analytics Modal State
  const [analyticsHabit, setAnalyticsHabit] = useState<Habit | null>(null);

  const [showGoalPack, setShowGoalPack] = useState(false);
  const [showShareHabits, setShowShareHabits] = useState(false);
  const [showPackCode, setShowPackCode] = useState(false);
  const [importPackCode, setImportPackCode] = useState<string | null>(null);
  const [selectedGoal, setSelectedGoal] = useState<string | null>(null);
  const [checkedPack, setCheckedPack] = useState<Set<number>>(new Set());
  const [bulkAdding, setBulkAdding] = useState(false);
  const [addError, setAddError] = useState("");

  // Drag state
  const [dragId, setDragId] = useState<string | null>(null);
  // Tartiblash rejimi: telefonda sudrab tashlash (HTML5 drag) ishlamaydi —
  // shuning uchun har qatorda yuqoriga/pastga tugmalari chiqadi.
  const [reorderMode, setReorderMode] = useState(false);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const card = {
    background: "rgba(22,27,34,0.95)",
    border: `1px solid rgba(255,255,255,0.08)`,
    borderRadius: 24,
    boxShadow: "0 4px 20px rgba(0,0,0,0.2)",
    padding: 24,
  };

  useEffect(() => {
    if (habitsData) {
      setHabits(sortByOrder(habitsData, profile.id));
      setLoading(false);
    } else if (queryLoading && habits.length === 0) {
      setLoading(true);
    }
  }, [habitsData, queryLoading, profile.id, habits.length]);

  useEffect(() => {
    if (loading) {
      const timer = setTimeout(() => setLoading(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [loading]);

  async function handleBulkAdd() {
    const goal = GOAL_PACKS.find((g) => g.id === selectedGoal);
    if (!goal) return;
    const toAdd = goal.habits.filter((_, i) => checkedPack.has(i));
    if (toAdd.length === 0) return;
    setBulkAdding(true);
    setAddError("");
    try {
      for (const h of toAdd) {
        const targetVal = h.metric === "check" ? 1 : h.target;
        const unitVal = h.metric === "time" ? "daqiqa" : h.metric === "count" ? h.unit : "";
        const habit = await addHabit(profile.id, h.name, h.emoji, h.type, targetVal, unitVal);
        // Yangi odat tartib oxiriga; ro'yxat keshdan (useHabitsQuery) yangilanadi.
        const order = (queryClient.getQueryData<Habit[]>(['habits', profile.id]) || habits).map((x) => x.id);
        setHabitOrder(profile.id, [...order.filter((id) => id !== habit.id), habit.id]);
        habitCache.added(queryClient, profile.id, habit);
      }
      setShowGoalPack(false);
      setSelectedGoal(null);
      setCheckedPack(new Set());
    } catch (e: any) {
      setAddError(e?.message || t('habits_add_error'));
    }
    finally { setBulkAdding(false); }
  }

  // O'chirish darhol (serverda yumshoq: is_active=false), lekin 5 soniya
  // "Qaytarish" mumkin — odat tarixi bilan birga tiklanadi. Eslatma faqat
  // qaytarilmasa bekor qilinadi.
  async function handleDelete(habitId: string) {
    const habit = habits.find((h) => h.id === habitId);
    if (!habit) return;
    const prevOrder = habits.map((h) => h.id);
    const next = habits.filter((h) => h.id !== habitId);
    setHabits(next);
    setHabitOrder(profile.id, next.map((h) => h.id));
    queryClient.setQueryData<Habit[]>(['habits', profile.id], (old) => old?.filter((h) => h.id !== habitId));
    try {
      await deleteHabit(habitId);
    } catch {
      setHabits(habits);
      setHabitOrder(profile.id, prevOrder);
      habitCache.added(queryClient, profile.id, habit);
      toast.error(t('habit_delete_error'));
      return;
    }
    habitCache.removed(queryClient, profile.id, habitId);
    let undone = false;
    const timer = window.setTimeout(() => {
      if (undone) return;
      notificationService.cancelHabitReminder(habitId).catch(() => {});
      try { localStorage.removeItem(`reminder_${habitId}`); } catch { /* yo'q */ }
    }, 5500);
    toast(t('habit_deleted').replace('{name}', habit.name), {
      duration: 5000,
      icon: <Trash2 className="w-[18px] h-[18px]" />,
      action: {
        label: t('rt_undo'),
        onClick: async () => {
          undone = true;
          window.clearTimeout(timer);
          try {
            await restoreHabit(habitId);
            setHabitOrder(profile.id, prevOrder);
            setHabits((old) => (old.some((h) => h.id === habitId) ? old : sortByOrder([...old, habit], profile.id)));
            habitCache.added(queryClient, profile.id, habit);
          } catch {
            toast.error(t('habit_restore_error'));
          }
        },
      },
    });
  }

  function startEditing(h: Habit) {
    setEditingId(h.id);
    setShowForm(true);
  }

  // Drag handlers
  function handleDragStart(habitId: string) { setDragId(habitId); }

  function handleDragOver(e: React.DragEvent, habitId: string) {
    e.preventDefault();
    if (habitId !== dragId) setDragOverId(habitId);
  }

  function handleDrop(e: React.DragEvent, targetId: string) {
    e.preventDefault();
    if (!dragId || dragId === targetId) { setDragId(null); setDragOverId(null); return; }
    const arr = [...habits];
    const fromIdx = arr.findIndex((h) => h.id === dragId);
    const toIdx   = arr.findIndex((h) => h.id === targetId);
    if (fromIdx !== -1 && toIdx !== -1) {
      const [moved] = arr.splice(fromIdx, 1);
      arr.splice(toIdx, 0, moved);
      setHabits(arr);
      habitCache.reordered(queryClient, profile.id, arr.map((h) => h.id));
    }
    setDragId(null); setDragOverId(null);
  }

  function handleDragEnd() { setDragId(null); setDragOverId(null); }

  function moveHabit(habitId: string, direction: -1 | 1) {
    const habit = habits.find((h) => h.id === habitId);
    if (!habit) return;
    const sameType = habits.filter((h) => h.type === habit.type);
    const idx = sameType.findIndex((h) => h.id === habitId);
    const swapIdx = idx + direction;
    if (swapIdx < 0 || swapIdx >= sameType.length) return;
    const swapHabit = sameType[swapIdx];
    const arr = [...habits];
    const i1 = arr.findIndex((h) => h.id === habit.id);
    const i2 = arr.findIndex((h) => h.id === swapHabit.id);
    [arr[i1], arr[i2]] = [arr[i2], arr[i1]];
    setHabits(arr);
    // Tartib boshqa sahifalarga ham (Kundalik, Asosiy) darhol yetib boradi.
    habitCache.reordered(queryClient, profile.id, arr.map((h) => h.id));
  }

  const positiveHabits = habits.filter((h) => h.type === "positive");
  const negativeHabits = habits.filter((h) => h.type === "negative");

  if (loading && habits.length === 0) {
    return (
      <div className="flex flex-col gap-5 max-w-2xl animate-pulse">
        <div className="h-12 bg-slate-800/40 rounded-2xl w-full" />
        <div className="h-44 bg-slate-800/40 rounded-3xl w-full" />
        <div className="h-44 bg-slate-800/40 rounded-3xl w-full" />
      </div>
    );
  }

  const dragProps = { onDragStart: handleDragStart, onDragOver: handleDragOver, onDrop: handleDrop, onDragEnd: handleDragEnd, dragId, dragOverId, onMove: moveHabit, reorder: reorderMode };
  const reorderToggle = (count: number) => count > 1 && (
    <button
      type="button"
      onClick={() => setReorderMode((v) => !v)}
      aria-pressed={reorderMode}
      className={`h-8 px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
        reorderMode ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30" : "bg-white/5 text-slate-400 border border-white/10"
      }`}
    >
      {reorderMode ? <Check size={13} /> : <ArrowUpDown size={13} />}
      {reorderMode ? t('habits_reorder_done') : t('habits_reorder')}
    </button>
  );

  return (
    <div className="flex flex-col gap-5 max-w-2xl">
      <PageHeader title={t('sec_habits')} subtitle={t('hm_page_sub')} />
      {/* Squircle Segmented Control Tab */}
      <div className="w-full p-1 bg-slate-900/80 border border-slate-800/80 rounded-2xl flex items-center gap-1 mb-1 shadow-inner">
        {/* Tab 1: Odatlar */}
        <button
          type="button"
          onClick={() => setActiveTab('habits')}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-medium transition-all duration-200 cursor-pointer ${
            activeTab === 'habits'
              ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-500/30 shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent'
          }`}
        >
          <CheckSquare className="w-4 h-4"/>
          <span>{t('nav_habits')}</span>
        </button>

        {/* Tab 2: Kun Tartibi */}
        <button
          type="button"
          onClick={() => setActiveTab('routines')}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-medium transition-all duration-200 cursor-pointer ${
            activeTab === 'routines'
              ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-500/30 shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent'
          }`}
        >
          <Clock className="w-4 h-4"/>
          <span>{t('routine_title')}</span>
        </button>
      </div>

      {activeTab === 'routines' ? (
        <RoutinesManager profile={profile} userHabits={habits} />
      ) : (
        <>
          {/* Amallar: 2x2 simmetrik panjara — har bir tugma matni to'liq sig'adi */}
          <div className="grid grid-cols-2 gap-2.5 mb-1">
            {/* Primary Habit Creation CTA */}
            <button
              type="button"
              onClick={() => { setEditingId(null); setShowForm(true); }}
              className="min-h-11 py-2 w-full min-w-0 rounded-2xl px-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold shadow-sm flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0 stroke-[2.5]" />
              <span className="text-center leading-tight">{t("plus_new_habit")}</span>
            </button>

            {/* Maqsad bo'yicha paket */}
            <button
              type="button"
              onClick={() => { setShowGoalPack(true); setSelectedGoal(null); setCheckedPack(new Set()); setAddError(""); }}
              className="min-h-11 py-2 w-full min-w-0 rounded-2xl px-2.5 bg-slate-900 border border-slate-800 text-slate-300 hover:text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-400" />
              <span className="text-center leading-tight">{t("habits_bundle")}</span>
            </button>

            {/* Odatlar to'plamini havola orqali ulashish (059) */}
            <button
              type="button"
              onClick={() => setShowShareHabits(true)}
              disabled={habits.length === 0}
              className="min-h-11 py-2 w-full min-w-0 rounded-2xl px-2.5 bg-slate-900 border border-slate-800 text-slate-300 hover:text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100"
            >
              <Share2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
              <span className="text-center leading-tight">{t("pack_share_btn")}</span>
            </button>

            {/* Do'st yuborgan to'plamni kod orqali olish (brauzerga o'tmasdan) */}
            <button
              type="button"
              onClick={() => setShowPackCode(true)}
              className="min-h-11 py-2 w-full min-w-0 rounded-2xl px-2.5 bg-slate-900 border border-slate-800 text-slate-300 hover:text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95"
            >
              <KeyRound className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
              <span className="text-center leading-tight">{t("pack_code_btn")}</span>
            </button>
          </div>

      {showShareHabits && (
        <ShareHabitsModal isOpen={showShareHabits} onClose={() => setShowShareHabits(false)} habits={habits} />
      )}
      {showPackCode && (
        <EnterPackCodeModal
          isOpen={showPackCode}
          onClose={() => setShowPackCode(false)}
          onFound={(code) => { setShowPackCode(false); setImportPackCode(code); }}
        />
      )}
      {importPackCode && (
        <ImportHabitPackModal code={importPackCode} onClose={() => setImportPackCode(null)} />
      )}

      <AddHabitModal
        isOpen={showForm}
        onClose={() => { setShowForm(false); setEditingId(null); }}
        onAdd={async (habitData) => {
          // Yaratish/tahrirlash/eslatma — yagona joyda (useHabitMutations), hafta kunlari bilan
          if (editingId) {
            const prev = habits.find((h) => h.id === editingId);
            const updated = await habitMutations.update(editingId, habitData, prev);
            setHabits((list) => list.map((h) => (h.id === editingId ? { ...h, ...updated } : h)));
          } else {
            await habitMutations.create(habitData);
          }
        }}
        initialData={editingId ? (() => {
          const h = habits.find((x) => x.id === editingId);
          return h ? { ...h, reminder: getHabitReminder(h.id) || undefined } : undefined;
        })() : undefined}
      />

      {/* Odat tafsilotlari (Bosh sahifa va Kundalik bilan bir xil oyna) */}
      {analyticsHabit && (
        <HabitDetailModal habit={analyticsHabit} userId={profile.id} onClose={() => setAnalyticsHabit(null)} />
      )}

      {/* Goal Pack Modal */}
      {showGoalPack && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          style={{ background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)" }}
          onClick={() => { setShowGoalPack(false); setSelectedGoal(null); }}>
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl overflow-hidden"
            style={{ background: "#161B22", maxHeight: "85vh", overflowY: "auto", paddingBottom: "env(safe-area-inset-bottom)" }}
            onClick={(e) => e.stopPropagation()}>
            <div className="p-5">
              <div className="flex items-center gap-2 mb-4">
                {selectedGoal && (
                  <button type="button" onClick={() => setSelectedGoal(null)}
                    className="p-1.5 rounded-lg mr-1"
                    style={{ background: "rgba(255,255,255,0.07)" }}>
                    <X size={15} style={{ color: "var(--foreground)" }} />
                  </button>
                )}
                <div className="flex-1">
                  <h3 className="text-sm font-bold" style={{ color: "var(--foreground)" }}>
                    {selectedGoal ? t(GOAL_PACKS.find((g) => g.id === selectedGoal)?.labelKey as any) : t('habits_bundle_title')}
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: "var(--muted-foreground)" }}>
                    {selectedGoal ? t(GOAL_PACKS.find((g) => g.id === selectedGoal)?.descKey as any) : t('habits_bundle_sub')}
                  </p>
                </div>
                <button type="button" onClick={() => { setShowGoalPack(false); setSelectedGoal(null); }}
                  data-modal-close-trigger aria-label={t('close')}
                  className="w-10 h-10 flex items-center justify-center rounded-xl"
                  style={{ background: "rgba(255,255,255,0.07)" }}>
                  <X size={15} style={{ color: "var(--muted-foreground)" }} />
                </button>
              </div>

              {!selectedGoal ? (
                <div className="grid grid-cols-2 gap-3">
                  {GOAL_PACKS.map((g) => (
                    <button key={g.id} type="button"
                      onClick={() => {
                        setSelectedGoal(g.id);
                        setCheckedPack(new Set(g.habits.map((_, i) => i)));
                      }}
                      className="flex flex-col items-start gap-2 p-4 rounded-2xl text-left transition-all"
                      style={{
                        background: `${g.color}12`,
                        border: `1px solid ${g.color}30`,
                      }}>
                      <HabitIcon emoji={g.emoji} size={28} noWrapper color={g.color} />
                      <div>
                        <p className="text-sm font-bold" style={{ color: "var(--foreground)" }}>{t(g.labelKey as any)}</p>
                        <p className="text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>{t(g.descKey as any)}</p>
                        <p className="text-[10px] mt-1.5 font-semibold" style={{ color: g.color }}>
                          {t('hab_n_habits').replace('{n}', String(g.habits.length))}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  {(() => {
                    const goal = GOAL_PACKS.find((g) => g.id === selectedGoal)!;
                    return (
                      <div className="flex flex-col gap-2">
                        {goal.habits.map((h, i) => {
                          const checked = checkedPack.has(i);
                          return (
                            <button key={i} type="button"
                              onClick={() => setCheckedPack((prev) => {
                                const next = new Set(prev);
                                checked ? next.delete(i) : next.add(i);
                                return next;
                              })}
                              className="flex items-center gap-3 p-3 rounded-xl text-left transition-all"
                              style={{
                                background: checked
                                  ? `${goal.color}12`
                                  : "rgba(255,255,255,0.03)",
                                border: `1px solid ${checked ? `${goal.color}35` : "rgba(255,255,255,0.06)"}`,
                              }}>
                              <div className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
                                style={{ background: checked ? goal.color : "rgba(255,255,255,0.1)" }}>
                                {checked && <Check size={12} style={{ color: "#0E1117" }} />}
                              </div>
                              <HabitIcon emoji={h.emoji} size={20} />
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium" style={{ color: "var(--foreground)" }}>{h.name}</p>
                                <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>
                                  {h.metric === "check" ? t('habits_yesno_label')
                                    : h.metric === "time" ? `${h.target} ${t('minutes')}`
                                    : `${h.target} ${unitLabel(t, h.unit)}`}
                                  {h.type === "negative" && <span className="ml-1.5 px-1 rounded text-[10px]" style={{ background: "rgba(248,113,113,0.15)", color: "#F87171" }}>{t('habits_restriction_badge')}</span>}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                        {addError && <p className="text-xs px-3 py-2 rounded-lg" style={{ background: "rgba(248,113,113,0.1)", color: "var(--coral-red)" }}><AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{addError}</p>}
                        <button type="button"
                          onClick={handleBulkAdd}
                          disabled={bulkAdding || checkedPack.size === 0}
                          className="mt-2 w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold transition-all"
                          style={{
                            background: checkedPack.size === 0 ? "rgba(74,222,128,0.3)" : "var(--neon-green)",
                            color: "#0E1117",
                            opacity: bulkAdding ? 0.7 : 1,
                          }}>
                          {bulkAdding ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                          {bulkAdding ? t('habits_bulk_adding') : `${checkedPack.size} ${t('habits_bulk_add_btn')}`}
                        </button>
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Positive habits */}
      <div style={card}>
        <div className="flex items-center gap-2 mb-4">
          <CheckCircle2 size={16} style={{ color: "var(--neon-green)" }} />
          <h3 className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>{t('habits_positive_section')}</h3>
          <span className="ml-auto text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: "rgba(74,222,128,0.1)", color: "var(--neon-green)" }}>
            {t('hab_count_n').replace('{n}', String(positiveHabits.length))}
          </span>
          {reorderToggle(positiveHabits.length)}
        </div>
        {positiveHabits.length === 0
          ? <p className="text-sm text-center py-4" style={{ color: "var(--muted-foreground)" }}>{t('habits_no_positive')}</p>
          : (
            <div className="space-y-2">
              {positiveHabits.map((h, i) => (
                <HabitRow key={h.id} habit={h} isFirst={i === 0} isLast={i === positiveHabits.length - 1}
                  onStartEdit={startEditing} onDelete={handleDelete}
                  onSelectAnalytics={setAnalyticsHabit}
                  accentColor="rgba(74,222,128" rowBg={"rgba(74,222,128,0.04)"} rowBorder="rgba(74,222,128,0.1)"
                  {...dragProps} />
              ))}
            </div>
          )
        }
      </div>

      {/* Negative habits */}
      <div style={{ ...card, border: `1px solid rgba(248,113,113,0.12)` }}>
        <div className="flex items-center gap-2 mb-4">
          <XCircle size={16} style={{ color: "var(--coral-red)" }} />
          <h3 className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>{t('habits_negative_section')}</h3>
          <span className="ml-auto text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: "rgba(248,113,113,0.1)", color: "var(--coral-red)" }}>
            {t('hab_count_n').replace('{n}', String(negativeHabits.length))}
          </span>
          {reorderToggle(negativeHabits.length)}
        </div>
        {negativeHabits.length === 0
          ? <p className="text-sm text-center py-4" style={{ color: "var(--muted-foreground)" }}>{t('habits_no_negative')}</p>
          : (
            <div className="space-y-2">
              {negativeHabits.map((h, i) => (
                <HabitRow key={h.id} habit={h} isFirst={i === 0} isLast={i === negativeHabits.length - 1}
                  onStartEdit={startEditing} onDelete={handleDelete}
                  onSelectAnalytics={setAnalyticsHabit}
                  accentColor="rgba(248,113,113" rowBg={"rgba(248,113,113,0.04)"} rowBorder="rgba(248,113,113,0.1)"
                  {...dragProps} />
              ))}
            </div>
          )
        }
      </div>

      {/* Unified CTA Button to Journal - Vibrant Emerald Hero */}
      <button
        type="button"
        onClick={() => navigate('/journal')}
        className="w-full py-3.5 px-4 my-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 active:scale-[0.98] text-white font-bold shadow-lg shadow-emerald-500/25 flex items-center justify-between border border-emerald-400/30 transition-all cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-5 h-5 text-white stroke-[2.2] shrink-0" />
          <span className="text-sm font-bold text-white tracking-wide">
            {t('hab_go_journal')}
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="px-2.5 py-1 rounded-lg bg-black/20 text-emerald-100 text-xs font-semibold backdrop-blur-sm">
            {t('hab_n_habits').replace('{n}', String(habits.length))}
          </span>
          <ArrowRight className="w-4 h-4 text-white stroke-[2.5] shrink-0" />
        </div>
      </button>
        </>
      )}
    </div>
  );
}

interface HabitRowProps {
  habit: Habit;
  onStartEdit: (h: Habit) => void;
  onDelete: (id: string) => void;
  onSelectAnalytics: (h: Habit) => void;
  accentColor: string;
  rowBg: string;
  rowBorder: string;
  onDragStart: (id: string) => void;
  onDragOver: (e: React.DragEvent, id: string) => void;
  onDrop: (e: React.DragEvent, id: string) => void;
  onDragEnd: () => void;
  dragId: string | null;
  dragOverId: string | null;
  onMove: (habitId: string, direction: -1 | 1) => void;
  reorder: boolean;
  isFirst: boolean;
  isLast: boolean;
}

function HabitRow({
  habit,
  onStartEdit, onDelete, onSelectAnalytics,
  accentColor, rowBg, rowBorder, onDragStart, onDragOver, onDrop, onDragEnd, dragId, dragOverId, onMove, reorder, isFirst, isLast,
}: HabitRowProps) {
  const { t } = useLang();
  const isDragging = dragId === habit.id;
  const isDragOver = dragOverId === habit.id;

  return (
    <div
      draggable={!reorder}
      onDragStart={() => onDragStart(habit.id)}
      onDragOver={(e) => onDragOver(e, habit.id)}
      onDrop={(e) => onDrop(e, habit.id)}
      onDragEnd={onDragEnd}
      onClick={() => { if (!reorder) onSelectAnalytics(habit); }}
      className={`flex items-center gap-2 px-3 py-2.5 rounded-xl group transition-all relative overflow-hidden ${reorder ? "" : "cursor-pointer active:scale-[0.99]"}`}
      style={{
        background: rowBg,
        border: `1px solid ${isDragOver ? `${accentColor},0.5)` : rowBorder}`,
        opacity: isDragging ? 0.4 : 1,
        transform: isDragOver ? "scale(1.01)" : "scale(1)",
        boxShadow: isDragOver ? `0 0 0 2px ${accentColor},0.3)` : "none",
      }}
    >
      {/* Card Accent Glow */}
      <div className="absolute left-0 top-0 bottom-0 w-1 opacity-20" style={{ background: getCategoryTheme(getHabitCategory(habit.name, habit.emoji)).color }} />

      {/* Sleek single grip icon for reordering */}
      {!reorder && (
        <GripVertical size={16} className="hidden md:block text-slate-400 dark:text-slate-600 opacity-50 hover:opacity-100 shrink-0 cursor-grab mr-0.5" />
      )}

      <HabitIcon emoji={habit.emoji} name={habit.name} size={20} />

      {/* Vertical 2-row layout: Title and Target Subtext split */}
      <div className="flex-1 min-w-0 pr-2 flex flex-col justify-center">
        <h4 className="text-slate-900 dark:text-white font-medium text-sm leading-tight line-clamp-2">
          {cleanHabitName(habit.name)}
        </h4>
        {((habit.target_value && (habit.target_value > 1 || habit.unit)) || habit.scheduled_start) && (
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            {habit.target_value && (habit.target_value > 1 || habit.unit) ? (
              <span className="text-xs text-slate-500 dark:text-slate-400 font-normal">
                {habit.target_value} {unitLabel(t, habit.unit || 'daqiqa')}
              </span>
            ) : null}
            {habit.scheduled_start && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-md font-medium flex items-center gap-1 inline-flex bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono">
                <Clock size={10} /> {habit.scheduled_start.slice(0, 5)}{habit.scheduled_end ? ` — ${habit.scheduled_end.slice(0, 5)}` : ""}
              </span>
            )}
          </div>
        )}
        {habit.description && (
          <p className="text-xs mt-0.5 truncate text-slate-500 dark:text-slate-400">{habit.description}</p>
        )}
      </div>

      {/* Compact Action Controls */}
      {reorder ? (
        <div className="flex items-center gap-1 -mr-1.5 shrink-0">
          <button
            type="button"
            aria-label={t('habits_move_up')}
            disabled={isFirst}
            onClick={(e) => { e.stopPropagation(); onMove(habit.id, -1); }}
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/5 text-slate-300 active:scale-90 transition-transform disabled:opacity-25"
          >
            <ChevronUp size={18} />
          </button>
          <button
            type="button"
            aria-label={t('habits_move_down')}
            disabled={isLast}
            onClick={(e) => { e.stopPropagation(); onMove(habit.id, 1); }}
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/5 text-slate-300 active:scale-90 transition-transform disabled:opacity-25"
          >
            <ChevronDown size={18} />
          </button>
        </div>
      ) : (
      <div className="flex items-center gap-0.5 -mr-1.5 shrink-0 opacity-100 md:opacity-80 md:group-hover:opacity-100 transition-all">
        <button
          type="button"
          aria-label={t('edit')}
          onClick={(e) => {
            e.stopPropagation();
            onStartEdit(habit);
          }}
          className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-slate-700/50 transition-colors"
        >
          <Pencil size={15} />
        </button>
        <button
          type="button"
          aria-label={t('delete')}
          onClick={(e) => {
            e.stopPropagation();
            onDelete(habit.id);
          }}
          className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
        >
          <Trash2 size={15} />
        </button>
      </div>
      )}
    </div>
  );
}
