import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor } from '@capacitor/core';
import type { Routine } from './supabase';
import { st } from '../utils/serviceT';
import { hm, minutesBefore, shiftWeekday } from '../utils/dayPlan';

// Completely isolate push-notifications to prevent crashes when google-services.json is missing
// import { PushNotifications } from '@capacitor/push-notifications';

const ROUTINE_IDS_KEY = 'routine_notif_ids';

function hashId(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  // Android int oralig'ida, musbat
  return Math.abs(hash) % 2_000_000_000;
}

/** ISO hafta kuni (1=Du..7=Ya) -> Capacitor (1=Ya, 2=Du..7=Sh) */
const capWeekday = (iso: number) => (iso === 7 ? 1 : iso + 1);

function weekly(id: number, title: string, body: string, isoDay: number, time: string, routineId: string) {
  const [h, m] = time.split(':').map(Number);
  return {
    id,
    title,
    body,
    schedule: { on: { weekday: capWeekday(isoDay), hour: h || 0, minute: m || 0 }, repeats: true, allowWhileIdle: true },
    channelId: 'habits',
    smallIcon: 'ic_stat_notification',
    iconColor: '#10B981',
    actionTypeId: '',
    extra: { routineId },
  };
}

export const nativeNotificationService = {
  async init() {
    if (!Capacitor.isNativePlatform()) return;

    try {
      // Create Notification Channel for Android
      await LocalNotifications.createChannel({
        id: 'habits',
        name: 'Habit Reminders',
        description: 'Daily habit reminders and streak warnings',
        importance: 5,
        visibility: 1,
        vibration: true,
      });

      await LocalNotifications.createChannel({
        id: 'social',
        name: 'Social Notifications',
        description: 'Friend requests and group updates',
        importance: 4,
        visibility: 1,
        vibration: true,
      });
    } catch (err) {
      console.error('Failed to initialize notification channels:', err);
    }
  },

  async scheduleLocal(title: string, body: string, id: number, scheduleAt?: Date, channelId: string = 'habits') {
    if (!Capacitor.isNativePlatform()) return;

    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            title,
            body,
            id,
            schedule: scheduleAt ? { at: scheduleAt } : undefined,
            channelId,
            smallIcon: 'ic_stat_notification',
            iconColor: '#10B981',
            actionTypeId: '',
            extra: null,
          },
        ],
      });
    } catch (err) {
      console.error('Failed to schedule local notification:', err);
    }
  },

  /**
   * Kun tartibi eslatmalari — hammasini birdaniga moslaydi: oldin qo'yilganlarni
   * (localStorage'dagi ro'yxat bo'yicha) bekor qiladi va faol bloklar uchun
   * har hafta takrorlanadigan xabarlar qo'yadi. Xohlasa — 10 daqiqa oldin ham.
   */
  async syncRoutineNotifications(routines: Routine[], opts: { early: boolean }) {
    if (!Capacitor.isNativePlatform()) return;
    let previous: number[] = [];
    try { previous = JSON.parse(localStorage.getItem(ROUTINE_IDS_KEY) || '[]'); } catch { previous = []; }
    if (previous.length) {
      try { await LocalNotifications.cancel({ notifications: previous.map((id) => ({ id })) }); } catch { /* yo'q bo'lsa ham mayli */ }
    }

    const notifications: any[] = [];
    for (const r of routines) {
      if (!r.is_active || !r.days_of_week?.length) continue;
      const start = hm(r.time_start);
      const end = hm(r.time_end);
      const n = (r.items || []).length;
      const body = n > 0 ? st('notif_rt_body', { start, end, n }) : st('notif_rt_body_empty', { start, end });
      for (const day of r.days_of_week) {
        notifications.push(weekly(hashId(`${r.id}_day_${day}`), st('notif_rt_title', { title: r.title }), body, day, start, r.id));
        if (opts.early) {
          const { time, dayShift } = minutesBefore(start, 10);
          notifications.push(weekly(hashId(`${r.id}_early_${day}`), st('notif_rt_early_title', { title: r.title }), st('notif_rt_early_body', { start }), shiftWeekday(day, dayShift), time, r.id));
        }
      }
    }

    try {
      if (notifications.length) await LocalNotifications.schedule({ notifications });
      localStorage.setItem(ROUTINE_IDS_KEY, JSON.stringify(notifications.map((x) => x.id)));
    } catch (err) {
      console.error('Failed to schedule routine notifications:', err);
      throw err;
    }
  },

  async requestPermissions() {
    if (!Capacitor.isNativePlatform()) return;

    try {
      const status = await LocalNotifications.requestPermissions();
      if (status.display !== 'granted') {
        console.warn('User denied local notification permissions');
      }
    } catch (err) {
      console.error('Failed to request local notification permissions:', err);
    }

    /*
    // Push notifications are disabled until Firebase is configured
    try {
      const { PushNotifications } = await import('@capacitor/push-notifications');
      const pushStatus = await PushNotifications.requestPermissions();
      if (pushStatus.receive === 'granted') {
        // Only register if you have google-services.json
        // await PushNotifications.register();
      }
    } catch (err) {
      console.warn('Push notifications plugin not available or failed:', err);
    }
    */
  },
};
