// Avtomatik uyqu (Health Connect) va ekran vaqti (IdrokScreenTimePlugin, UsageStatsManager).
// Ilova ochilganda / fondan qaytganda / fonga o'tganda health_logs ga yoziladi;
// kecha uchun ekran vaqti bir marta yakuniy qiymat bilan yopiladi ("kun oxiri").
import { Capacitor, registerPlugin } from '@capacitor/core';
import { upsertHealthLog } from './db';
import { healthSyncService } from './healthSyncService';
import { addDays, getTashkentToday } from '../utils/date';
import { minutesToHours, tashkentDayStartMs } from '../utils/autoMetrics';
import { getManualMetrics, unmarkManualMetric, withoutManual } from '../utils/healthManual';

interface ScreenTimeResult { granted: boolean; minutes: number }
export interface NativeAppUsage {
  packageName: string;
  appName: string;
  totalMinutes: number;
  isGame: boolean;
  /** startMs dan boshlab soatlar bo'yicha daqiqalar */
  hourlyBreakdown: number[];
}
interface IdrokScreenTimePlugin {
  getTodayScreenTime(options?: { startMs?: number }): Promise<ScreenTimeResult>;
  getScreenTime(options: { startMs: number; endMs: number }): Promise<ScreenTimeResult>;
  getDailyAppUsage(options: { startMs: number; endMs?: number; limit?: number }): Promise<{ granted: boolean; apps: NativeAppUsage[] }>;
  isGranted(): Promise<{ granted: boolean }>;
  requestPermission(): Promise<{ granted: boolean }>;
  openHealthConnectInstall(): Promise<void>;
  openNotificationSettings(): Promise<void>;
}

const ScreenTime = registerPlugin<IdrokScreenTimePlugin>('IdrokScreenTime');

/**
 * Uyqu manbasi holati (Health Connect):
 *  - unavailable — Health Connect o'rnatilmagan yoki yangilanishi kerak;
 *  - denied      — IDROK'ga uyquni o'qish ruxsati berilmagan;
 *  - nodata      — ruxsat bor, lekin o'tgan tun uchun hech kim uyqu yozmagan
 *                  (Samsung Health → Health Connect sinxronlashi o'chiq);
 *  - ok          — o'qildi.
 */
export type SleepStatus = 'unavailable' | 'denied' | 'nodata' | 'ok';

export interface AutoMetrics {
  /** Android ilovasi (vebda — yo'q) */
  supported: boolean;
  screenGranted: boolean;
  screenMinutes: number | null;
  sleepStatus: SleepStatus;
  sleepGranted: boolean;
  sleepMinutes: number | null;
}

const EMPTY: AutoMetrics = {
  supported: false, screenGranted: false, screenMinutes: null, sleepStatus: 'unavailable', sleepGranted: false, sleepMinutes: null,
};

/** Uyqu: Health Connect bormi → ruxsat → o'tgan tun ma'lumoti. */
async function readSleep(): Promise<{ status: SleepStatus; minutes: number | null }> {
  if (!(await healthSyncService.isAvailable())) return { status: 'unavailable', minutes: null };
  if (!(await healthSyncService.checkSleepPermission())) return { status: 'denied', minutes: null };
  try {
    const r = await healthSyncService.readLastNightSleep();
    return r.sessions > 0 ? { status: 'ok', minutes: r.minutes } : { status: 'nodata', minutes: null };
  } catch (e) {
    console.warn('Sleep read failed:', e);
    return { status: 'nodata', minutes: null };
  }
}

const isAndroid = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

/** Bugungi qiymatlar (yozmasdan). */
export async function readAutoMetrics(day?: string): Promise<AutoMetrics> {
  if (!isAndroid()) return EMPTY;
  const today = typeof day === 'string' ? day : getTashkentToday();
  const [screen, sleep] = await Promise.all([
    ScreenTime.getTodayScreenTime({ startMs: tashkentDayStartMs(today) }).catch(() => ({ granted: false, minutes: 0 })),
    readSleep(),
  ]);
  return {
    supported: true,
    screenGranted: screen.granted,
    screenMinutes: screen.granted ? screen.minutes : null,
    sleepStatus: sleep.status,
    sleepGranted: sleep.status === 'ok' || sleep.status === 'nodata',
    sleepMinutes: sleep.minutes,
  };
}

const finalKey = (uid: string, date: string) => `screen_final_${uid}_${date}`;

const healthFinalKey = (uid: string, date: string) => `health_final_${uid}_${date}`;
const flag = {
  get: (k: string) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } },
  set: (k: string) => { try { localStorage.setItem(k, '1'); } catch { /* yo'q */ } },
  drop: (k: string) => { try { localStorage.removeItem(k); } catch { /* yo'q */ } },
};

/**
 * O'qiydi va bazaga yozadi. Xatolar yutiladi — UI baribir qiymatni ko'rsatadi.
 *
 * Kim nimaga egalik qiladi:
 *  - ekran vaqti: ruxsat berilgan bo'lsa — faqat telefon ma'lumoti (qo'lda
 *    kiritilgani bekor bo'ladi, Salomatlik sahifasi ham uni tahrirlatmaydi);
 *  - uyqu: foydalanuvchi bugun qo'lda kiritgan bo'lsa — tegilmaydi.
 */
export async function syncAutoMetrics(userId: string): Promise<AutoMetrics> {
  // Kun bir marta olinadi: yarim tunda o'qish va yozish orasida sana almashsa,
  // kechagi qiymat yangi kun qatoriga tushmasin.
  const today = getTashkentToday();
  const m = await readAutoMetrics(today);
  if (!m.supported) return m;

  const fields: { screen_time_hours?: number; sleep_hours?: number } = {};
  if (m.screenMinutes !== null) {
    fields.screen_time_hours = minutesToHours(m.screenMinutes);
    unmarkManualMetric(userId, today, 'screen_time_hours');
  }
  if (m.sleepMinutes && !getManualMetrics(userId, today).has('sleep_hours')) fields.sleep_hours = minutesToHours(m.sleepMinutes);
  if (Object.keys(fields).length) await upsertHealthLog(userId, today, fields).catch(() => {});

  const yesterday = addDays(today, -1);

  // Kecha — kun oxiridagi yakuniy ekran vaqti (bir marta)
  if (m.screenGranted && !flag.get(finalKey(userId, yesterday))) {
    try {
      const r = await ScreenTime.getScreenTime({ startMs: tashkentDayStartMs(yesterday), endMs: tashkentDayStartMs(today) });
      if (r.granted) {
        await upsertHealthLog(userId, yesterday, { screen_time_hours: minutesToHours(r.minutes) });
        flag.set(finalKey(userId, yesterday));
        flag.drop(finalKey(userId, addDays(today, -8)));
      }
    } catch { /* keyingi ochilishda qayta urinadi */ }
  }

  // Kecha — yakuniy qadam va uyqu (bir marta): ilova kecha ertalab yopilgan
  // bo'lsa qadamlar o'sha paytdagi qiymatda qotib qolardi
  if (!flag.get(healthFinalKey(userId, yesterday))) {
    try {
      const f = await healthSyncService.readDayFinal(yesterday);
      if (f) {
        const final: Record<string, number> = {};
        if (f.steps && f.steps > 0) final.steps = f.steps;
        if (f.sleepMinutes && f.sleepMinutes > 0) final.sleep_hours = minutesToHours(f.sleepMinutes);
        const payload = withoutManual(final, getManualMetrics(userId, yesterday));
        if (Object.keys(payload).length) await upsertHealthLog(userId, yesterday, payload);
        flag.set(healthFinalKey(userId, yesterday));
        flag.drop(healthFinalKey(userId, addDays(today, -8)));
      }
    } catch { /* keyingi ochilishda qayta urinadi */ }
  }
  return m;
}

/** "Foydalanish ma'lumotlariga ruxsat" sozlamasini ochadi. */
export async function requestScreenTimePermission(): Promise<void> {
  if (!isAndroid()) return;
  await ScreenTime.requestPermission().catch(() => {});
}

/** Health Connect uyqu ruxsati so'rovi (tizim oynasi). Natija — uyqu ruxsati berildimi. */
export async function requestSleepPermission(): Promise<boolean> {
  if (!isAndroid()) return false;
  return healthSyncService.requestSleepAccess();
}

/** Health Connect sozlamalari (ruxsatlar, qaysi ilova ma'lumot yozadi). */
export async function openHealthConnectSettings(): Promise<void> {
  if (!isAndroid()) return;
  await healthSyncService.openSettings().catch(() => {});
}

/** Play Store: Health Connect'ni o'rnatish / yangilash. */
export async function openHealthConnectInstall(): Promise<void> {
  if (!isAndroid()) return;
  await ScreenTime.openHealthConnectInstall().catch(() => {});
}

/**
 * Tizimdagi IDROK bildirishnoma sozlamalari (ruxsat rad etilgach Android
 * qayta so'ramaydi). Qaytaradi: ochildimi.
 */
export async function openNotificationSettings(): Promise<boolean> {
  if (!isAndroid()) return false;
  try { await ScreenTime.openNotificationSettings(); return true; } catch { return false; }
}

/** Ekran vaqti ruxsati berilganmi (vebda / iOS da — false). */
export async function isScreenTimeGranted(): Promise<boolean> {
  if (!isAndroid()) return false;
  const r = await ScreenTime.isGranted().catch(() => ({ granted: false }));
  return !!r.granted;
}

/**
 * Bir kunlik ilovalar kesimi (Toshkent 00:00 dan; bugun bo'lsa — hozirgacha).
 * Vebda / iOS da yoki ruxsat bo'lmasa — null (xato bermaydi).
 */
export async function readDailyAppUsage(date: string, limit = 25): Promise<NativeAppUsage[] | null> {
  if (!isAndroid()) return null;
  const startMs = tashkentDayStartMs(date);
  if (startMs >= Date.now()) return null;
  const endMs = Math.min(startMs + 24 * 60 * 60 * 1000, Date.now());
  try {
    const r = await ScreenTime.getDailyAppUsage({ startMs, endMs, limit });
    if (!r?.granted || !Array.isArray(r.apps)) return null;
    return r.apps.map((a) => ({
      packageName: String(a.packageName || ''),
      appName: String(a.appName || a.packageName || ''),
      totalMinutes: Math.max(0, Math.round(Number(a.totalMinutes) || 0)),
      isGame: !!a.isGame,
      hourlyBreakdown: Array.from({ length: 24 }, (_, i) => Math.max(0, Number(a.hourlyBreakdown?.[i]) || 0)),
    }));
  } catch {
    return null;
  }
}
