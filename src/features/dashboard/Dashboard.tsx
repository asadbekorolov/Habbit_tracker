import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, PlusCircle, SlidersHorizontal, Clock, ShieldAlert, ChevronDown, ClipboardList, CalendarOff } from "lucide-react";
import { useTashkentDay } from "../../hooks/useTashkentDay";
import { isMeasurable } from "../../utils/habitMetrics";
import type { Habit, Profile } from "../../services/supabase";
import { useProfile } from "../../store/UserContext";
import { useLang } from "../../store/LangContext";
import { useHabitDay } from "../../hooks/useHabitDay";
import { useFailReasonFlow } from "../habits/useFailReasonFlow";
import { useHabitMutations, type HabitFormData } from "../../hooks/useHabitMutations";
import { ActiveRoutinePill } from "./components/ActiveRoutinePill";
import { TipCard } from "./components/TipCard";
import { AvatarStage } from "../avatar3d/AvatarStage";
import { Sparkles } from "lucide-react";
import { buildWidgetData } from "../../utils/widgetData";
import { syncHomeWidget } from "../../services/widgetSync";
import { cleanHabitName } from "../../components/HabitIcon";
import { HabitItem } from "../habits/components/HabitItem";
import { QuickLogModal } from "../../components/QuickLogModal";
import { EmptyState } from "../../components/EmptyState";
import { LoadErrorCard, ListSkeleton } from "../../components/LoadErrorCard";
import { StreakRiskCard } from "../../components/streak/StreakRiskCard";
import { useDayStreak } from "../../hooks/useDayStreak";
// Modallar faqat kerak bo'lganda yuklanadi — asosiy bundle'dan chiqarilgan.
const HabitDetailModal = lazy(() => import("../habits/HabitDetailModal").then((m) => ({ default: m.HabitDetailModal })));
const AddHabitModal = lazy(() => import("../../components/AddHabitModal").then((m) => ({ default: m.AddHabitModal })));

export interface DashboardProps {
  completedToday?: number;
  totalHabits?: number;
  onNavigate?: (tab: string) => void;
  onCompletedChange?: (completed: number, total: number) => void;
  onUserClick?: (userId: string) => void;
  onProfileUpdate?: (p: Profile) => void;
  /** Seriya oynasini ochish (App'dagi umumiy oyna) */
  onOpenStreak?: () => void;
}

export function Dashboard({ onNavigate, onCompletedChange, onProfileUpdate, onOpenStreak }: DashboardProps) {
  const profile = useProfile();
  const { t } = useLang();
  // Yarim tun / 09:00 / ilovaga qaytishda yangi kunga o'tadi
  const { today } = useTashkentDay();
  const day = useHabitDay(profile.id, today);
  const dayStreak = useDayStreak(profile.id);
  // X — sabab yozish va zanjirni saqlash oynasi (054)
  const failFlow = useFailReasonFlow(profile.id, today, day);
  const { create } = useHabitMutations(profile.id);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [valueHabit, setValueHabit] = useState<Habit | null>(null);
  const [negativeOpen, setNegativeOpen] = useState(true);
  const [offOpen, setOffOpen] = useState(false);
  const [detailHabit, setDetailHabit] = useState<Habit | null>(null);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);

  // Intizom foizi faqat bugunga rejalashtirilgan odatlardan (052: hafta kunlari)
  const positive = day.scheduled;
  const completedCount = positive.filter((h) => day.entryOf(h.id).status === "done").length;
  const totalCount = positive.length;

  useEffect(() => {
    if (day.isLoading) return;
    onCompletedChange?.(completedCount, totalCount);
  }, [day.isLoading, completedCount, totalCount]);

  const nextHabit = positive.find((h) => day.entryOf(h.id).status !== "done");

  // Odat belgilanganda avatar g'alaba qiladi (yuklanish paytida emas)
  const prevCompleted = useRef<number | null>(null);
  const [celebrateKey, setCelebrateKey] = useState(0);
  useEffect(() => {
    if (day.isLoading) return;
    if (prevCompleted.current !== null && completedCount > prevCompleted.current) setCelebrateKey((k) => k + 1);
    prevCompleted.current = completedCount;
  }, [day.isLoading, completedCount]);

  // Android bosh ekran vidjeti: bugungi holat o'zgarganda yangilanadi
  const widgetHabits = positive.map((h) => ({ name: cleanHabitName(h.name), done: day.entryOf(h.id).status === "done" }));
  const widgetKey = JSON.stringify(widgetHabits);
  // Vidjetda ilovadagi bilan bir xil umumiy kunlik seriya
  const widgetStreak = dayStreak.current;
  useEffect(() => {
    if (day.isLoading) return;
    syncHomeWidget(
      buildWidgetData({
        date: today,
        habits: widgetHabits,
        streak: widgetStreak,
        labels: { days: t("widget_days_label"), empty: t("widget_no_habits"), stale: t("widget_stale") },
      })
    );
  }, [day.isLoading, widgetKey, widgetStreak, today, t]);

  // Doiracha: oddiy odat — darhol; o'lchanadigan (bajarilmagan) — qiymat oynasi
  const handleCheck = (habit: Habit) => {
    if (isMeasurable(habit) && day.entryOf(habit.id).status !== "done") {
      if (day.locked) return day.toggleDone(habit);
      setValueHabit(habit);
    } else {
      day.toggleDone(habit);
    }
  };

  // Xato bo'lsa oyna ochiq qoladi va sababini ko'rsatadi (AddHabitModal);
  // muvaffaqiyatda oyna o'zi yopiladi.
  const handleAddNewHabit = async (habitData: HabitFormData) => {
    try {
      await create({ ...habitData, emoji: habitData.emoji || "Sparkles", type: habitData.type || "positive" });
    } catch (e) {
      console.error("Failed to add habit to DB:", e);
      throw new Error(t("habits_add_error"));
    }
    // Muvaffaqiyat xabarini useAddHabit o'zi ko'rsatadi (ikki marta chiqardi)
  };

  const keptNegative = day.negative.filter((h) => day.entryOf(h.id).status === "done").length;

  return (
    <div className="min-h-screen bg-app text-slate-100 font-sans selection:bg-emerald-500/30 selection:text-emerald-300 relative">
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-full max-w-md h-80 bg-emerald-500/5 blur-[120px] pointer-events-none z-0" />

      <main className="relative z-10 max-w-md mx-auto px-4 pt-2 space-y-4">
        {/* Seriya xavf ostida — bugun hali odat bajarilmagan */}
        {dayStreak.ready && <StreakRiskCard streak={dayStreak} onOpen={() => onOpenStreak?.()} />}

        {/* 3D avatar: holat, harakatlar va kuchlar (to'liq — Profil shohsupasida rasm) */}
        <AvatarStage
          profile={profile}
          nextHabitName={nextHabit?.name ?? null}
          nextHabitIcon={nextHabit?.emoji ?? null}
          nextHabitStart={nextHabit?.scheduled_start ?? null}
          nextHabitEnd={nextHabit?.scheduled_end ?? null}
          celebrateKey={celebrateKey}
          footer={
            <span className="flex items-center gap-1.5 w-full px-3 py-2 rounded-2xl bg-slate-900/70 border border-emerald-500/25 text-xs font-semibold text-emerald-300">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {totalCount === 0
                  ? t("char_start")
                  : completedCount >= totalCount
                  ? t("char_all_done")
                  : t("char_next").replace("{name}", cleanHabitName(nextHabit?.name || ""))}
              </span>
            </span>
          }
        />

        <ActiveRoutinePill userId={profile.id} onNavigate={onNavigate} />

        {/* Bugungi rivojlantiruvchi odatlar */}
        <section className="space-y-3 pt-1">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold text-slate-200 tracking-wide">{t("dash_today_tasks")}</h2>
            <div className="flex items-center gap-2">
              <span className="tabular-nums text-xs font-bold text-emerald-400 bg-emerald-950/50 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                {t("dash_tasks_count").replace("{n}", String(totalCount))}
              </span>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPlusMenuOpen((v) => !v)}
                  aria-label={t("dash_add_habit_aria")}
                  aria-haspopup="menu"
                  aria-expanded={plusMenuOpen}
                  className={`w-10 h-10 flex items-center justify-center rounded-xl border active:scale-95 transition-all cursor-pointer ${plusMenuOpen ? "bg-emerald-500 text-slate-950 border-emerald-400" : "bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 text-emerald-400"}`}
                >
                  <Plus className={`w-4 h-4 stroke-[2.5] transition-transform ${plusMenuOpen ? "rotate-45" : ""}`} />
                </button>
                <AnimatePresence>
                  {plusMenuOpen && (
                    <>
                      {/* Tashqariga bosish yoki Android "Orqaga" — menyuni yopadi */}
                      <button
                        type="button"
                        aria-label={t("close")}
                        data-modal-close-trigger
                        onClick={() => setPlusMenuOpen(false)}
                        className="fixed inset-0 z-40 cursor-default"
                      />
                      <motion.div
                        role="menu"
                        initial={{ opacity: 0, y: -6, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.96 }}
                        transition={{ duration: 0.15 }}
                        className="absolute right-0 top-full mt-2 z-50 w-60 rounded-2xl border border-white/[0.08] bg-surface shadow-2xl shadow-black/50 p-1.5"
                      >
                        {[
                          { icon: PlusCircle, label: t("plus_new_habit"), run: () => setIsAddModalOpen(true) },
                          { icon: SlidersHorizontal, label: t("plus_manage"), run: () => onNavigate?.("habits") },
                          { icon: Clock, label: t("plus_routine"), run: () => onNavigate?.("habits?section=routines") },
                        ].map(({ icon: Icon, label, run }) => (
                          <button
                            key={label}
                            type="button"
                            role="menuitem"
                            onClick={() => { setPlusMenuOpen(false); run(); }}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm text-slate-200 hover:bg-slate-800/80 active:bg-slate-800 cursor-pointer"
                          >
                            <Icon className="w-4 h-4 text-emerald-400 shrink-0" />
                            {label}
                          </button>
                        ))}
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {day.isError ? (
            <LoadErrorCard onRetry={day.retry} retrying={day.isRefetching} />
          ) : day.isLoading ? (
            <ListSkeleton />
          ) : day.positive.length === 0 && day.negative.length === 0 ? (
            <EmptyState title={t("dash_no_habits")} subtitle={t("dash_no_habits_sub")} icon={ClipboardList} />
          ) : (
            <div className="space-y-2.5">
              {positive.map((habit) => (
                <HabitItem
                  key={habit.id}
                  habit={habit}
                  entry={day.entryOf(habit.id)}
                  streak={day.streaks[habit.id] ?? 0}
                  onCheck={handleCheck}
                  onFail={failFlow.requestFail}
                  onOpen={setDetailHabit}
                />
              ))}
            </div>
          )}
        </section>

        {/* Bugun rejalashtirilmagan odatlar — yig'iladigan, foizga ta'sir qilmaydi */}
        {day.unscheduled.length > 0 && (
          <section className="card-surface">
            <button
              type="button"
              onClick={() => setOffOpen((v) => !v)}
              aria-expanded={offOpen}
              className="w-full flex items-center justify-between gap-2 p-3.5 cursor-pointer"
            >
              <span className="flex items-center gap-2 min-w-0">
                <CalendarOff className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="text-sm font-semibold text-slate-300 truncate">{t("dash_not_scheduled")}</span>
                <span className="font-mono text-[11px] text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded-full">{day.unscheduled.length}</span>
              </span>
              <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${offOpen ? "rotate-180" : ""}`} />
            </button>
            <AnimatePresence initial={false}>
              {offOpen && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="px-3 pb-3 space-y-2.5">
                    <p className="text-[11px] text-slate-400 px-1">{t("dash_not_scheduled_hint")}</p>
                    {day.unscheduled.map((habit) => (
                      <HabitItem
                        key={habit.id}
                        habit={habit}
                        entry={day.entryOf(habit.id)}
                        streak={day.streaks[habit.id] ?? 0}
                        onCheck={handleCheck}
                  onFail={failFlow.requestFail}
                        onOpen={setDetailHabit}
                      />
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        )}

        {/* Zararli odatlar — yig'iladigan bo'lim */}
        {day.negative.length > 0 && (
          <section className="rounded-2xl border border-rose-500/20 bg-rose-950/10">
            <button
              type="button"
              onClick={() => setNegativeOpen((v) => !v)}
              aria-expanded={negativeOpen}
              className="w-full flex items-center justify-between gap-2 p-3.5 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                <span className="text-sm font-semibold text-slate-200">{t("dash_negative_section")}</span>
                <span className="font-mono text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 rounded-full">
                  {keptNegative}/{day.negative.length}
                </span>
              </span>
              <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${negativeOpen ? "rotate-180" : ""}`} />
            </button>
            <AnimatePresence initial={false}>
              {negativeOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="px-3 pb-3 space-y-2.5">
                    <p className="text-[11px] text-slate-400 px-1">{t("dash_negative_hint")}</p>
                    {day.negative.map((habit) => (
                      <HabitItem
                        key={habit.id}
                        habit={habit}
                        entry={day.entryOf(habit.id)}
                        streak={day.streaks[habit.id] ?? 0}
                        onCheck={(h) => day.toggleDone(h)}
                        onFail={failFlow.requestFail}
                        onOpen={setDetailHabit}
                      />
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        )}

        {/* Maslahat — ikkinchi darajali: odatlar ro'yxatidan keyin (avval
            avatar ostida turib, ro'yxatni ekrandan pastga surib yuborardi) */}
        <TipCard userId={profile.id} onNavigate={onNavigate} />
      </main>

      <AnimatePresence>
        {valueHabit && (
          <QuickLogModal
            habit={valueHabit}
            initialValue={day.entryOf(valueHabit.id).value}
            onSave={async (v) => { day.setValue(valueHabit, v); }}
            onClose={() => setValueHabit(null)}
          />
        )}
      </AnimatePresence>

      {failFlow.modal}

      {detailHabit && (
        <Suspense fallback={null}>
          <HabitDetailModal habit={detailHabit} userId={profile.id} onClose={() => setDetailHabit(null)} />
        </Suspense>
      )}

      {isAddModalOpen && (
        <Suspense fallback={null}>
          <AddHabitModal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} onAdd={handleAddNewHabit} />
        </Suspense>
      )}
    </div>
  );
}
