import { Health } from '@capgo/capacitor-health';
import { Capacitor } from '@capacitor/core';
import { upsertHealthLog, getHabits, toggleHabitLog, getTodayLogs, computeHabitProgress } from './db';
import { toDateStr, getTashkentToday } from '../utils/date';
import { lastNightWindow, mergeSleepMinutes, flattenSleepSamples, type RawSleepSample } from '../utils/autoMetrics';
import { getManualMetrics, withoutManual } from '../utils/healthManual';

export interface HealthSyncData {
  steps: number;
  sleepHours: number;
  sleepMinutes: number;
}

class HealthSyncService {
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
   * O'tgan tun (kecha 18:00 — bugun 14:00, Toshkent): uxlangan daqiqalar va
   * nechta sessiya topilgani. Sessiya 0 — Health Connect'ga hech kim uyqu
   * yozmagan (masalan, Samsung Health sinxronlashi yoqilmagan).
   * O'qish xatosi — throw.
   */
  async readLastNightSleep(): Promise<{ minutes: number; sessions: number }> {
    if (!Capacitor.isNativePlatform()) return { minutes: 0, sessions: 0 };
    const window = lastNightWindow(getTashkentToday(), Date.now());
    const { samples } = await Health.readSamples({
      dataType: 'sleep',
      startDate: new Date(window.startMs).toISOString(),
      endDate: new Date(window.endMs).toISOString(),
      limit: 50,
    });
    const list = (samples || []) as unknown as RawSleepSample[];
    return { minutes: mergeSleepMinutes(flattenSleepSamples(list), window), sessions: list.length };
  }

  /** O'tgan tun uxlangan daqiqalar; bosqichlar ikki marta sanalmaydi, uyg'oq vaqt chiqariladi. */
  async readLastNightSleepMinutes(): Promise<number> {
    try {
      return (await this.readLastNightSleep()).minutes;
    } catch (e) {
      console.warn('Sleep read failed:', e);
      return 0;
    }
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
      const now = new Date();
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const { samples } = await Health.queryAggregated({
        dataType: 'steps',
        startDate: startOfDay.toISOString(),
        endDate: now.toISOString(),
        bucket: 'day',
        aggregation: 'sum',
      });
      return { ok: true, value: Math.round(samples.reduce((sum, x) => sum + (x.value || 0), 0)) };
    } catch (e) {
      console.warn('Group metric read failed:', e);
      return { ok: false, reason: 'error' };
    }
  }

  async syncData(): Promise<HealthSyncData | null> {
    // Veb'da Health Connect yo'q — soxta raqam qaytarmaymiz.
    if (!Capacitor.isNativePlatform()) return null;

    try {
      const isAuthorized = await this.checkPermissions();
      if (!isAuthorized) return null;

      const now = new Date();
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());

      // Fetch Steps (Aggregated for today)
      const { samples: stepSamples } = await Health.queryAggregated({
        dataType: 'steps',
        startDate: startOfDay.toISOString(),
        endDate: now.toISOString(),
        bucket: 'day',
        aggregation: 'sum',
      });

      const steps = stepSamples.length > 0 ? (stepSamples[0].value || 0) : 0;

      // O'tgan tun uyqusi — avtomatik karta (DailyNotes) bilan bir xil hisob
      const totalSleepMinutes = await this.readLastNightSleepMinutes();

      const sleepHours = Math.floor(totalSleepMinutes / 60);
      const sleepMinutes = Math.round(totalSleepMinutes % 60);

      return { steps, sleepHours, sleepMinutes };
    } catch (e) {
      console.error('Health sync failed:', e);
      return null;
    }
  }

  async syncAndSave(profileId: string) {
    try {
      const today = toDateStr();

      // Foydalanuvchi qo'lda kiritgan ko'rsatkichlarga tegmaymiz (har biri alohida);
      // qolganlari Health Connect'dan yangilanadi.
      const manual = getManualMetrics(today);

      const data = await this.syncData();
      if (!data) return null;

      const synced: Record<string, number> = {};
      if (data.steps > 0) synced.steps = data.steps;
      if (data.sleepHours > 0 || data.sleepMinutes > 0) synced.sleep_hours = data.sleepHours + data.sleepMinutes / 60;
      const payload: any = withoutManual(synced, manual);

      if (Object.keys(payload).length > 0) {
        await upsertHealthLog(profileId, today, payload);

        // Handle auto-fill habits
        const [habitsData, todayLogsData] = await Promise.all([
          getHabits(profileId),
          getTodayLogs(profileId)
        ]);

        const doneIds = new Set(todayLogsData?.filter(l => l.completed).map(l => l.habit_id));
        const matches = (habitsData || []).filter(h => h.type === "positive" && h.is_active);

        for (const habit of matches) {
            const nameLower = habit.name.toLowerCase();
            let metricVal: number | null = null;
            let goal: number | null = null;

            if (["qadam", "yurish", "walk", "steps"].some(kw => nameLower.includes(kw))) {
                metricVal = data.steps;
                goal = 10000; // Default goal
            } else if (["uyqu", "uxlash", "sleep"].some(kw => nameLower.includes(kw))) {
                metricVal = data.sleepHours + data.sleepMinutes / 60;
                goal = 8; // Default goal
            }

            if (metricVal !== null && goal !== null && metricVal >= goal && !doneIds.has(habit.id)) {
                await toggleHabitLog(habit.id, profileId, true, metricVal, false);
            }
        }
      }
      return data;
    } catch (e) {
      console.error('syncAndSave failed:', e);
      return null;
    }
  }

  async openSettings() {
    if (Capacitor.getPlatform() === 'android') {
      await Health.openHealthConnectSettings();
    }
  }
}

export const healthSyncService = new HealthSyncService();
