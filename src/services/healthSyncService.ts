import { Health } from '@capgo/capacitor-health';
import { Capacitor } from '@capacitor/core';
import { upsertHealthLog, getHabits, getTodayLogs } from './db';
import { getTashkentToday } from '../utils/date';
import { lastNightWindow, sleepMinutesFromSessions, minutesToHours, tashkentDayStartMs, type RawSleepSample } from '../utils/autoMetrics';
import { getManualMetrics, withoutManual } from '../utils/healthManual';
import { stepHabitsToComplete } from '../utils/healthHabit';
import { habitSyncQueue } from './habitSyncQueue';

/**
 * Sinxron natijasi:
 *  - web         — brauzer (Health Connect yo'q);
 *  - unavailable — Health Connect o'rnatilmagan / yangilanishi kerak;
 *  - denied      — qadam ham, uyqu ham uchun ruxsat yo'q;
 *  - ok          — o'qildi (kamida bittasi); qaysi biri ruxsatli — alohida;
 *  - error       — o'qish yoki yozishda xato.
 */
export type HealthSyncStatus = 'web' | 'unavailable' | 'denied' | 'ok' | 'error';
export interface HealthSyncResult {
  status: HealthSyncStatus;
  stepsGranted: boolean;
  sleepGranted: boolean;
  steps: number | null;
  sleepMinutes: number | null;
}
const result = (status: HealthSyncStatus, extra: Partial<HealthSyncResult> = {}): HealthSyncResult =>
  ({ status, stepsGranted: false, sleepGranted: false, steps: null, sleepMinutes: null, ...extra });

class HealthSyncService {
  private inflight: Promise<HealthSyncResult> | null = null;

  async isAvailable(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    try {
      const { available } = await Health.isAvailable();
      return available;
    } catch (e) {
      console.error('Health availability check failed:', e);
      return false;
    }
  }

  async requestPermissions(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    try {
      const { readAuthorized } = await Health.requestAuthorization({
        read: ['steps', 'sleep'],
        write: [],
      });
      return readAuthorized.includes('steps') && readAuthorized.includes('sleep');
    } catch (e) {
      console.error('Health permission request failed:', e);
      return false;
    }
  }

  async checkPermissions(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    try {
      const { readAuthorized } = await Health.checkAuthorization({
        read: ['steps', 'sleep'],
        write: [],
      });
      return readAuthorized.includes('steps') && readAuthorized.includes('sleep');
    } catch (e) {
      return false;
    }
  }

  /** Har ko'rsatkich uchun alohida (faqat bittasi berilgan bo'lsa, o'shanisi o'qiladi). */
  async permissions(): Promise<{ steps: boolean; sleep: boolean }> {
    if (!Capacitor.isNativePlatform()) return { steps: false, sleep: false };
    try {
      const { readAuthorized } = await Health.checkAuthorization({ read: ['steps', 'sleep'], write: [] });
      return { steps: readAuthorized.includes('steps'), sleep: readAuthorized.includes('sleep') };
    } catch {
      return { steps: false, sleep: false };
    }
  }

  /** Faqat uyqu ruxsati (qadamlarsiz ham uyqu avtomatik o'qilsin). */
  async checkSleepPermission(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    try {
      const { readAuthorized } = await Health.checkAuthorization({ read: ['sleep'], write: [] });
      return readAuthorized.includes('sleep');
    } catch {
      return false;
    }
  }

  /**
   * Uyqu ruxsatini so'raydi (qadamlar ixtiyoriy). Natija — uyqu ruxsati
   * berildimi. Health Connect yo'q bo'lsa xato emas, false.
   */
  async requestSleepAccess(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    try {
      const { readAuthorized } = await Health.requestAuthorization({ read: ['sleep', 'steps'], write: [] });
      return readAuthorized.includes('sleep');
    } catch (e) {
      console.warn('Sleep permission request failed:', e);
      return false;
    }
  }

  /**
   * `date` kuniga tegishli tun (oldingi kun 18:00 — shu kun 14:00, Toshkent):
   * uxlangan daqiqalar va nechta sessiya topilgani. Sessiya 0 — Health
   * Connect'ga hech kim uyqu yozmagan (masalan, Samsung Health sinxronlashi
   * yoqilmagan). O'qish xatosi — throw.
   */
  async readSleepForDay(date: string): Promise<{ minutes: number; sessions: number }> {
    if (!Capacitor.isNativePlatform()) return { minutes: 0, sessions: 0 };
    const window = lastNightWindow(date, Date.now());
    if (window.endMs <= window.startMs) return { minutes: 0, sessions: 0 };
    const { samples } = await Health.readSamples({
      dataType: 'sleep',
      startDate: new Date(window.startMs).toISOString(),
      endDate: new Date(window.endMs).toISOString(),
      limit: 50,
    });
    const list = (samples || []) as unknown as RawSleepSample[];
    return { minutes: sleepMinutesFromSessions(list, window), sessions: list.length };
  }

  /** O'tgan tun (bugungi kunga yoziladigan uyqu). */
  async readLastNightSleep(): Promise<{ minutes: number; sessions: number }> {
    return this.readSleepForDay(getTashkentToday());
  }

  /**
   * `date` (Toshkent kuni) qadamlari. Oyna — Toshkent yarim tunidan: qurilma
   * boshqa vaqt mintaqasida bo'lsa ham kechagi qadamlar bugunga yozilmaydi.
   */
  async readStepsForDay(date: string): Promise<number> {
    const startMs = tashkentDayStartMs(date);
    const endMs = Math.min(Date.now(), startMs + 24 * 3_600_000);
    if (endMs <= startMs) return 0;
    const { samples } = await Health.queryAggregated({
      dataType: 'steps',
      startDate: new Date(startMs).toISOString(),
      endDate: new Date(endMs).toISOString(),
      bucket: 'day',
      aggregation: 'sum',
    });
    // Qurilma kuni Toshkent kunidan farq qilsa, oyna ikki bo'lakka tushadi
    return Math.round((samples || []).reduce((sum, x) => sum + (x.value || 0), 0));
  }

  /**
   * Guruh tekshiruvi (071): bugungi qadamlar yoki o'tgan tun uyqusi (daqiqa).
   * Ruxsat bo'lmasa so'raydi. Veb'da va Health Connect yo'q bo'lsa — sababi bilan.
   */
  async readGroupMetric(kind: 'steps' | 'sleep'): Promise<{ ok: true; value: number } | { ok: false; reason: 'web' | 'unavailable' | 'denied' | 'error' }> {
    if (!Capacitor.isNativePlatform()) return { ok: false, reason: 'web' };
    if (!(await this.isAvailable())) return { ok: false, reason: 'unavailable' };
    try {
      let granted = (await Health.checkAuthorization({ read: [kind], write: [] })).readAuthorized.includes(kind);
      if (!granted) granted = (await Health.requestAuthorization({ read: [kind], write: [] })).readAuthorized.includes(kind);
      if (!granted) return { ok: false, reason: 'denied' };
      if (kind === 'sleep') return { ok: true, value: (await this.readLastNightSleep()).minutes };
      return { ok: true, value: await this.readStepsForDay(getTashkentToday()) };
    } catch (e) {
      console.warn('Group metric read failed:', e);
      return { ok: false, reason: 'error' };
    }
  }

  /**
   * Bugungi qadam va uyquni o'qib, health_logs ga yozadi. Bir vaqtda ikki
   * joydan chaqirilsa (ilova ochilishi + Salomatlik sahifasi) — bitta ish.
   */
  syncAndSave(profileId: string): Promise<HealthSyncResult> {
    if (!this.inflight) {
      this.inflight = this.run(profileId).finally(() => { this.inflight = null; });
    }
    return this.inflight;
  }

  private async run(profileId: string): Promise<HealthSyncResult> {
    // Veb'da Health Connect yo'q — soxta raqam qaytarmaymiz.
    if (!Capacitor.isNativePlatform()) return result('web');
    if (!(await this.isAvailable())) return result('unavailable');
    const perms = await this.permissions();
    const granted = { stepsGranted: perms.steps, sleepGranted: perms.sleep };
    if (!perms.steps && !perms.sleep) return result('denied');

    try {
      const today = getTashkentToday();
      const steps = perms.steps ? await this.readStepsForDay(today) : null;
      const sleepMinutes = perms.sleep ? (await this.readSleepForDay(today)).minutes : null;

      // Foydalanuvchi qo'lda kiritgan ko'rsatkichlarga tegmaymiz (har biri alohida).
      // Kutish paytida kiritilgani ham hisobga olinsin — shu yerda o'qiladi.
      const manual = getManualMetrics(profileId, today);
      const synced: Record<string, number> = {};
      if (steps && steps > 0) synced.steps = steps;
      if (sleepMinutes && sleepMinutes > 0) synced.sleep_hours = minutesToHours(sleepMinutes);
      const payload: any = withoutManual(synced, manual);
      if (Object.keys(payload).length > 0) await upsertHealthLog(profileId, today, payload);

      if (payload.steps) await this.completeStepHabits(profileId, payload.steps, today);
      return result('ok', { ...granted, steps, sleepMinutes });
    } catch (e) {
      console.error('Health sync failed:', e);
      return result('error', granted);
    }
  }

  /**
   * "N qadam" odatlari (birligi "qadam") maqsadga yetganda o'zi belgilanadi —
   * navbat orqali (kesh, oflayn, mukofot bir xil yo'ldan). Qoidalar:
   * utils/healthHabit.ts → stepHabitsToComplete. Xato — sinxronni buzmaydi.
   */
  private async completeStepHabits(profileId: string, steps: number, today: string) {
    try {
      const [habits, logs] = await Promise.all([getHabits(profileId), getTodayLogs(profileId)]);
      const logged = new Set<string>((logs || []).map((l: any) => l.habit_id));
      for (const item of stepHabitsToComplete(habits || [], steps, today, logged)) {
        habitSyncQueue.enqueue({ habitId: item.habitId, userId: profileId, completed: true, value: item.value, date: today });
      }
    } catch (e) {
      console.warn('Step habit auto-complete skipped:', e);
    }
  }

  /**
   * O'tgan kunning yakuniy qadami va uyqusi (ilova o'sha kuni erta yopilgan
   * yoki umuman ochilmagan bo'lsa ham to'g'ri qiymat qolsin). Ruxsat yo'q — null.
   */
  async readDayFinal(date: string): Promise<{ steps: number | null; sleepMinutes: number | null } | null> {
    if (!Capacitor.isNativePlatform() || !(await this.isAvailable())) return null;
    const perms = await this.permissions();
    if (!perms.steps && !perms.sleep) return null;
    return {
      steps: perms.steps ? await this.readStepsForDay(date) : null,
      sleepMinutes: perms.sleep ? (await this.readSleepForDay(date)).minutes : null,
    };
  }

  async openSettings() {
    if (Capacitor.getPlatform() === 'android') {
      await Health.openHealthConnectSettings();
    }
  }
}

export const healthSyncService = new HealthSyncService();
