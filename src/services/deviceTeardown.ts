// Chiqishda (tugma, sessiya tugashi, bloklash) qurilmadagi oldingi
// foydalanuvchi izlarini tozalash. Bir qurilmani ikki kishi ishlatsa —
// keyingisi oldingisining eslatmalari, vidjeti, push xabarlari va
// salomatlik qiymatlarini ko'rmasin.
import { Capacitor } from '@capacitor/core';
import { stopPush } from './pushService';
import { clearQueryCache } from './queryClient';
import { clearHomeWidget } from './widgetSync';
import { st } from '../utils/serviceT';

/** Foydalanuvchiga tegishli localStorage kalitlari (prefiks bo'yicha) */
export const USER_KEY_PREFIXES = [
  // Odat eslatmasi vaqtlari ("reminder_<odat id>") ATAYLAB qoladi: sessiya
  // tugashi yoki qayta kirishda eslatmalar yo'qolmasin. Ular faqat o'sha
  // odat egasi kirganda telefonga qo'yiladi (utils/reminderPlan.ts) —
  // boshqa hisobga jiringlamaydi. Telefondagi eslatmalarning o'zi pastda
  // to'liq bekor qilinadi; imzo ("habit_notif_") tozalanadi.
  'user_profile_', 'user_biometrics_', 'routine_notif_', 'habit_notif_',
  'health_metrics_', 'health_manual_', 'screen_final_', 'health_final_',
  // Serverga yetib bormagan kundalik eslatmasi (matn va kayfiyat)
  'daily_note_unsynced_',
  // AI hisobot, ekran vaqti (ilovalar bo'yicha) va halollik auditi izlari
  'ai_analysis_last_', 'idrok_integrity_cache_', 'idrok_tap_journal_', 'idrok_audit_reported_',
];

export function clearUserLocalKeys(storage: Storage = window.localStorage) {
  try {
    const doomed: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && USER_KEY_PREFIXES.some((p) => k.startsWith(p))) doomed.push(k);
    }
    doomed.forEach((k) => storage.removeItem(k));
  } catch { /* storage yopiq */ }
}

let running: Promise<void> | null = null;

export function teardownUserDevice(): Promise<void> {
  if (running) return running;
  running = (async () => {
    await stopPush().catch(() => {});
    if (Capacitor.isNativePlatform()) {
      try {
        const { LocalNotifications } = await import('@capacitor/local-notifications');
        const { notifications } = await LocalNotifications.getPending();
        if (notifications.length) {
          await LocalNotifications.cancel({ notifications: notifications.map((n) => ({ id: n.id })) });
        }
      } catch { /* ruxsat yo'q */ }
      await clearHomeWidget({ days: st('widget_days_label'), empty: st('widget_no_habits'), stale: st('widget_stale') }).catch(() => {});
    }
    clearUserLocalKeys();
    await clearQueryCache().catch(() => {});
  })().finally(() => { running = null; });
  return running;
}
