// Kun tartibi eslatmalarini qurilmada doim to'g'ri holatda ushlab turadi:
// bloklar, til, "10 daqiqa oldin" sozlamasi yoki ruxsat o'zgarsa — qayta qo'yadi.
// Ilova qayta o'rnatilsa (localStorage bo'sh) ham avtomatik tiklanadi.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';
import { useRoutines } from './useRoutines';
import { nativeNotificationService } from '../services/nativeNotificationService';
import { notificationService, NOTIF_PERMISSION_EVENT, REMINDERS_CHANGED_EVENT } from '../services/notificationService';
import { routineNotificationSignature } from '../utils/dayPlan';
import { currentLang } from '../utils/serviceT';

const EARLY_KEY = 'routine_remind_early';
const SIG_KEY = 'routine_notif_sig';
const listeners = new Set<() => void>();

export const routineReminderPrefs = {
  early(): boolean {
    try { return localStorage.getItem(EARLY_KEY) === '1'; } catch { return false; }
  },
  setEarly(v: boolean) {
    try { localStorage.setItem(EARLY_KEY, v ? '1' : '0'); } catch { /* */ }
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => { listeners.delete(l); };
  },
};

export function useRoutineEarlyReminder(): [boolean, (v: boolean) => void] {
  const v = useSyncExternalStore(routineReminderPrefs.subscribe, routineReminderPrefs.early, () => false);
  return [v, routineReminderPrefs.setEarly];
}

export function useRoutineReminders(userId: string | null | undefined, lang: string) {
  const { data } = useRoutines(userId || '');
  const [early] = useRoutineEarlyReminder();
  const [tick, setTick] = useState(0);

  // Ruxsat (bildirishnoma yoki aniq vaqt) berilganda — qayta qo'yiladi
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const bump = () => setTick((x) => x + 1);
    window.addEventListener(NOTIF_PERMISSION_EVENT, bump);
    window.addEventListener(REMINDERS_CHANGED_EVENT, bump);
    return () => {
      window.removeEventListener(NOTIF_PERMISSION_EVENT, bump);
      window.removeEventListener(REMINDERS_CHANGED_EVENT, bump);
    };
  }, []);

  useEffect(() => {
    if (!data || !Capacitor.isNativePlatform()) return;
    let alive = true;
    (async () => {
      // Ruxsatsiz qo'yib bo'lmaydi — imzo saqlanmaydi, ruxsat berilgach qayta uriniladi
      if ((await notificationService.permission()) !== 'granted') return;
      const exact = await notificationService.exactAllowed();
      const sig = routineNotificationSignature(data, `${currentLang()}|${early ? 1 : 0}|${exact ? 1 : 0}|v2`);
      let prev: string | null = null;
      try { prev = localStorage.getItem(SIG_KEY); } catch { /* */ }
      if (prev === sig || !alive) return;
      await nativeNotificationService.syncRoutineNotifications(data, { early });
      try { localStorage.setItem(SIG_KEY, sig); } catch { /* */ }
    })().catch(() => { /* keyingi ochilishda qayta uriniladi */ });
    return () => { alive = false; };
  }, [data, early, lang, tick]);
}
