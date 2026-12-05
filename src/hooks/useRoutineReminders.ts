// Kun tartibi eslatmalarini qurilmada doim to'g'ri holatda ushlab turadi:
// bloklar, til yoki "10 daqiqa oldin" sozlamasi o'zgarsa — qayta qo'yadi.
// Ilova qayta o'rnatilsa (localStorage bo'sh) ham avtomatik tiklanadi.
import { useEffect, useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';
import { useRoutines } from './useRoutines';
import { nativeNotificationService } from '../services/nativeNotificationService';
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

export function useRoutineReminders(userId: string | null | undefined) {
  const { data } = useRoutines(userId || '');
  const [early] = useRoutineEarlyReminder();

  useEffect(() => {
    if (!data || !Capacitor.isNativePlatform()) return;
    const sig = routineNotificationSignature(data, `${currentLang()}|${early ? 1 : 0}`);
    let prev: string | null = null;
    try { prev = localStorage.getItem(SIG_KEY); } catch { /* */ }
    if (prev === sig) return;
    nativeNotificationService
      .syncRoutineNotifications(data, { early })
      .then(() => { try { localStorage.setItem(SIG_KEY, sig); } catch { /* */ } })
      .catch(() => { /* keyingi ochilishda qayta uriniladi */ });
  }, [data, early]);
}
