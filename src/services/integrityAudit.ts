// Halollik auditi (Integrity & Screen-Time Audit) — qurilma tomoni.
//
//  1. Har bosish (odat holati o'zgarishi) navbatga tushgan zahoti jurnalga
//     yoziladi: recordTap() — habitSyncQueue.onEnqueue. Shuning uchun oflayn
//     navbat belgilarni keyin birdaniga yuborsa ham "yoppasiga belgilash"
//     noto'g'ri chiqmaydi: vaqt — bosilgan payt.
//  2. runIntegrityAudit(): jurnal + ekran vaqti (Android, ilovalar va soatlar
//     kesimida) + loglar va sabablar -> qoidalar (utils/integrityRules.ts) ->
//     yangi flaglar serverga (report_audit_flags, 061) -> 7 kunlik flaglar va
//     Halollik indeksi.
//  Vebda va iOS da ekran vaqti yo'q: faqat bosish qoidalari ishlaydi.
import { supabase } from './supabase';
import { getHabits, getLogsBetween, getRecentFailReasons } from './db';
import { isScreenTimeGranted, readDailyAppUsage, requestScreenTimePermission } from './autoMetricsService';
import { Capacitor } from '@capacitor/core';
import { readJournal } from './tapJournal';
import { addDays, getTashkentToday } from '../utils/date';
import {
  detectBursts,
  detectDistractionConflicts,
  detectLateNightDumps,
  detectScreenTimeExcuses,
  displayAppName,
  distractionTotal,
  integrityScore,
  isIntegrityWarning,
  scoredFlagCount,
  FLAG_KINDS,
  type AppUsage,
  type AuditFlag,
  type FlagKind,
  type HabitInfo,
  type TapEntry,
} from '../utils/integrityRules';

export type { AuditFlag, FlagKind, TapEntry } from '../utils/integrityRules';
export { recordTap, readJournal } from './tapJournal';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Ekran vaqti o'qiladigan kunlar (bugun, kecha, o'tgan kun) */
const USAGE_DAYS = 3;

const reportedKey = (uid: string) => `idrok_audit_reported_${uid}`;
const cacheKey = (uid: string) => `idrok_integrity_cache_${uid}`;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* to'lgan — e'tiborsiz */ }
}

// ─── Natija ─────────────────────────────────────────────────────────────
export interface UsageDaySummary {
  date: string;
  /** Eng ko'p vaqt olgan ilovalar (hammasi) */
  topApps: { name: string; minutes: number; distraction: boolean }[];
  /** Chalg'ituvchi ilovalar jami (daqiqa) */
  distractionMinutes: number;
}

export interface IntegrityState {
  /** Android ilovasi (ekran vaqti mumkin) */
  supported: boolean;
  granted: boolean;
  /** 0..100 yoki ma'lumot yo'q — null */
  score: number | null;
  /** Oxirgi 7 kun, yangisi birinchi */
  flags: AuditFlag[];
  counts: Record<FlagKind, number>;
  warning: boolean;
  /** Bugun, kecha va o'tgan kun (ruxsat bo'lsa) */
  usage: UsageDaySummary[];
  checkedAt: string | null;
}

const emptyCounts = (): Record<FlagKind, number> =>
  Object.fromEntries(FLAG_KINDS.map((k) => [k, 0])) as Record<FlagKind, number>;

export const EMPTY_INTEGRITY: IntegrityState = {
  supported: false, granted: false, score: null, flags: [], counts: emptyCounts(), warning: false, usage: [], checkedAt: null,
};

export function readCachedIntegrity(userId: string): IntegrityState {
  const c = readJson<IntegrityState | null>(cacheKey(userId), null);
  return c && Array.isArray(c.flags) ? { ...EMPTY_INTEGRITY, ...c, counts: { ...emptyCounts(), ...c.counts } } : EMPTY_INTEGRITY;
}

function summarizeUsage(date: string, apps: AppUsage[]): UsageDaySummary {
  const own = 'com.idrok.app';
  const list = apps
    .filter((a) => a.packageName !== own)
    .map((a) => ({ name: displayAppName(a), minutes: a.totalMinutes, distraction: distractionTotal([a]).minutes > 0 }))
    .sort((x, y) => y.minutes - x.minutes);
  return { date, topApps: list.slice(0, 5), distractionMinutes: distractionTotal(apps).minutes };
}

async function fetchServerFlags(userId: string, from: string): Promise<AuditFlag[]> {
  const { data, error } = await supabase
    .from('habit_audit_flags')
    .select('kind, flag_date, habit_id, dedupe_key, details')
    .eq('user_id', userId)
    .gte('flag_date', from)
    .order('flag_date', { ascending: false })
    .limit(200);
  if (error || !data) return [];
  return (data as any[]).map((r) => ({
    kind: r.kind as FlagKind,
    date: r.flag_date as string,
    habitId: (r.habit_id as string | null) ?? null,
    key: r.dedupe_key as string,
    details: (r.details ?? {}) as AuditFlag['details'],
  }));
}

/** Serverga ketadigan tafsilot: faqat raqamlar va vaqt (matnsiz) */
function serverDetails(d: AuditFlag['details']): AuditFlag['details'] {
  const out: AuditFlag['details'] = {};
  for (const k of ['count', 'seconds', 'minutes', 'at', 'hour'] as const) {
    if (d?.[k] !== undefined) (out as any)[k] = d[k];
  }
  if (Array.isArray(d?.habits)) out.habits = d.habits; // odat id'lari (nom emas)
  return out;
}

/** Yangi flaglarni serverga yuboradi; yuborilganlari eslab qolinadi */
async function reportFlags(userId: string, flags: AuditFlag[], minDate: string): Promise<void> {
  const reported = new Set(readJson<string[]>(reportedKey(userId), []));
  const fresh = flags.filter((f) => f.date >= minDate && !reported.has(f.key));
  for (let i = 0; i < fresh.length; i += 50) {
    const chunk = fresh.slice(i, i + 50);
    const { error } = await supabase.rpc('report_audit_flags', {
      // Serverga faqat sonlar: ilova nomlari, odat nomlari va sabablar
      // qurilmada qoladi (ekran vaqti ro'yxati serverga chiqmaydi)
      p_flags: chunk.map((f) => ({ kind: f.kind, date: f.date, habit_id: f.habitId, key: f.key, details: serverDetails(f.details) })),
    });
    if (error) return; // keyingi safar qayta urinadi
    for (const f of chunk) reported.add(f.key);
  }
  writeJson(reportedKey(userId), [...reported].slice(-500));
}

/** Auditni ishga tushiradi va natijani keshlaydi. Xatolar yutiladi. */
export async function runIntegrityAudit(userId: string): Promise<IntegrityState> {
  if (!userId || userId === 'user-1') return EMPTY_INTEGRITY;
  const today = getTashkentToday();
  const from = addDays(today, -6);
  const fromMs = Date.parse(`${from}T00:00:00+05:00`);

  const supported = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  const granted = supported ? await isScreenTimeGranted() : false;

  const taps = readJournal(userId).filter((t) => t.at >= fromMs);

  const usageDates = Array.from({ length: USAGE_DAYS }, (_, i) => addDays(today, -i));
  const usageByDay: Record<string, AppUsage[] | undefined> = {};
  if (granted) {
    const rows = await Promise.all(usageDates.map((d) => readDailyAppUsage(d)));
    usageDates.forEach((d, i) => { if (rows[i]) usageByDay[d] = rows[i]!; });
  }

  const [habitsRaw, logs, failRows] = await Promise.all([
    getHabits(userId).catch(() => [] as any[]),
    getLogsBetween(userId, from, today).catch(() => []),
    getRecentFailReasons(userId, from).catch(() => []),
  ]);
  const habits: HabitInfo[] = (habitsRaw as any[]).map((h) => ({
    id: h.id, name: h.name, type: h.type === 'negative' ? 'negative' : 'positive', days_of_week: h.days_of_week ?? null, created_at: h.created_at ?? null,
  }));
  const habitsById = new Map(habits.map((h) => [h.id, h]));

  const statusMap = new Map<string, 'done' | 'fail'>();
  for (const l of logs) statusMap.set(`${l.habit_id}|${l.log_date}`, l.completed ? 'done' : 'fail');
  const reasonMap = new Map<string, string>();
  for (const r of failRows) if (r.fail_reason) reasonMap.set(`${r.habit_id}|${r.log_date}`, r.fail_reason);

  const local: AuditFlag[] = [
    ...detectBursts(taps),
    ...detectLateNightDumps(taps),
    ...detectDistractionConflicts(taps, usageByDay, habitsById),
    ...usageDates.flatMap((d) =>
      usageByDay[d]
        ? detectScreenTimeExcuses({
            date: d,
            today,
            usage: usageByDay[d]!,
            habits,
            statusOf: (id) => statusMap.get(`${id}|${d}`) ?? 'none',
            reasonOf: (id) => reasonMap.get(`${id}|${d}`),
          })
        : [],
    ),
  ].filter((f) => f.date >= from);

  await reportFlags(userId, local, addDays(today, -7)).catch(() => {});
  const server = await fetchServerFlags(userId, from);

  const byKey = new Map<string, AuditFlag>();
  // Qurilmadagi (to'liq tafsilotli) nusxa ustun; serverdagisi — boshqa qurilmadan kelganlari uchun
  for (const f of [...local, ...server]) if (!byKey.has(f.key)) byKey.set(f.key, f);
  const flags = [...byKey.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  const counts = emptyCounts();
  for (const f of flags) counts[f.kind]++;
  const doneMarks = logs.filter((l) => l.completed).length;
  const score = integrityScore({ doneMarks, flags });

  const state: IntegrityState = {
    supported,
    granted,
    score,
    flags,
    counts,
    warning: isIntegrityWarning(score, scoredFlagCount(flags)),
    usage: usageDates.filter((d) => usageByDay[d]).map((d) => summarizeUsage(d, usageByDay[d]!)),
    checkedAt: new Date().toISOString(),
  };
  writeJson(cacheKey(userId), state);
  return state;
}

export async function requestUsagePermission(): Promise<void> {
  await requestScreenTimePermission();
}
