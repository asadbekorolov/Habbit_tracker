import { Trophy, Loader2, BarChart3, Share2, AlertTriangle, RotateCw } from "lucide-react";
import { GlobalLeaderboardPage } from "../leaderboard/GlobalLeaderboardPage";
import { AnalyticsProps } from "./analyticsShared";
import { useAnalyticsData } from "./useAnalyticsData";
import { PremiumAiModal } from "./components/PremiumAiModal";
import { ShareAnalyticsModal } from "./components/ShareAnalyticsModal";
import { KpiGrid } from "./components/KpiGrid";
import { WeeklyChart } from "./components/WeeklyChart";
import { WeeklyComparison } from "./components/WeeklyComparison";
import { AiAdviceCard } from "./components/AiAdviceCard";
import { useState, lazy, Suspense } from "react";
import { MonthMatrix } from "./components/MonthMatrix";
import { DayHabitsSheet } from "../habits/DayHabitsSheet";
import type { Habit } from "../../services/supabase";

const HabitDetailModal = lazy(() => import("../habits/HabitDetailModal").then((m) => ({ default: m.HabitDetailModal })));
import { TrendLine } from "./components/TrendLine";
import { CategoryBalance } from "./components/CategoryBalance";
import { HabitBreakdown } from "./components/HabitBreakdown";
import { AiInsights } from "./components/AiInsights";
import { IntegrityCard } from "./components/IntegrityCard";

export function Analytics(props: AnalyticsProps) {
  const s = useAnalyticsData(props);
  const { t, totalHabits, onUserClick, profile, timeFilter, setTimeFilter, viewMode, setViewMode, logs, loading, habitStats, loadError, retryLoad } = s;
  const [showShare, setShowShare] = useState(false);
  // Oylik matritsada tanlangan kun va ochilgan odat (hook'lar early return'dan oldin)
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [detailHabit, setDetailHabit] = useState<Habit | null>(null);


  if (loadError && viewMode === "personal") {
    return (
      <div className="card-surface p-8 flex flex-col items-center gap-3 max-w-2xl">
        <AlertTriangle size={26} style={{ color: "var(--coral-red)" }} />
        <p className="text-sm text-center" style={{ color: "var(--foreground)" }}>{t('an_load_error')}</p>
        <button type="button" onClick={retryLoad}
          className="flex items-center gap-1.5 px-4 min-h-11 rounded-xl text-sm font-medium bg-white/5" style={{ color: "var(--foreground)" }}>
          <RotateCw size={14} /> {t('retry')}
        </button>
      </div>
    );
  }

  if (loading && logs.length === 0) {
    return (
      <div className="flex flex-col gap-4 max-w-2xl animate-pulse">
        <div className="grid grid-cols-2 gap-3">
          <div className="h-24 bg-slate-800/40 rounded-2xl w-full" />
          <div className="h-24 bg-slate-800/40 rounded-2xl w-full" />
        </div>
        <div className="h-52 bg-slate-800/40 rounded-3xl w-full" />
        <div className="h-40 bg-slate-800/40 rounded-3xl w-full" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Sarlavha: chapda bo'lim nomi, o'ngda Shaxsiy / Reyting */}
      <div className="flex items-center justify-between gap-3 mb-1">
        <h2 className="text-xl font-bold text-white truncate">{s.t("an_title")}</h2>
        <div className="flex bg-white/5 p-1 rounded-2xl border border-white/10 shrink-0">
          <button
            onClick={() => setViewMode('personal')}
            className={`min-h-10 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              viewMode === 'personal'
                ? "bg-white dark:bg-white/10 text-emerald-600 dark:text-emerald-500 shadow-sm"
                : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            <BarChart3 size={14} className="text-emerald-500 dark:text-emerald-400" />
            {s.t("an_view_personal")}
          </button>
          <button
            onClick={() => setViewMode('leaderboard')}
            className={`min-h-10 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              viewMode === 'leaderboard'
                ? "bg-white dark:bg-white/10 text-emerald-600 dark:text-emerald-500 shadow-sm"
                : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            <Trophy size={14} className="text-amber-500 dark:text-amber-400" />
            {s.t("an_view_rating")}
          </button>
        </div>
      </div>

      <PremiumAiModal s={s} />

      {viewMode === 'leaderboard' ? (
        <GlobalLeaderboardPage onUserClick={onUserClick} embedded />
      ) : (
        <>
          {/* Time Filter Pills */}
          <div className="flex justify-center mb-2">
            <div className="flex bg-slate-100 dark:bg-white/5 p-1 rounded-2xl border border-slate-200 dark:border-white/10">
              {[
                { id: 'weekly', label: t('an_filter_weekly') },
                { id: 'monthly', label: t('an_filter_monthly') },
                { id: 'yearly', label: t('an_filter_yearly') },
                { id: 'all', label: t('an_filter_all') }
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setTimeFilter(f.id as any)}
                  className={`min-h-10 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                    timeFilter === f.id
                      ? "bg-white dark:bg-white/10 text-emerald-500 shadow-sm"
                      : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Tahlilni ulashish: Story (9:16) / Post (1:1) posteri */}
          <button
            type="button"
            onClick={() => setShowShare(true)}
            className="w-full py-3 px-4 rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-400 font-semibold text-sm flex items-center justify-center gap-2 shadow-sm my-3 active:scale-[0.99] transition-all"
          >
            <Share2 className="w-4 h-4 text-emerald-400" />
            <span>{t("analytics_share_cta")}</span>
          </button>

      {showShare && <ShareAnalyticsModal isOpen={showShare} onClose={() => setShowShare(false)} s={s} />}

      <div id="analytics-content" className="flex flex-col gap-5 p-1 -m-1 rounded-xl" style={{ background: "transparent" }}>

      {/* KPI Grid */}
      <KpiGrid s={s} />

      {/* Weekly completion chart */}
      <WeeklyChart s={s} />

      {/* Weekly Comparison */}
      {totalHabits > 0 && <WeeklyComparison s={s} />}

      {/* AI Advice Card */}
      <AiAdviceCard s={s} />

      {/* Yagona oylik matritsa (kun bosilsa — o'sha kunning odatlari) */}
      <MonthMatrix userId={profile.id} onSelectDate={setSelectedDate} />

      {selectedDate && (
        <DayHabitsSheet profile={profile} date={selectedDate} onClose={() => setSelectedDate(null)} onOpenHabit={setDetailHabit} />
      )}
      {detailHabit && (
        <Suspense fallback={null}>
          <HabitDetailModal habit={detailHabit} userId={profile.id} onClose={() => setDetailHabit(null)} />
        </Suspense>
      )}

      {/* 30 kunlik tendensiya chizig'i */}
      {totalHabits > 0 && <TrendLine s={s} />}

      {/* Category Balance */}
      <CategoryBalance s={s} />

      {/* Per-habit breakdown */}
      {habitStats.length > 0 && <HabitBreakdown s={s} />}

      {/* Halollik indeksi va telefon nazorati (AI tahlilga ham uzatiladi) */}
      <IntegrityCard s={s} />

      {/* AI Insights */}
      <AiInsights s={s} />

      </div>

        </>
      )}
    </div>
  );
}
