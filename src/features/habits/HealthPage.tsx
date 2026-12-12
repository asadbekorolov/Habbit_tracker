import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { PageHeader } from "../../components/PageHeader";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Footprints, Moon, Droplets, Smartphone, Check, Loader2, RefreshCw,
  HeartPulse, Flame, Minus, ChevronDown, ChevronUp, SlidersHorizontal, AlertTriangle, RotateCcw,
} from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { healthSyncService, type HealthSyncResult } from "../../services/healthSyncService";
import {
  readAutoMetrics, requestScreenTimePermission, openHealthConnectInstall, openHealthConnectSettings,
} from "../../services/autoMetricsService";

import { getHealthLog, upsertHealthLog } from "../../services/db";
import { habitSyncQueue } from "../../services/habitSyncQueue";
import { useHabitsQuery, useDayLogsQuery, useHealthRangeQuery, queryKeys } from "../../hooks/queries";
import { motion, AnimatePresence } from "framer-motion";
import { useLang } from "../../store/LangContext";
import { addDays, isoWeekdayOf } from "../../utils/date";
import { DAYS_SHORT } from "../../utils/i18n";
import { getHabitCategory, getCategoryTheme } from "../../utils/categoryTheme";
import { Sheet, sheetBtn } from "../../components/Sheet";
import { useHaptics } from "../../hooks/useHaptics";
import { useProfile } from "../../store/UserContext";
import { useTashkentDay } from "../../hooks/useTashkentDay";
import { getManualMetrics, markManualMetrics, unmarkManualMetric, mergeHealthValues, healthCacheKey } from "../../utils/healthManual";
import { HEALTH_LIMITS, parseHealthInput, autoFillDecision, healthValueFor, type HealthMetric } from "../../utils/healthHabit";
import { friendlyError, isOfflineError } from "../../utils/friendlyError";

type Metric = HealthMetric;
type Values = Record<Metric, number | null>;

const EMPTY: Values = { steps: null, water_glasses: null, screen_time_hours: null, sleep_hours: null, calories: null, heart_rate: null };
const METRIC_KEYS = Object.keys(EMPTY) as Metric[];

// Raqamlar loyiha bo'ylab bir xil: minglar bo'sh joy bilan (10 000)
const fmtNum = (n: number) => Math.round(n).toLocaleString("en-US").replace(/,/g, " ");
/** 7.5 → "7.5", 8 → "8", 12500 → "12 500" */
const fmtVal = (n: number) => (Math.abs(n) >= 1000 ? fmtNum(n) : String(Math.round(n * 100) / 100));
const fmtHM = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

function readCache(key: string): Partial<Values> | null {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}
function writeCache(key: string, values: Values) {
  try { localStorage.setItem(key, JSON.stringify(values)); } catch { /* xotira to'la — qiymat holatda qoladi */ }
}
const fromRow = (row: any): Values => {
  const out = { ...EMPTY };
  for (const k of METRIC_KEYS) {
    const v = row?.[k];
    out[k] = typeof v === "number" && Number.isFinite(v) ? v : v != null && Number.isFinite(Number(v)) ? Number(v) : null;
  }
  return out;
};

export function HealthPage() {
  const profile = useProfile();
  const { t, lang } = useLang();
  const haptics = useHaptics();
  // Sahifa ochiq turganda yarim tun o'tsa — yangi kun (kechagi raqamlar bugunga yozilmasin)
  const { today } = useTashkentDay();
  const android = Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

  const METRICS = [
    {
      key: "steps" as Metric,
      label: t('health_steps_title'),
      icon: Footprints,
      color: "var(--color-emerald-500)", // urg'u rangiga ergashadi
      unit: t('health_steps_unit'),
      goal: 10000,
      max: 25000,
      step: 100,
      habitKeywords: ["qadam", "yurish", "walk", "steps"],
    },
    {
      key: "water_glasses" as Metric,
      label: t('health_water_balance'),
      icon: Droplets,
      color: "#06B6D4",
      unit: t('health_unit_l'),
      goal: 2.5,
      max: 5,
      step: 0.1,
      habitKeywords: ["suv", "water", "ichimlik"],
    },
    {
      key: "screen_time_hours" as Metric,
      label: t('health_screen_time'),
      icon: Smartphone,
      color: "#A855F7",
      unit: t('hours'),
      goal: 4,
      max: 12,
      step: 0.5,
      // "Kamroq yaxshi" ko'rsatkich: kun tugamaguncha "bajarildi" deb bo'lmaydi,
      // shuning uchun odatlarga avtomatik bog'lanmaydi
      habitKeywords: [],
    },
    {
      key: "sleep_hours" as Metric,
      label: t('auto_sleep'),
      icon: Moon,
      color: "#6366F1",
      unit: t('hours'),
      goal: 8,
      max: 12,
      step: 0.5,
      habitKeywords: ["uyqu", "uxlash", "sleep"],
    },
    {
      key: "calories" as Metric,
      label: t('health_calories'),
      icon: Flame,
      color: "#F59E0B",
      unit: t('health_kcal'),
      goal: 2500,
      max: 5000,
      step: 50,
      habitKeywords: [],
    },
    {
      key: "heart_rate" as Metric,
      label: t('health_heart_rate'),
      icon: HeartPulse,
      color: "#F43F5E",
      unit: t('health_unit_bpm'),
      goal: 72,
      max: 200,
      step: 1,
      habitKeywords: [],
    },
  ];

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [values, setValuesState] = useState<Values>(EMPTY);
  // Hodisa ishlovchilari har doim eng so'nggi qiymatni ko'rsin (yuklash
  // davomida bosilgan "+0.25 L" eski nusxa bilan bosib ketilmasin)
  const valuesRef = useRef<Values>(EMPTY);
  const [manualSet, setManualSet] = useState<Set<string>>(new Set());

  const [refreshing, setRefreshing] = useState(true);
  // Tahrir faqat ishonchli qiymat bor bo'lsa ochiq: server o'qildi yoki shu
  // kun uchun qurilmada nusxa bor. Aks holda 0 ustiga yozilgan qiymat
  // serverdagi haqiqiysini bosib ketardi.
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [sync, setSync] = useState<HealthSyncResult | null>(null);
  const [lastSynced, setLastSynced] = useState<Date | null>(null);
  const [autoFilling, setAutoFilling] = useState<string | null>(null);

  // ─── Yagona kesh (React Query) ──────────────────────────────────────
  const queryClient = useQueryClient();
  const { data: habitsData } = useHabitsQuery(profile.id);
  const { data: todayLogs } = useDayLogsQuery(profile.id, today);
  const { data: weeklyData } = useHealthRangeQuery(profile.id, addDays(today, -6), today);
  const weekly: any[] = weeklyData || [];
  const refreshWeekly = useCallback(
    () => queryClient.invalidateQueries({ queryKey: queryKeys.health(profile.id) }),
    [queryClient, profile.id],
  );

  // Ekran vaqti: ruxsat berilgan bo'lsa telefonning o'zidan (Kundalikdagi
  // karta bilan bitta so'rov) — qo'lda tahrirlanmaydi, ikki xil raqam chiqmaydi
  const autoKey = useMemo(() => ["autoMetrics", profile.id], [profile.id]);
  const liveQ = useQuery({
    queryKey: autoKey,
    queryFn: () => readAutoMetrics(),
    enabled: android,
    staleTime: 60_000,
    meta: { persist: false },
  });
  const screenAuto = !!liveQ.data?.screenGranted;

  const cacheKey = healthCacheKey(profile.id, today);
  const commit = useCallback((next: Values) => {
    valuesRef.current = next;
    setValuesState(next);
  }, []);

  const doneIds = useMemo(() => {
    const done = new Set<string>();
    for (const l of todayLogs || []) if (l.completed) done.add(l.habit_id);
    return done;
  }, [todayLogs]);

  // Ko'rsatkichga mos keladigan ijobiy odatlar (masalan "qadam" -> steps).
  const autoFillHabits = useMemo(() => {
    const matches: { habit: any; metric: typeof METRICS[0] }[] = [];
    for (const habit of (habitsData || []).filter((h: any) => h.type === "positive" && h.is_active)) {
      const nameLower = habit.name.toLowerCase();
      for (const metric of METRICS) {
        // Nom mos bo'lsa ham birlik mos kelmasa (masalan 20 daqiqalik
        // "Piyoda yurish" va qadamlar) — avtomatik to'ldirilmaydi
        if (metric.habitKeywords.some((kw) => nameLower.includes(kw)) && healthValueFor(metric.key, habit, 1) !== null) {
          matches.push({ habit, metric });
          break;
        }
      }
    }
    return matches;
    // METRICS har renderda qayta yaratiladi, lekin faqat tilga bog'liq.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [habitsData, lang]);
  const [activeMetric, setActiveMetric] = useState<Metric>("steps");

  const [editingMetric, setEditingMetric] = useState<Metric | null>(null);
  // Matn sifatida: "7,5" (vergul) va bo'sh maydon to'g'ri ishlansin
  const [tempValue, setTempVal] = useState("");
  const tempNum = () => {
    const n = Number(tempValue.replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  };

  const activeEditingMetricDef = editingMetric ? METRICS.find(m => m.key === editingMetric) : null;

  const openEditModal = (m: Metric) => {
    if (!ready) return;
    haptics.impactLight();
    setEditingMetric(m);
    const cur = valuesRef.current[m];
    setTempVal(cur == null ? "" : String(cur));
  };

  /** Qo'lda kiritilgan qiymat: holat + qurilma nusxasi + "qo'lda" belgisi */
  const applyManual = (metric: Metric, val: number) => {
    const next = { ...valuesRef.current, [metric]: val };
    commit(next);
    writeCache(cacheKey, next);
    markManualMetrics(profile.id, today, [metric]);
    setManualSet(getManualMetrics(profile.id, today));
  };

  /** Serverga yuborish; rad etilsa (oflayn emas) — qo'lda belgisi olinadi va qayta o'qiladi */
  const pushManual = async (metric: Metric, val: number, announce: boolean) => {
    try {
      await upsertHealthLog(profile.id, today, { [metric]: val });
      refreshWeekly();
      if (announce) toast.success(t('health_value_saved'));
    } catch (e) {
      if (isOfflineError(e)) {
        // Qurilmada saqlangan — keyingi ochilishda qayta yuboriladi (loadData)
        if (announce) toast.info(t('health_value_saved_offline'));
        return;
      }
      toast.error(friendlyError(e, t('health_save_error')));
      unmarkManualMetric(profile.id, today, metric);
      void loadData();
    }
  };

  const saveEditModal = () => {
    if (!editingMetric) return;
    const metric = editingMetric;
    const parsed = parseHealthInput(metric, tempValue);
    if (parsed.kind === "invalid") {
      const lim = HEALTH_LIMITS[metric];
      toast.error(t('health_err_range').replace('{min}', fmtVal(lim.min)).replace('{max}', fmtVal(lim.max)));
      return;
    }
    setEditingMetric(null);
    // Bo'sh maydon yoki o'zgarmagan qiymat — hech narsa yozilmaydi va
    // ko'rsatkich "qo'lda" deb belgilanmaydi (avtomatik sinxron to'xtab qolmasin)
    if (parsed.kind === "empty" || parsed.value === valuesRef.current[metric]) return;
    applyManual(metric, parsed.value);
    void pushManual(metric, parsed.value, true);
  };

  const resetToAuto = (metric: Metric) => {
    haptics.impactLight();
    unmarkManualMetric(profile.id, today, metric);
    setManualSet(getManualMetrics(profile.id, today));
    setEditingMetric(null);
    void loadData();
  };

  const handleQuickWaterAdd = (delta: number) => {
    if (!ready) return;
    haptics.impactLight();
    const current = valuesRef.current.water_glasses || 0;
    const nextVal = Math.min(HEALTH_LIMITS.water_glasses.max, Math.max(0, Math.round((current + delta) * 100) / 100));
    if (nextVal === valuesRef.current.water_glasses) return;
    applyManual("water_glasses", nextVal);
    void pushManual("water_glasses", nextVal, false);
  };

  const seqRef = useRef(0);
  const loadData = useCallback(async (opts: { announce?: boolean } = {}) => {
    const seq = ++seqRef.current;
    const stale = () => seq !== seqRef.current;
    setRefreshing(true);

    // 1. Qurilmadagi nusxa — darhol (sahifa bo'sh turmaydi). Nusxa yo'q —
    // yangi kun: kechagi raqamlar ekranda qolmasin.
    const cached = readCache(cacheKey);
    commit(cached ? fromRow(cached) : EMPTY);
    setManualSet(getManualMetrics(profile.id, today));
    if (cached) setReady(true);

    // 2. Health Connect (qadam va uyqu). Natija holati ko'rsatiladi:
    // ruxsat yo'q / o'rnatilmagan bo'lsa "sinxronlandi" deyilmaydi.
    const res = await healthSyncService.syncAndSave(profile.id).catch(() => null);
    if (stale()) return;
    setSync(res);
    if (res?.status === "ok") setLastSynced(new Date());

    // 3. Server qatori + kutish davomida kiritilgan qo'lda qiymatlar (ular ustun)
    try {
      const row = await getHealthLog(profile.id, today);
      if (stale()) return;
      const manual = getManualMetrics(profile.id, today);
      const { values: next, pending } = mergeHealthValues(fromRow(row), readCache(cacheKey) as any, manual);
      commit(next);
      writeCache(cacheKey, next);
      setManualSet(manual);
      setReady(true);
      setLoadError(false);
      refreshWeekly();
      // Internet yo'qligida saqlangan qo'lda kiritishlar — endi serverga
      const send = Object.fromEntries(Object.entries(pending).filter(([, v]) => v != null));
      if (Object.keys(send).length > 0) {
        upsertHealthLog(profile.id, today, send as any).then(refreshWeekly).catch(() => {});
      }
    } catch (e) {
      if (stale()) return;
      console.error("Failed to load health data:", e);
      setLoadError(true);
      // Keshdagi qiymatlar ko'rinib turadi, lekin foydalanuvchi bilsin
      if (opts.announce) toast.error(t('load_failed_title'), { description: t('load_failed_sub') });
    } finally {
      if (!stale()) setRefreshing(false);
    }
    // t — faqat matn; qayta yuklashga sabab emas
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.id, today, cacheKey, commit, refreshWeekly]);

  useEffect(() => {
    setReady(false);
    setLoadError(false);
    void loadData();

    // Sozlamalardan (ruxsat berib) qaytganda ham yangilansin
    const onFocus = () => {
      void loadData();
      queryClient.invalidateQueries({ queryKey: autoKey });
    };
    window.addEventListener('focus', onFocus);
    return () => {
      seqRef.current++; // javobi kelmagan yuklash yopilgan sahifaga yozmasin
      window.removeEventListener('focus', onFocus);
    };
  }, [loadData, queryClient, autoKey]);

  // Health Connect ruxsati: tizim oynasi; u ko'rsatilmasa (Android ikki rad
  // etishdan keyin ko'rsatmaydi) — Health Connect sozlamalari ochiladi
  const grantHealth = async () => {
    haptics.impactLight();
    const startedAt = Date.now();
    await healthSyncService.requestSleepAccess();
    const perms = await healthSyncService.permissions();
    if ((!perms.steps || !perms.sleep) && Date.now() - startedAt < 700) {
      toast.info(t('health_hc_settings_hint'));
      await openHealthConnectSettings();
    }
    void loadData();
  };

  function handleAutoFill(habit: any, metric: typeof METRICS[0]) {
    const decision = autoFillDecision(metric.key, habit, valuesRef.current[metric.key]);
    if (!decision) return;
    if (!decision.completed) {
      // Maqsadga yetmagan qiymat yozilmaydi: navbat "bajarilmadi" deb belgilardi
      toast.info(t('health_habit_not_reached').replace('{value}', fmtVal(decision.value)).replace('{target}', fmtVal(decision.target)));
      return;
    }
    setAutoFilling(habit.id);
    try {
      // Yagona yo'l — sinxronizatsiya navbati: kesh darhol yangilanadi,
      // header balansi server javobidan olinadi, oflaynda ham yo'qolmaydi.
      habitSyncQueue.enqueue({ habitId: habit.id, userId: profile.id, completed: true, value: decision.value, date: today });
      toast.success(t('hab_health_habit_marked'));
    } catch (e: any) {
      toast.error(t('hab_health_habit_save_error'));
      console.error(e);
    } finally {
      setAutoFilling(null);
    }
  }

  const activeMetricDef = METRICS.find((m) => m.key === activeMetric)!;

  // Ko'rsatiladigan qiymat: ekran vaqti ruxsat bo'lsa — jonli (telefon)
  const liveScreenHours = screenAuto && liveQ.data?.screenMinutes != null ? liveQ.data.screenMinutes / 60 : null;
  const shown = (m: Metric): number | null => (m === "screen_time_hours" && liveScreenHours != null ? liveScreenHours : values[m]);

  // So'nggi 7 kun (bugun — oxirgi ustun): so'rov ham aynan shu oraliqni oladi
  const weekDaysData = (() => {
    const logMap: Record<string, number | null> = {};
    for (const row of weekly) {
      if (row.log_date) logMap[row.log_date] = row[activeMetric] ?? null;
    }
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i - 6);
      const isToday = date === today;
      const value = Number(isToday ? shown(activeMetric) ?? logMap[date] ?? 0 : logMap[date] ?? 0) || 0;
      return { label: DAYS_SHORT[lang][isoWeekdayOf(date) % 7], value, date, isToday };
    });
  })();

  const formatHourMin = (hrsVal: number | null) => {
    if (hrsVal === null || hrsVal === undefined) return `-- ${t('hours')}`;
    const totalMinutes = Math.round(hrsVal * 60);
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return t('hab_hm_format').replace('{h}', String(h)).replace('{m}', String(m));
  };

  const stepsVal = values.steps || 0;
  const stepsPct = Math.min(100, Math.round((stepsVal / 10000) * 100));

  const waterVal = values.water_glasses || 0;
  const waterPct = Math.min(100, Math.round((waterVal / 2.5) * 100));

  const screenShown = shown("screen_time_hours");
  const screenVal = screenShown || 0;
  const screenPct = Math.min(100, Math.round((screenVal / 4) * 100));

  // Health Connect holati (faqat Android ilovasida ma'noli)
  const hcNotice: { text: string; action?: { label: string; run: () => void } } | null = (() => {
    if (!sync) return null;
    if (sync.status === "web") return { text: t('health_web_hint') };
    if (sync.status === "unavailable") return { text: t('health_hc_missing'), action: { label: t('health_hc_install'), run: () => { void openHealthConnectInstall(); } } };
    if (sync.status === "denied") return { text: t('health_hc_denied'), action: { label: t('health_hc_grant'), run: () => { void grantHealth(); } } };
    if (sync.status === "error") return { text: t('health_hc_error'), action: { label: t('retry'), run: () => { void loadData({ announce: true }); } } };
    if (!sync.stepsGranted) return { text: t('health_hc_no_steps'), action: { label: t('health_hc_grant'), run: () => { void grantHealth(); } } };
    if (!sync.sleepGranted) return { text: t('health_hc_no_sleep'), action: { label: t('health_hc_grant'), run: () => { void grantHealth(); } } };
    return null;
  })();
  const canResetToAuto = (m: Metric) =>
    manualSet.has(m) && sync?.status === "ok" && ((m === "steps" && sync.stepsGranted) || (m === "sleep_hours" && sync.sleepGranted));
  const manualBadge = (m: Metric) =>
    canResetToAuto(m) ? (
      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border border-white/10" style={{ color: "var(--muted-foreground)" }}>
        {t('health_manual_badge')}
      </span>
    ) : null;

  const cardBtn = "card-surface text-left w-full relative overflow-hidden group hover:border-slate-700/80 transition-all cursor-pointer active:scale-[0.99] disabled:opacity-60 disabled:cursor-default";
  const chip = "min-h-11 px-3.5 rounded-xl bg-slate-800/60 border border-slate-700/60 text-xs font-bold text-slate-300 active:scale-95 transition-all cursor-pointer";

  return (
    <div className="max-w-2xl flex flex-col gap-5 pb-36">
      {/* Header Bar */}
      <PageHeader
        title={t('health_page_title')}
        subtitle={t('health_page_sub')}
        actions={
        <button
          type="button"
          onClick={() => loadData({ announce: true })}
          disabled={refreshing}
          aria-label={t('health_sync_aria')}
          aria-busy={refreshing}
          className="w-11 h-11 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-300 hover:text-emerald-400 transition-all cursor-pointer shadow-sm"
        >
          <RefreshCw className={`w-4 h-4 stroke-[2] ${refreshing ? "animate-spin" : ""}`} />
        </button>
        }
      />

      {lastSynced && sync?.status === "ok" && (
        <div className="flex justify-center -mt-2">
          <span className="text-[10px] font-bold bg-emerald-950/60 text-emerald-400 px-3 py-1 rounded-full flex items-center gap-1.5 border border-emerald-500/20 shadow-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            {t('health_synced_at')} · <span className="font-mono">{fmtHM(lastSynced)}</span>
          </span>
        </div>
      )}

      {/* Yuklab bo'lmadi va qurilmada nusxa yo'q — nollar o'rniga xato */}
      {loadError && !ready && (
        <div role="alert" className="card-surface p-4 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 shrink-0" style={{ color: "var(--coral-red)" }} />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold" style={{ color: "var(--foreground)" }}>{t('load_failed_title')}</p>
            <p className="text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>{t('load_failed_sub')}</p>
          </div>
          <button type="button" onClick={() => loadData({ announce: true })} disabled={refreshing}
            className="min-h-11 px-3.5 rounded-xl bg-white/5 text-xs font-bold shrink-0 cursor-pointer" style={{ color: "var(--foreground)" }}>
            {t('retry')}
          </button>
        </div>
      )}

      {/* Health Connect holati: ruxsat yo'q / o'rnatilmagan / veb */}
      {hcNotice && (
        <div role="status" className="card-surface p-4 flex items-center gap-3">
          {hcNotice.action
            ? <AlertTriangle className="w-5 h-5 shrink-0 text-amber-400" />
            : <Smartphone className="w-5 h-5 shrink-0" style={{ color: "var(--muted-foreground)" }} />}
          <p className="flex-1 min-w-0 text-[11px] leading-snug" style={{ color: "var(--foreground)" }}>{hcNotice.text}</p>
          {hcNotice.action && (
            <button type="button" onClick={hcNotice.action.run}
              className="min-h-11 px-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold shrink-0 cursor-pointer">
              {hcNotice.action.label}
            </button>
          )}
        </div>
      )}

      {/* Primary Health Trio (Steps, Water Balance, Screen Time) */}
      <div className="space-y-3.5">
        {/* Card 1: Steps (Qadamlar) */}
        <button type="button" onClick={() => openEditModal("steps")} disabled={!ready} className={`${cardBtn} p-5 space-y-3`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                <Footprints className="w-5 h-5 stroke-[2.2]" />
              </div>
              <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                {t('health_steps_title')}
              </span>
              {manualBadge("steps")}
            </div>

            <span className="font-mono text-xs font-bold text-emerald-400 bg-emerald-950/50 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
              {stepsPct}%
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono text-white tracking-tight">
              {values.steps == null ? "--" : fmtNum(stepsVal)}
            </span>
            <span className="text-xs text-slate-400">
              {t('health_steps_goal')}
            </span>
          </div>

          <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={stepsPct} aria-label={t('health_steps_title')}
            className="h-2 w-full rounded-full bg-slate-800 overflow-hidden relative">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${stepsPct}%` }}
              transition={{ duration: 0.6, ease: "easeOut" }}
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 shadow-[0_0_12px_rgb(var(--brand-rgb)/0.4)]"
            />
          </div>
        </button>

        {/* 2-Column Split: Water Balance & Screen Time */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Card 2: Water Balance */}
          <div className="card-surface p-5 flex flex-col justify-between space-y-3 relative overflow-hidden group transition-all">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0">
                <Droplets className="w-4 h-4 stroke-[2.2]" />
              </div>
              <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                {t('health_water_balance')}
              </span>
            </div>

            {/* Qiymatni bosib aniq kiritish (xato bosilgan bo'lsa tuzatish) */}
            <button type="button" onClick={() => openEditModal("water_glasses")} disabled={!ready}
              aria-label={`${t('health_water_balance')}: ${t('health_edit_value')}`}
              className="text-left w-full min-h-11 cursor-pointer disabled:opacity-60 disabled:cursor-default">
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-bold font-mono text-white tracking-tight">
                  {waterVal.toFixed(Math.round(waterVal * 100) % 10 === 0 ? 1 : 2)}
                </span>
                <span className="text-xs text-slate-400">
                  / <span className="font-mono">2.5</span> {t('health_unit_l')}
                </span>
              </div>
              <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={waterPct} aria-label={t('health_water_balance')}
                className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden mt-2">
                <div
                  style={{ width: `${waterPct}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-400 shadow-[0_0_10px_rgba(6,182,212,0.4)] transition-all duration-300"
                />
              </div>
            </button>

            {/* Quick Water Increment Buttons */}
            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => handleQuickWaterAdd(-0.25)}
                disabled={!ready || waterVal <= 0}
                aria-label={t('health_decrease_aria')}
                className="w-11 h-11 shrink-0 flex items-center justify-center rounded-xl bg-slate-800/60 border border-slate-700/50 text-slate-300 hover:text-white active:scale-95 transition-all cursor-pointer disabled:opacity-50"
              >
                <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
              </button>
              <button
                type="button"
                onClick={() => handleQuickWaterAdd(0.25)}
                disabled={!ready}
                className="flex-1 min-h-11 px-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-400 text-xs font-bold active:scale-95 transition-all cursor-pointer text-center disabled:opacity-50"
              >
                <span className="font-mono">+0.25</span> {t('health_unit_l')}
              </button>
              <button
                type="button"
                onClick={() => handleQuickWaterAdd(0.5)}
                disabled={!ready}
                className="flex-1 min-h-11 px-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-400 text-xs font-bold active:scale-95 transition-all cursor-pointer text-center disabled:opacity-50"
              >
                <span className="font-mono">+0.5</span> {t('health_unit_l')}
              </button>
            </div>
          </div>

          {/* Card 3: Screen Time — ruxsat bo'lsa avtomatik (faqat o'qish), aks holda qo'lda */}
          <div className="card-surface p-5 flex flex-col justify-between space-y-3 relative overflow-hidden group transition-all">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4 stroke-[2.2]" />
              </div>
              <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                {t('health_screen_time')}
              </span>
            </div>

            {(() => {
              const body = (
                <>
                  <div className="flex items-baseline gap-1.5">
                    {screenShown != null ? (
                      <span className="text-2xl font-bold font-mono text-white tracking-tight">
                        {formatHourMin(screenVal)}
                      </span>
                    ) : (
                      <span className="text-sm font-semibold text-slate-400">
                        {screenAuto ? "--" : t('health_screen_not_entered')}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {t('health_screen_limit')}
                  </p>
                  <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={screenPct} aria-label={t('health_screen_time')}
                    className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden mt-2">
                    <div
                      style={{ width: `${screenPct}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-purple-500 to-indigo-400 shadow-[0_0_10px_rgba(168,85,247,0.4)] transition-all duration-300"
                    />
                  </div>
                </>
              );
              return screenAuto ? <div>{body}</div> : (
                <button type="button" onClick={() => openEditModal("screen_time_hours")} disabled={!ready}
                  className="text-left w-full min-h-11 cursor-pointer disabled:opacity-60 disabled:cursor-default">
                  {body}
                </button>
              );
            })()}

            {screenAuto ? (
              <p className="text-[10px] text-slate-500 font-medium pt-1">{t('health_screen_auto_hint')}</p>
            ) : android ? (
              <button type="button"
                onClick={() => { haptics.impactLight(); void requestScreenTimePermission(); }}
                className="min-h-11 px-3 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-300 text-xs font-bold active:scale-95 transition-all cursor-pointer">
                {t('health_screen_connect')}
              </button>
            ) : (
              <p className="text-[10px] text-slate-500 font-medium pt-1">{t('health_screen_manual_hint')}</p>
            )}
          </div>
        </div>
      </div>

      {/* Progressive Disclosure Toggle for Advanced Sensors */}
      <div className="pt-1">
        <button
          type="button"
          aria-expanded={showAdvanced}
          onClick={() => {
            haptics.impactLight();
            setShowAdvanced(!showAdvanced);
          }}
          className="w-full flex items-center justify-between p-4 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-slate-700/80 text-xs font-bold text-slate-300 transition-all cursor-pointer shadow-md"
        >
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-4 h-4 text-emerald-400 stroke-[2.2]" />
            <span>{t('health_more_metrics')}</span>
          </div>
          {showAdvanced ? (
            <ChevronUp className="w-4 h-4 text-slate-400 stroke-[2]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 stroke-[2]" />
          )}
        </button>
      </div>

      {/* Advanced Metrics Drawer (Sleep, Calories, Heart Rate / BPM) */}
      <AnimatePresence>
        {showAdvanced && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 overflow-hidden"
          >
            {/* Sleep Card */}
            <button type="button" onClick={() => openEditModal("sleep_hours")} disabled={!ready} className={`${cardBtn} p-4 space-y-2.5`}>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
                  <Moon className="w-4 h-4 stroke-[2.2]" />
                </div>
                <span className="text-xs font-bold text-slate-200">{t('auto_sleep')}</span>
                {manualBadge("sleep_hours")}
              </div>
              <div>
                <span className="text-lg font-bold text-white">
                  {values.sleep_hours != null ? formatHourMin(values.sleep_hours) : `-- ${t('hours')}`}
                </span>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {t('health_sleep_goal')}
                </p>
              </div>
            </button>

            {/* Calories Card */}
            <button type="button" onClick={() => openEditModal("calories")} disabled={!ready} className={`${cardBtn} p-4 space-y-2.5`}>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                  <Flame className="w-4 h-4 stroke-[2.2]" />
                </div>
                <span className="text-xs font-bold text-slate-200">{t('health_calories')}</span>
              </div>
              <div>
                <span className="text-lg font-bold text-white">
                  <span className="font-mono">{values.calories != null ? fmtNum(values.calories) : "--"}</span> {t('health_kcal')}
                </span>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {t('health_calories_goal')}
                </p>
              </div>
            </button>

            {/* Heart Rate / BPM Card */}
            <button type="button" onClick={() => openEditModal("heart_rate")} disabled={!ready} className={`${cardBtn} p-4 space-y-2.5`}>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                  <HeartPulse className="w-4 h-4 stroke-[2.2]" />
                </div>
                <span className="text-xs font-bold text-slate-200">{t('health_heart_rate')}</span>
              </div>
              <div>
                <span className="text-lg font-bold text-white">
                  <span className="font-mono">{values.heart_rate != null ? values.heart_rate : "--"}</span>
                  <span className="text-xs font-semibold text-slate-400 ml-1">{t('health_unit_bpm')}</span>
                </span>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {t('health_heart_norm')}
                </p>
              </div>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Weekly Visual Chart */}
      <div className="card-surface p-5 space-y-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {METRICS.map((m) => (
            <button
              key={m.key}
              type="button"
              aria-pressed={activeMetric === m.key}
              onClick={() => setActiveMetric(m.key)}
              className={`flex items-center gap-1.5 px-3.5 min-h-11 rounded-xl text-[10px] font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                activeMetric === m.key
                  ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-400"
                  : "bg-slate-800/40 border border-slate-800/60 text-slate-400 hover:text-white"
              }`}
            >
              <m.icon className="w-3.5 h-3.5 stroke-[2]" /> {m.label}
            </button>
          ))}
        </div>

        <div role="img"
          aria-label={`${t('health_chart_aria').replace('{metric}', activeMetricDef.label)}: ${weekDaysData.map((d) => `${d.label} ${fmtVal(d.value)}`).join(", ")} ${activeMetricDef.unit}`}
          className="h-36 flex items-end justify-between gap-2 pt-4 pb-1 px-2">
          {weekDaysData.map((day) => {
            const maxGoal = activeMetricDef.goal || 10000;
            const heightPercent = day.value > 0 ? Math.min(100, Math.max(8, Math.round((day.value / maxGoal) * 100))) : 0;

            return (
              <div key={day.date} aria-hidden="true" className="flex-1 flex flex-col items-center h-full justify-end group">
                {day.value > 0 ? (
                  <span className="text-[10px] text-emerald-400 font-mono mb-1 font-bold">
                    {activeMetric === 'steps' || activeMetric === 'calories'
                      ? (day.value > 999 ? `${(day.value / 1000).toFixed(1)}${t('health_unit_k')}` : Math.round(day.value))
                      : (day.value % 1 === 0 ? day.value : day.value.toFixed(1))}
                  </span>
                ) : (
                  <span className="text-[10px] mb-1 font-mono invisible">0</span>
                )}

                <div className="w-full max-w-[20px] bg-slate-800/80 rounded-full flex items-end overflow-hidden h-24">
                  <div
                    style={{ height: `${heightPercent}%` }}
                    className={`w-full rounded-full transition-all duration-500 ${
                      day.isToday
                        ? 'bg-gradient-to-t from-emerald-500 to-teal-400 shadow-sm shadow-emerald-500/50'
                        : 'bg-slate-700'
                    }`}
                  />
                </div>

                <span className={`text-[11px] mt-2 font-medium ${day.isToday ? 'text-emerald-400 font-bold' : 'text-slate-500'}`}>
                  {day.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Auto-fill Habits Section */}
      {autoFillHabits.length > 0 && (
        <div className="card-surface p-5 flex flex-col gap-4">
          <div>
            <p className="text-xs font-bold text-white uppercase tracking-wider">{t('health_auto_habits')}</p>
            <p className="text-[11px] mt-0.5 text-slate-400 font-medium">
              {t('health_auto_habits_sub')}
            </p>
          </div>
          {autoFillHabits.map(({ habit, metric }) => {
            const raw = values[metric.key];
            const val = raw != null && raw > 0 ? raw : null;
            const isDone = doneIds.has(habit.id);
            const isAutoFilling = autoFilling === habit.id;
            const cat = getHabitCategory(habit.name, habit.emoji);
            const theme = getCategoryTheme(cat);

            return (
              <div
                key={habit.id}
                className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800/80"
              >
                <div
                  className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-lg relative overflow-hidden"
                  style={{
                    background: theme.gradient,
                    border: `1px solid ${theme.border}`,
                    boxShadow: theme.shadow
                  }}
                >
                  <theme.icon size={18} color={theme.color} strokeWidth={2.5} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-white truncate">{habit.name}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                    {metric.label}: {val !== null ? <><span className="font-mono">{fmtVal(val)}</span> {metric.unit}</> : t('hab_not_entered')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleAutoFill(habit, metric)}
                  disabled={isDone || val === null || isAutoFilling}
                  className="flex items-center gap-1.5 px-3 min-h-11 rounded-xl text-[11px] font-bold shrink-0 transition-all border cursor-pointer disabled:cursor-default"
                  style={{
                    background: isDone ? "rgb(var(--brand-rgb)/0.15)" : val === null ? "rgba(255,255,255,0.05)" : `color-mix(in srgb, ${metric.color} 13%, transparent)`,
                    color: isDone ? "var(--brand)" : val === null ? "var(--muted-foreground)" : metric.color,
                    borderColor: isDone ? "rgb(var(--brand-rgb)/0.3)" : "transparent",
                    opacity: isAutoFilling ? 0.6 : 1,
                  }}
                >
                  {isAutoFilling ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      {isDone ? t('done') : t('health_mark_habit')}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Metric Modal */}
      <Sheet
        open={!!(editingMetric && activeEditingMetricDef)}
        onClose={() => setEditingMetric(null)}
        title={activeEditingMetricDef?.label}
        description={t('health_edit_value')}
        tone="neutral"
        icon={activeEditingMetricDef ? <activeEditingMetricDef.icon className="w-5 h-5" style={{ color: activeEditingMetricDef.color }} /> : undefined}
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setEditingMetric(null)} className={sheetBtn.secondary}>
              {t('cancel')}
            </button>
            <button type="button" onClick={saveEditModal} className={sheetBtn.primary}>
              {t('save')}
            </button>
          </div>
        }
      >
        {activeEditingMetricDef && (
          <div className="space-y-6 pt-2">
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-baseline gap-2">
                <input
                  type="text"
                  inputMode={HEALTH_LIMITS[activeEditingMetricDef.key].integer ? "numeric" : "decimal"}
                  autoComplete="off"
                  maxLength={8}
                  value={tempValue}
                  placeholder={activeEditingMetricDef.key === 'heart_rate' ? t('health_example_ph') : "0"}
                  onChange={(e) => setTempVal(e.target.value.replace(/[^0-9.,]/g, ""))}
                  onKeyDown={(e) => { if (e.key === "Enter") saveEditModal(); }}
                  aria-label={activeEditingMetricDef.label}
                  className="bg-transparent border-none outline-none text-4xl font-bold text-white text-center w-48 font-mono placeholder:text-slate-600"
                />
                <span className="text-sm font-bold text-slate-400">{activeEditingMetricDef.unit}</span>
              </div>
              <div className="h-1 w-16 rounded-full bg-emerald-500/30" />
            </div>

            <div className="space-y-3">
              <input
                type="range"
                min={0}
                max={activeEditingMetricDef.max}
                step={activeEditingMetricDef.step}
                value={Math.min(activeEditingMetricDef.max, tempNum())}
                onChange={(e) => setTempVal(e.target.value)}
                aria-label={activeEditingMetricDef.label}
                className="w-full accent-emerald-500 h-11 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] font-bold text-slate-400 uppercase">
                <span><span className="font-mono">0</span> {activeEditingMetricDef.unit}</span>
                <span>{t('health_max')} <span className="font-mono">{fmtVal(activeEditingMetricDef.max)}</span> {activeEditingMetricDef.unit}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 justify-center">
              {activeEditingMetricDef.key === 'heart_rate' && [65, 72, 80, 90].map(v => (
                <button key={v} type="button" onClick={() => setTempVal(String(v))} className={chip}>
                  <span className="font-mono">{v}</span> {t('health_unit_bpm')}
                </button>
              ))}
              {activeEditingMetricDef.key === 'water_glasses' && [0.25, 0.5, 1].map(v => (
                <button key={v} type="button" onClick={() => setTempVal(String(Math.round((tempNum() + v) * 100) / 100))} className={chip}>
                  <span className="font-mono">+{v >= 1 ? v : v * 1000}</span> {v >= 1 ? t('health_unit_l') : t('health_unit_ml')}
                </button>
              ))}
              {activeEditingMetricDef.key === 'steps' && [500, 1000, 5000].map(v => (
                <button key={v} type="button" onClick={() => setTempVal(String(Math.round(tempNum() + v)))} className={`${chip} font-mono`}>
                  +{fmtNum(v)}
                </button>
              ))}
              {activeEditingMetricDef.key === 'sleep_hours' && [0.5, 1, 7.5].map(v => (
                <button key={v} type="button" onClick={() => setTempVal(String(v === 7.5 ? 7.5 : Math.round((tempNum() + v) * 10) / 10))} className={chip}>
                  {v === 7.5 ? t('health_sleep_ph') : v === 1 ? t('hab_plus_1h') : t('hab_plus_30m')}
                </button>
              ))}
              {activeEditingMetricDef.key === 'calories' && [100, 250, 500].map(v => (
                <button key={v} type="button" onClick={() => setTempVal(String(Math.round(tempNum() + v)))} className={chip}>
                  <span className="font-mono">+{v}</span> {t('health_kcal')}
                </button>
              ))}
            </div>

            {/* Qo'lda kiritilgan qadam/uyqu: yana Health Connect'dan yangilansin */}
            {canResetToAuto(activeEditingMetricDef.key) && (
              <button type="button" onClick={() => resetToAuto(activeEditingMetricDef.key)}
                className="w-full min-h-11 rounded-xl border border-white/10 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                style={{ color: "var(--muted-foreground)" }}>
                <RotateCcw className="w-3.5 h-3.5" /> {t('health_reset_auto')}
              </button>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}
