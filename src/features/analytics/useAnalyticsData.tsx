// Tahlil (Analytics) — holat va mantiq (UI'dan ajratilgan).
import { useState, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { Flame, BarChart2, Brain, CheckCircle2, Moon, Activity as ActivityIcon, ShieldCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getHabitDomain, HABIT_DOMAINS, type HabitDomain } from "../../utils/habitCategory";
import { getCoachNote, upsertCoachNote, isHabitLogSuccess, getHabits, getLogsBetween, getRecentFailReasons, getStreakFreezes } from "../../services/db";
import { findBrokenStreaks, formatBrokenStreaks, formatFailReasons } from "../../utils/aiTwin";
import { useHabitsMetaQuery, useLogsRangeQuery, useHealthRangeQuery, useMonthNotesQuery } from "../../hooks/queries";
import { supabase } from "../../services/supabase";
import { requestClaudeHabitAnalysis } from "../../services/aiService";
import { loadCachedReport, parseAiReport, saveCachedReport, type AiReport } from "../../utils/aiReport";
import { getLevel } from "../../utils/levels";
import { useUser, useProfile } from "../../store/UserContext";
import { tashkentTodayAnchor, toDateStr, addDays, getTashkentToday } from "../../utils/date";
import { useLang } from "../../store/LangContext";
import { AnalyticsProps } from "./analyticsShared";
import { MONTHS_SHORT, DAYS_SHORT } from "../../utils/i18n";
import { useIntegrityAudit } from "./useIntegrityAudit";
import { describeFlagForAi } from "../../utils/integrityRules";
import { themeService } from "../../services/themeService";
import { brandHex } from "../../utils/theme";

export function useAnalyticsData({ completedToday, totalHabits, onUserClick, onProfileUpdate }: AnalyticsProps) {
  const { t, lang } = useLang();
  const navigate = useNavigate();
  const { updateCoins, refreshUserProfile } = useUser();
  const profile = useProfile();
  // Halollik auditi va telefon nazorati (integrityAudit.ts)
  const integrity = useIntegrityAudit(profile.id);

  const aiCardRef = useRef<HTMLDivElement | null>(null);
  const [timeFilter, setTimeFilter] = useState<'weekly' | 'monthly' | 'yearly' | 'all'>('monthly');
  const [viewMode, setViewMode] = useState<'personal' | 'leaderboard'>('personal');


  // Oxirgi AI hisoboti: avval qurilmadagi keshdan (darhol, tangasiz), keyin serverdan
  const [coachNote, setCoachNote] = useState<AiReport | null>(() => loadCachedReport(profile.id)?.report ?? null);
  const [coachGeneratedAt, setCoachGeneratedAt] = useState<string | null>(() => loadCachedReport(profile.id)?.generatedAt ?? null);
  const [coachLoading, setCoachLoading] = useState(false);
  const [coachError, setCoachError] = useState("");
  const [showPremiumAI, setShowPremiumAI] = useState(false);
  // Tasdiq oynasi qaysi rejimda ochilgan (yangi tahlil yoki yangilash)
  const [premiumIsUpdate, setPremiumIsUpdate] = useState(false);
  // Pullik so'rov ikki marta ketmasin (tez ikki bosish) — sinxron qulf
  const aiRunningRef = useRef(false);

  const today = toDateStr();

  const PREMIUM_AI_COST = 200;

  // ─── Ma'lumot oralig'i ─────────────────────────────────────────────
  // "Hammasi" — hisob ochilgan kundan (Toshkent sanasi) bugungacha.
  const createdDay = profile.created_at ? getTashkentToday(new Date(profile.created_at)) : addDays(today, -365);
  const accountStart = createdDay > today ? today : createdDay;
  const rangeFrom = timeFilter === 'weekly' ? addDays(today, -6)
    : timeFilter === 'monthly' ? addDays(today, -29)
    : timeFilter === 'yearly' ? addDays(today, -364)
    : accountStart;
  // Foizlar uchun maxraj: davrdagi kunlar soni (hisob ochilishidan oldingisi hisobga olinmaydi)
  const effectiveFrom = rangeFrom < accountStart ? accountStart : rangeFrom;
  const rangeDays = Math.max(1, Math.round((Date.parse(today + "T00:00:00Z") - Date.parse(effectiveFrom + "T00:00:00Z")) / 86400000) + 1);
  const periodLabel = t(`an_period_${timeFilter}`);

  // Ixcham loglar (habit_id, log_date, completed, value) 1000 qatorlik
  // bo'laklarda; odat nomi/turi alohida yuklangan ro'yxatdan (o'chirilganlari ham).
  const metaQ = useHabitsMetaQuery(profile.id);
  const logsQ = useLogsRangeQuery(profile.id, rangeFrom, today, { keepPrevious: true });
  const healthQ = useHealthRangeQuery(profile.id, rangeFrom, today, { keepPrevious: true });
  const nowAnchor = tashkentTodayAnchor();
  const notesQ = useMonthNotesQuery(profile.id, nowAnchor.getFullYear(), nowAnchor.getMonth() + 1);
  // Heatmap har doim so'nggi 90 kun (tanlangan filtrga bog'liq emas).
  const heatmapLogsQ = useLogsRangeQuery(profile.id, addDays(today, -89), today);

  const habitMeta = useMemo(() => new Map((metaQ.data || []).map((h) => [h.id, h])), [metaQ.data]);
  const attachMeta = (rows: any[] | undefined) =>
    (rows || []).flatMap((l) => {
      const h = habitMeta.get(l.habit_id);
      return h ? [{ ...l, habits: { name: h.name, emoji: h.emoji, type: h.type } }] : [];
    });
  const logs: any[] = useMemo(() => attachMeta(logsQ.data), [logsQ.data, habitMeta]);
  const healthLogs: any[] = healthQ.data || [];
  const notes: any[] = notesQ.data || [];
  const loading = logsQ.isPending || metaQ.isPending;

  useEffect(() => {
    const local = loadCachedReport(profile.id);
    if (local) { setCoachNote(local.report); setCoachGeneratedAt(local.generatedAt); }
    getCoachNote(profile.id).then((cached) => {
      if (!cached?.note) return;
      // Qurilmadagi nusxa serverdagidan yangi yoki teng bo'lsa — o'zgarishsiz
      if (local && local.generatedAt >= (cached.generated_at || "")) return;
      const report = parseAiReport(cached.note) ?? parseAiReport({ summary: cached.note });
      if (!report) return;
      setCoachNote(report);
      setCoachGeneratedAt(cached.generated_at);
      saveCachedReport(profile.id, { report, generatedAt: cached.generated_at || new Date().toISOString() });
    }).catch(() => {});
  }, [profile.id]);

  // completed=true is the single success source for every habit type:
  // positive done and negative kept/resisted are both green/success.
  const byDate = useMemo(() => {
    const map: Record<string, number> = {};
    for (const log of logs) {
      if (isHabitLogSuccess(log)) {
        map[log.log_date] = (map[log.log_date] || 0) + 1;
      }
    }
    map[today] = completedToday;
    return map;
  }, [logs, completedToday, today]);

  // So'nggi 90 kun — tanlangan filtrga bog'liq emas. Seriya, haftalik
  // solishtiruv, tendensiya va heatmap shundan olinadi (haftalik filtrda
  // "oldingi hafta" nolga tushib qolmasin).
  const heatmapByDate = useMemo(() => {
    const map: Record<string, number> = {};
    for (const log of heatmapLogsQ.data || []) {
      if (isHabitLogSuccess(log) && habitMeta.has(log.habit_id)) {
        map[log.log_date] = (map[log.log_date] || 0) + 1;
      }
    }
    map[today] = completedToday;
    return map;
  }, [heatmapLogsQ.data, habitMeta, completedToday, today]);

  // Current streak
  const streak = useMemo(() => {
    const now = tashkentTodayAnchor();
    let count = 0;
    const startOffset = (heatmapByDate[today] || 0) > 0 ? 0 : 1;
    for (let i = startOffset; i < 90; i++) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const ds = toDateStr(d);
      if ((heatmapByDate[ds] || 0) > 0) count++;
      else break;
    }
    return count;
  }, [heatmapByDate, today]);

  // Best streak
  const bestStreak = useMemo(() => {
    const dates = Object.keys(byDate).filter((d) => byDate[d] > 0).sort();
    if (dates.length === 0) return streak;
    let best = 1, cur = 1;
    for (let i = 1; i < dates.length; i++) {
      const diff = Math.round(
        (new Date(dates[i]).getTime() - new Date(dates[i - 1]).getTime()) / 86400000
      );
      if (diff === 1) { cur++; if (cur > best) best = cur; }
      else cur = 1;
    }
    return Math.max(best, streak);
  }, [byDate, streak]);

  // Total completed this month
  const totalMonth = useMemo(
    () => Object.values(byDate).reduce((s, v) => s + v, 0),
    [byDate]
  );

  // Average daily completion %
  const avgPercent = useMemo(() => {
    // Faqat bajarilgan kunlarni olsak, 30 kunda 1 kun ishlagan odam 100%
    // ko'rardi. Shuning uchun davrdagi birinchi faol kundan bugungacha
    // hamma kun (bo'shlari ham) hisoblanadi.
    if (totalHabits === 0) return 0;
    const active = Object.keys(byDate).filter((d) => byDate[d] > 0 && d >= effectiveFrom).sort();
    if (active.length === 0) return 0;
    let sum = 0, n = 0;
    for (let ds = active[0]; ds <= today; ds = addDays(ds, 1)) {
      sum += Math.min((byDate[ds] || 0) / totalHabits, 1);
      n++;
    }
    return Math.round((sum / n) * 100);
  }, [byDate, totalHabits, effectiveFrom, today]);

  // Per-habit success stats
  const habitStats = useMemo(() => {
    const map: Record<string, { name: string; emoji: string; days: Set<string>; streak: number }> = {};
    const now = tashkentTodayAnchor();

    for (const log of logs) {
      if (isHabitLogSuccess(log)) {
        const id = log.habit_id;
        if (!map[id]) {
          map[id] = { name: log.habits.name, emoji: log.habits.emoji, days: new Set(), streak: 0 };
        }
        map[id].days.add(log.log_date);
      }
    }

    // Har odat seriyasi — 90 kunlik ma'lumotdan (haftalik filtrda 7 da to'xtamasin)
    const recent: Record<string, Set<string>> = {};
    for (const log of heatmapLogsQ.data || []) {
      if (isHabitLogSuccess(log)) (recent[log.habit_id] ??= new Set()).add(log.log_date);
    }
    for (const id of Object.keys(map)) {
      const h = map[id];
      const days = recent[id] ?? h.days;
      let s = 0;
      const startOffset = days.has(today) ? 0 : 1;
      for (let i = startOffset; i < 90; i++) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const ds = toDateStr(d);
        if (days.has(ds)) s++;
        else break;
      }
      h.streak = s;
    }

    return Object.entries(map)
      .map(([id, h]) => ({
        id,
        name: h.name,
        emoji: h.emoji,
        completedDays: h.days.size,
        pct: Math.min(100, Math.round((h.days.size / rangeDays) * 100)),
        streak: h.streak,
      }))
      .sort((a, b) => b.pct - a.pct);
  }, [logs, today, rangeDays, heatmapLogsQ.data]);

  // AI Insights: note metrics vs habit completion
  const insights = useMemo(() => {
    // Uyqu/ekran vaqti health_logs'dan (yagona manba — DailyNotes/HealthPage
    // ikkalasi ham shu jadvalga yozadi), kayfiyat esa hamon daily_notes'dan.
    const noteMap: Record<string, { mood?: number; sleep?: number; screen?: number }> = {};
    for (const n of notes) {
      noteMap[n.note_date] = { ...noteMap[n.note_date], mood: n.mood };
    }
    for (const h of healthLogs) {
      noteMap[h.log_date] = { ...noteMap[h.log_date], sleep: h.sleep_hours ?? undefined, screen: h.screen_time_hours ?? undefined };
    }
    const from90 = addDays(today, -89);
    const paired = Object.entries(noteMap).filter(([date]) => date >= from90 && date <= today);
    if (paired.length < 5) return [];

    function avgCompletion(days: [string, any][]) {
      if (days.length === 0) return null;
      const sum = days.reduce((s, [d]) => s + (totalHabits > 0 ? Math.min((heatmapByDate[d] || 0) / totalHabits, 1) : 0), 0);
      return Math.round((sum / days.length) * 100);
    }

    const result: { icon: any; title: string; body: string; color: string; bg: string; border: string }[] = [];

    // Mood
    const moodPairs = paired.filter(([, n]) => n.mood != null);
    if (moodPairs.length >= 5) {
      const hi = avgCompletion(moodPairs.filter(([, n]) => n.mood! >= 4));
      const lo = avgCompletion(moodPairs.filter(([, n]) => n.mood! <= 2));
      if (hi !== null && lo !== null && Math.abs(hi - lo) >= 10) {
        const diff = hi - lo;
        result.push({
          icon: Brain,
          title: t('analytics_mood_habits'),
          body: diff > 0
            ? t('ai_mood_high').replace('{n}', String(diff))
            : t('ai_mood_low').replace('{n}', String(Math.abs(diff))),
          color: "#4ADE80", bg: "rgba(74,222,128,0.07)", border: "rgba(74,222,128,0.2)",
        });
      }
    }

    // Sleep
    const sleepPairs = paired.filter(([, n]) => n.sleep != null);
    if (sleepPairs.length >= 5) {
      const hi = avgCompletion(sleepPairs.filter(([, n]) => n.sleep! >= 7));
      const lo = avgCompletion(sleepPairs.filter(([, n]) => n.sleep! <= 5));
      if (hi !== null && lo !== null && Math.abs(hi - lo) >= 10) {
        const diff = hi - lo;
        result.push({
          icon: Moon,
          title: t('analytics_sleep_habits'),
          body: diff > 0
            ? t('ai_sleep_high').replace('{n}', String(diff))
            : t('ai_sleep_low').replace('{n}', String(Math.abs(diff))),
          color: "#93C5FD", bg: "rgba(147,197,253,0.07)", border: "rgba(147,197,253,0.2)",
        });
      }
    }

    // Screen time
    const screenPairs = paired.filter(([, n]) => n.screen != null);
    if (screenPairs.length >= 5) {
      const hi = avgCompletion(screenPairs.filter(([, n]) => n.screen! >= 4));
      const lo = avgCompletion(screenPairs.filter(([, n]) => n.screen! <= 2));
      if (hi !== null && lo !== null && Math.abs(hi - lo) >= 10) {
        const diff = lo - hi; // low screen = better
        result.push({
          icon: ActivityIcon,
          title: t('analytics_screen_habits'),
          body: diff > 0
            ? t('ai_screen_high').replace('{n}', String(diff))
            : t('ai_screen_low'),
          color: "#F97316", bg: "rgba(249,115,22,0.07)", border: "rgba(249,115,22,0.2)",
        });
      }
    }

    return result;
  }, [notes, healthLogs, heatmapByDate, totalHabits, today]);

  // AI Coach — compact, non-raw summary sent to api/ai-coach.ts. Keeps the
  // prompt small/cheap and avoids over-sharing full log history; the model
  // is instructed to only reference patterns actually present in this data.
  const uzWeekdayNames = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];
  const coachSummary = useMemo(() => {
    function avg(arr: number[]): number | null {
      return arr.length ? Math.round((arr.reduce((s, v) => s + v, 0) / arr.length) * 10) / 10 : null;
    }

    const negMap: Record<string, { name: string; logged: number; broken: number }> = {};
    for (const log of logs) {
      if (log.habits?.type === "negative") {
        const id = log.habit_id;
        if (!negMap[id]) negMap[id] = { name: log.habits.name, logged: 0, broken: 0 };
        negMap[id].logged++;
        if (!isHabitLogSuccess(log)) negMap[id].broken++;
      }
    }
    const negativeHabits = Object.values(negMap).map((n) => ({
      name: n.name,
      loggedDays: n.logged,
      breakRatePct: n.logged > 0 ? Math.round((n.broken / n.logged) * 100) : 0,
    }));

    const weekdayBuckets = Array.from({ length: 7 }, () => ({ occurrences: 0, successCount: 0, negativeLogged: 0, negativeBroken: 0 }));
    const now = tashkentTodayAnchor();
    for (let i = 0; i < 30; i++) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      weekdayBuckets[d.getDay()].occurrences++;
    }
    for (const log of logs) {
      const wd = new Date(log.log_date + "T00:00:00").getDay();
      const bucket = weekdayBuckets[wd];
      if (isHabitLogSuccess(log)) bucket.successCount++;
      if (log.habits?.type === "negative") {
        bucket.negativeLogged++;
        if (!isHabitLogSuccess(log)) bucket.negativeBroken++;
      }
    }
    const weekdaySummary = weekdayBuckets.map((b, wd) => ({
      weekday: uzWeekdayNames[wd],
      avgHabitsCompleted: b.occurrences > 0 ? Math.round((b.successCount / b.occurrences) * 10) / 10 : 0,
      negativeBreakRatePct: b.negativeLogged > 0 ? Math.round((b.negativeBroken / b.negativeLogged) * 100) : null,
    }));

    const recentNotes = [...notes]
      .filter((n) => n.content && n.content.trim().length > 0)
      .sort((a, b) => b.note_date.localeCompare(a.note_date))
      .slice(0, 5)
      .map((n) => ({ date: n.note_date, mood: n.mood ?? null, text: String(n.content).slice(0, 150) }));

    return {
      currentStreakDays: streak,
      bestStreakDays: bestStreak,
      avgCompletionPct: avgPercent,
      totalHabitsTracked: totalHabits,
      habitSuccessStats: habitStats.slice(0, 8).map((h) => ({ name: h.name, streakDays: h.streak, completionPct: h.pct })),
      negativeHabits,
      avgSleepHours: avg(healthLogs.map((h) => h.sleep_hours).filter((v): v is number => v != null)),
      avgScreenHours: avg(healthLogs.map((h) => h.screen_time_hours).filter((v): v is number => v != null)),
      avgMood: avg(notes.map((n) => n.mood).filter((v): v is number => v != null)),
      weekdaySummary,
      recentNotes,
    };
  }, [logs, notes, healthLogs, habitStats, streak, bestStreak, avgPercent, totalHabits]);

  const canGenerateCoachNote = logs.length >= 5;

  const scrollToAICard = () => {
    setTimeout(() => {
      // Natija (va yuklanish holati) pastdagi tahlil kartasida
      const card = document.getElementById('ai-tahlil-card-detail');
      if (card) {
        // 1. Direct scrollIntoView
        card.scrollIntoView({ behavior: 'smooth', block: 'start' });

        // 2. Fallback for inner scrollable parent containers
        const scrollParent = card.closest('.overflow-y-auto') || document.querySelector('main') || document.documentElement;
        if (scrollParent) {
          const topPos = card.offsetTop - 80;
          scrollParent.scrollTo({ top: topPos, behavior: 'smooth' });
        }
      }
    }, 150);
  };

  async function handleAIAnalysisFlow(isUpdate = false) {
    if (aiRunningRef.current) return;
    aiRunningRef.current = true;
    setCoachLoading(true);
    try {
      await runAIAnalysis(isUpdate);
    } finally {
      aiRunningRef.current = false;
      setCoachLoading(false);
    }
  }

  async function runAIAnalysis(isUpdate: boolean) {
    // 1. Refresh profile to get the most recent coin balance
    await refreshUserProfile();

    const { data: freshData } = await supabase.from('profiles').select('coins').eq('id', profile.id).single();
    const liveCoins = freshData?.coins ?? profile.coins ?? 0;

    if (liveCoins < PREMIUM_AI_COST) {
      setShowPremiumAI(false);
      toast.error(t('ai_coins_short').replace('{have}', String(liveCoins)).replace('{need}', String(PREMIUM_AI_COST)));
      return;
    }

    // IMMEDIATELY close modal and set loading state for the bottom card
    setShowPremiumAI(false);
    setCoachLoading(true);
    setCoachError("");

    scrollToAICard();

    try {
      // Tanga serverda (api/ai-analysis.ts -> spend_coins_for_ai) yechiladi;
      // AI xato bersa o'sha yerda qaytariladi. Bu yerda faqat UI yangilanadi.

      // AI Generation with Claude API - Deep Telemetry
      const habitDataSummary = habitStats.map(h => {
        return `Odat: "${h.name}" | ${rangeDays} kunlik bajarilish: ${h.completedDays}/${rangeDays} (${h.pct}%) | Streak: ${h.streak} kun | Holat: ${h.pct >= 70 ? 'Kuchli' : h.pct < 30 ? 'Zaif' : "O'rtacha"}`;
      }).join('\n');

      // Hafta kunlari bo'yicha o'rtacha bajarilish foizi — qaysi kunlarda pasayish borligini ko'rish uchun
      const WD = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];
      const wdSum = new Array(7).fill(0), wdCnt = new Array(7).fill(0);
      for (let i = 1; i <= 56; i++) {
        const ds = addDays(today, -i);
        const wd = new Date(ds + "T12:00:00Z").getUTCDay();
        wdSum[wd] += totalHabits > 0 ? Math.min(1, (heatmapByDate[ds] || 0) / totalHabits) : 0;
        wdCnt[wd]++;
      }
      const weekdaySummary = [1, 2, 3, 4, 5, 6, 0]
        .map((d) => `${WD[d]}: ${wdCnt[d] ? Math.round((wdSum[d] / wdCnt[d]) * 100) : 0}%`)
        .join("\n");

      // "Sening Aksing": so'nggi 30 kunlik "bajarilmadi" sabablari va uzilgan zanjirlar
      const twinFrom = addDays(today, -30);
      const [activeHabits, twinLogs, failRows, freezeDates] = await Promise.all([
        getHabits(profile.id).catch(() => [] as any[]),
        getLogsBetween(profile.id, addDays(twinFrom, -30), today).catch(() => []),
        getRecentFailReasons(profile.id, twinFrom),
        getStreakFreezes(profile.id).catch(() => [] as string[]),
      ]);
      const nameOf = (id: string) => habitMeta.get(id)?.name;
      const broken = findBrokenStreaks({
        logs: twinLogs,
        habitIds: (activeHabits as any[]).map((h) => h.id),
        schedules: Object.fromEntries((activeHabits as any[]).map((h) => [h.id, h.days_of_week ?? null])),
        freezeDates,
        from: addDays(twinFrom, -30),
        to: addDays(today, -1),
      }).filter((b) => b.date >= twinFrom);
      const failReasonLines = formatFailReasons(failRows, nameOf);
      const brokenLines = formatBrokenStreaks(broken, nameOf);

      // Halollik auditi: eng yangi holat (ekran vaqti va shubhali belgilar)
      const audit = await integrity.refresh().catch(() => integrity.state);
      const usageLines = audit.usage.map((u) => {
        const label = u.date === today ? `${u.date} (bugun, hozirgacha)` : u.date;
        const apps = u.topApps.map((a) => `${a.name}: ${a.minutes} daqiqa`).join(", ");
        return `- ${label}: ${apps || "ma'lumot yo'q"} | chalg'ituvchi ilovalar jami: ${u.distractionMinutes} daqiqa`;
      });
      const flagLines = audit.flags.slice(0, 25).map((f) => describeFlagForAi(f, nameOf));

      const avgCalories = healthLogs.length > 0
        ? Math.round(healthLogs.reduce((acc, curr) => acc + (curr.calories || 0), 0) / healthLogs.length)
        : 0;

      const telemetryPayload = `
FOYDALANUVCHI PROFILI:
- Ism: ${profile.display_name}
- Daraja (Level): ${lv.level}
- Umumiy Intizom ko'rsatkichi: ${avgPercent}%
- So'nggi 7 kunlik faoliyat: ${weeklyComparison.thisTotal} ta bajarilgan odat
- O'rtacha Uyqu: ${coachSummary.avgSleepHours || '6'} soat
- O'rtacha Kaloriya: ${avgCalories} kkal
- O'rtacha Qadamlar: ${Math.round(totalMetrics.steps / (healthLogs.length || 1))} qadam

ODATLAR TELEMETRIYASI (Barcha faoliyat):
${habitDataSummary}

HAFTA KUNLARI BO'YICHA O'RTACHA BAJARILISH (so'nggi 8 hafta):
${weekdaySummary}

UZILGAN ZANJIRLAR (so'nggi 30 kun; sana | odat | uzunlik):
${brokenLines.length ? brokenLines.join("\n") : "Yo'q"}

"BAJARILMADI" SABABLARI — FOYDALANUVCHINING O'Z SO'ZLARI (so'nggi 30 kun; sana | odat | sabab):
${failReasonLines.length ? failReasonLines.join("\n") : "Sabab yozilmagan"}

TELEFON EKRAN VAQTI (Android UsageStats; eng ko'p vaqt olgan ilovalar):
${usageLines.length ? usageLines.join("\n") : audit.supported ? "Telefon nazorati ruxsati berilmagan — ekran vaqti ma'lumoti yo'q" : "Ekran vaqti ma'lumoti yo'q (veb yoki iOS)"}

HALOLLIK AUDITI (so'nggi 7 kun):
- Halollik indeksi: ${audit.score === null ? "ma'lumot yetarli emas" : `${audit.score}%`}
- Shubhali belgilar: ${audit.flags.length} ta
${flagLines.length ? flagLines.join("\n") : "Shubhali belgi yo'q"}
`;

      const report = await requestClaudeHabitAnalysis(telemetryPayload);
      updateCoins(Math.max(0, liveCoins - PREMIUM_AI_COST));

      // Hisobot qurilmada (darhol) va serverda saqlanadi — qayta ko'rish tangasiz
      const generatedAt = new Date().toISOString();
      saveCachedReport(profile.id, { report, generatedAt });
      setCoachNote(report);
      setCoachGeneratedAt(generatedAt);
      upsertCoachNote(profile.id, JSON.stringify(report)).catch(() => {});

      toast.success(isUpdate ? t('ai_done_updated') : t('ai_done_new'));
    } catch (e: any) {
      // Xato bitta joyda — tahlil kartasida (u yerga avtomatik o'tiladi)
      setCoachError(e?.message || t('ai_coach_error'));
    } finally {
      setCoachLoading(false);
      // Haqiqiy balans serverdan (yechilgan yoki qaytarilgan tangalar)
      refreshUserProfile().catch(() => {});
    }
  }

  // Har qanday pullik yo'l avval tasdiq oynasidan o'tadi (narx ko'rinadi)
  function handleGenerateCoachNote() {
    setPremiumIsUpdate(true);
    setShowPremiumAI(true);
  }

  function handlePremiumAI() {
    setPremiumIsUpdate(false);
    setShowPremiumAI(true);
  }

  async function confirmPremiumAI() {
    if (!canGenerateCoachNote) return;
    await handleAIAnalysisFlow(premiumIsUpdate);
  }


  const heatmapData = useMemo(() => {
    const now = tashkentTodayAnchor();
    const daysToShow = 90;
    return Array.from({ length: daysToShow }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (daysToShow - 1 - i));
      const ds = toDateStr(d);
      const done = heatmapByDate[ds] || 0;
      const rate = totalHabits > 0 ? (done / totalHabits) : 0;

      let score = 0;
      if (rate > 0 && rate <= 0.25) score = 1;
      else if (rate > 0.25 && rate <= 0.50) score = 2;
      else if (rate > 0.50 && rate <= 0.75) score = 3;
      else if (rate > 0.75) score = 4;

      const day = d.getDate();
      const mon = MONTHS_SHORT[lang][d.getMonth()];
      return { date: `${day}-${mon.toLowerCase()}`, score, ds, done, rate: Math.round(rate * 100) };
    });
  }, [heatmapByDate, totalHabits, lang]);

  // Yo'nalishlar balansi: tanlangan davrda har yo'nalishda necha marta odat
  // bajarilgani va bu qancha alohida odatdan kelgani.
  const categoryBalance = useMemo(() => {
    const acc = Object.fromEntries(
      HABIT_DOMAINS.map((d) => [d, { done: 0, habits: new Set<string>() }])
    ) as Record<HabitDomain, { done: number; habits: Set<string> }>;
    for (const log of logs) {
      if (!isHabitLogSuccess(log)) continue;
      const domain = getHabitDomain(log.habits.name, log.habits.emoji || "");
      acc[domain].done++;
      acc[domain].habits.add(log.habit_id);
    }
    return HABIT_DOMAINS.map((domain) => ({
      domain,
      done: acc[domain].done,
      habitCount: acc[domain].habits.size,
    }));
  }, [logs]);

  // Jami Sarflangan Vaqt & Qadamlar
  const totalMetrics = useMemo(() => {
    let steps = 0;
    let sleepHours = 0;
    let waterGlasses = 0;
    healthLogs.forEach(h => {
      steps += Number(h.steps) || 0;
      sleepHours += Number(h.sleep_hours) || 0;
      waterGlasses += Number(h.water_glasses) || 0;
    });
    return {
      steps: Math.round(steps),
      sleepHours: Math.round(sleepHours * 10) / 10,
      waterGlasses: Math.round(waterGlasses),
    };
  }, [healthLogs]);

  // Weekly trend: last 7 days completion %
  const dayLabels = DAYS_SHORT[lang];
  const weeklyData = useMemo(() => {
    const now = tashkentTodayAnchor();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (6 - i));
      const ds = toDateStr(d);
      const done = heatmapByDate[ds] || 0;
      const pct = totalHabits > 0 ? Math.round((Math.min(done, totalHabits) / totalHabits) * 100) : 0;
      return { day: dayLabels[d.getDay()], pct, done, isToday: ds === today };
    });
  }, [heatmapByDate, totalHabits, today, dayLabels]);

  // Weekly comparison: bu 7 kun vs oldingi 7 kun
  const weeklyComparison = useMemo(() => {
    const now = tashkentTodayAnchor();
    let thisTotal = 0, prevTotal = 0, thisDays = 0, prevDays = 0;
    const thisBars: number[] = [], prevBars: number[] = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now); d.setDate(d.getDate() - i);
      const done = heatmapByDate[toDateStr(d)] || 0;
      thisTotal += done; if (done > 0) thisDays++;
      thisBars.push(totalHabits > 0 ? Math.round((Math.min(done, totalHabits) / totalHabits) * 100) : 0);
    }
    for (let i = 13; i >= 7; i--) {
      const d = new Date(now); d.setDate(d.getDate() - i);
      const done = heatmapByDate[toDateStr(d)] || 0;
      prevTotal += done; if (done > 0) prevDays++;
      prevBars.push(totalHabits > 0 ? Math.round((Math.min(done, totalHabits) / totalHabits) * 100) : 0);
    }

    const diff = thisTotal - prevTotal;
    const pct = prevTotal > 0
      ? Math.round(Math.abs(diff / prevTotal) * 100)
      : thisTotal > 0 ? 100 : 0;
    return { thisTotal, prevTotal, diff, pct, thisDays, prevDays, thisBars, prevBars };
  }, [heatmapByDate, totalHabits]);

  // 30 kunlik tendensiya: kunlik bajarilish % + 7 kunlik siljigan o'rtacha
  // (izchillikni chiziq sifatida ko'rsatish uchun — heatmap panjarasi
  // trend yo'nalishini yaxshi ko'rsatmaydi).
  const trendData = useMemo(() => {
    const now = tashkentTodayAnchor();
    const days = Array.from({ length: 30 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (29 - i));
      const ds = toDateStr(d);
      const done = heatmapByDate[ds] || 0;
      const pct = totalHabits > 0 ? Math.round((Math.min(done, totalHabits) / totalHabits) * 100) : 0;
      return { label: `${d.getDate()} ${MONTHS_SHORT[lang][d.getMonth()]}`, pct };
    });
    return days.map((d, i) => {
      const win = days.slice(Math.max(0, i - 6), i + 1);
      const avg = Math.round(win.reduce((s, w) => s + w.pct, 0) / win.length);
      return { ...d, avg };
    });
  }, [heatmapByDate, totalHabits, lang]);

  // Ilovadagi boshqa kartalar bilan bir xil: slate-900/50 fon, slate-800 chegara, 24px squircle
  const card = {
    background: "rgba(15,23,42,0.5)",
    border: `1px solid rgba(30,41,59,0.8)`,
    borderRadius: 24,
    padding: 20,
  };

  const getHeatColor = (score: number) => {
    if (score === 0) return "#1f2937"; // gray-800 or gray-200
    if (score === 1) return "#064e3b"; // emerald-950
    if (score === 2) return "#065f46"; // emerald-800
    if (score === 3) return "#059669"; // emerald-600
    return "#34d399"; // emerald-400
  };

  const kpis = [
    {
      icon: ShieldCheck, label: t("an_kpi_discipline"),
      value: `${avgPercent}%`,
      sub: totalHabits > 0
        ? t("an_kpi_today").replace("{d}", String(completedToday)).replace("{n}", String(totalHabits))
        : t('analytics_no_habits'),
      // Hex kerak: KpiGrid unga shaffoflik qo'shadi (`${color}20`)
      color: brandHex(themeService.get()),
    },
    {
      icon: Flame, label: t("an_kpi_streak"),
      value: `${streak} / ${bestStreak}`,
      sub: t("an_kpi_streak_sub"),
      color: "#F97316",
    },
    {
      icon: CheckCircle2, label: t("an_kpi_total"),
      value: `${totalMonth}`,
      sub: periodLabel,
      color: "#3B82F6",
    },
    {
      icon: BarChart2, label: t("an_kpi_habits"),
      value: `${totalHabits}`,
      sub: t("an_kpi_habits_sub"),
      color: "#A855F7",
    },
  ];

  const lv = getLevel(profile.score || 0);
  const initials = profile.display_name.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2);
  const now = tashkentTodayAnchor();
  const monthName = MONTHS_SHORT[lang][now.getMonth()];

  return {
    integrity,
    completedToday,
    totalHabits,
    onUserClick,
    onProfileUpdate,
    t,
    lang,
    navigate,
    updateCoins,
    refreshUserProfile,
    profile,
    aiCardRef,
    timeFilter,
    setTimeFilter,
    viewMode,
    setViewMode,
    coachNote,
    setCoachNote,
    coachGeneratedAt,
    setCoachGeneratedAt,
    coachLoading,
    setCoachLoading,
    coachError,
    setCoachError,
    showPremiumAI,
    setShowPremiumAI,
    today,
    PREMIUM_AI_COST,
    createdDay,
    accountStart,
    rangeFrom,
    rangeDays,
    periodLabel,
    metaQ,
    logsQ,
    healthQ,
    nowAnchor,
    notesQ,
    heatmapLogsQ,
    habitMeta,
    attachMeta,
    logs,
    healthLogs,
    notes,
    loading,
    byDate,
    streak,
    bestStreak,
    totalMonth,
    avgPercent,
    habitStats,
    insights,
    uzWeekdayNames,
    coachSummary,
    canGenerateCoachNote,
    scrollToAICard,
    handleAIAnalysisFlow,
    handleGenerateCoachNote,
    handlePremiumAI,
    confirmPremiumAI,
    premiumIsUpdate,
    heatmapByDate,
    heatmapData,
    categoryBalance,
    totalMetrics,
    dayLabels,
    weeklyData,
    weeklyComparison,
    trendData,
    card,
    getHeatColor,
    kpis,
    lv,
    initials,
    now,
    monthName,
  };
}

export type AnalyticsData = ReturnType<typeof useAnalyticsData>;
