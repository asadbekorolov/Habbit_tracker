import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor } from '@capacitor/core';
import type { Routine } from './supabase';
import { hm, minutesBefore, shiftWeekday } from '../utils/dayPlan';
import { capWeekday } from '../utils/reminderPlan';
import { notifT, notificationService } from './notificationService';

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

/** Matndagi {kalit} o'rniga qiymat (foydalanuvchi matnidagi "$&" maxsus emas) */
function fill(text: string, params: Record<string, string | number>): string {
  return Object.entries(params).reduce((acc, [k, v]) => acc.split(`{${k}}`).join(String(v)), text);
}

function weekly(id: number, title: string, body: string, isoDay: number, time: string, routineId: string, exact: boolean) {
  const [h, m] = time.split(':').map(Number);
  return {
    id,
    title,
    body,
    // second: 0 — aks holda qo'yilgan paytdagi soniyada (59 soniyagacha kech) jiringlaydi
    schedule: { on: { weekday: capWeekday(isoDay), hour: h || 0, minute: m || 0, second: 0 }, allowWhileIdle: true },
    channelId: 'habits',
    smallIcon: 'ic_stat_notification',
    iconColor: '#10B981',
    // Ruxsatsiz "aniq" so'ralsa plagin tizim sozlamasini ochib yuboradi
    isExactNotification: exact,
    extra: { routineId, link: 'habits' },
  };
}

export const nativeNotificationService = {
  async init() {
    if (!Capacitor.isNativePlatform()) return;

    try {
      // Kanal nomlari telefon sozlamalarida ko'rinadi — foydalanuvchi tilida.
      // Bir xil id bilan qayta yaratish nomni yangilaydi (til almashganda).
      const t = await notifT();
      await LocalNotifications.createChannel({
        id: 'habits',
        name: t('notif_channel_routines'),
        description: t('notif_channel_routines_desc'),
        importance: 5,
        visibility: 1,
        vibration: true,
      });

      await LocalNotifications.createChannel({
        id: 'social',
        name: t('notif_channel_social'),
        description: t('notif_channel_social_desc'),
        importance: 4,
        visibility: 1,
        vibration: true,
      });
    } catch (err) {
      console.error('Failed to initialize notification channels:', err);
    }
  },

  /**
   * Bir martalik bildirishnoma: darhol yoki belgilangan vaqtda (guruh taymeri).
   * link — bosilganda ochiladigan sahifa (App'dagi tinglovchi o'qiydi).
   */
  async scheduleLocal(title: string, body: string, id: number, scheduleAt?: Date, channelId: string = 'habits', link: string = '') {
    if (!Capacitor.isNativePlatform()) return;

    try {
      // Ruxsat bo'lmasa plagin tizim sozlamasini ochib yuboradi — faqat berilganda aniq
      const exact = scheduleAt ? await notificationService.exactAllowed() : false;
      await LocalNotifications.schedule({
        notifications: [
          {
            title,
            body,
            id,
            schedule: scheduleAt ? { at: scheduleAt, allowWhileIdle: true } : undefined,
            channelId,
            smallIcon: 'ic_stat_notification',
            iconColor: '#10B981',
            isExactNotification: exact,
            extra: { link },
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

    // Tarjima lug'ati yuklanishini kutamiz: aks holda ru/en foydalanuvchiga
    // o'zbekcha matn qo'yilib, imzo "ru" bo'lib saqlanib qolardi
    const t = await notifT();
    const exact = await notificationService.exactAllowed();
    const notifications: any[] = [];
    for (const r of routines) {
      if (!r.is_active || !r.days_of_week?.length) continue;
      const start = hm(r.time_start);
      const end = hm(r.time_end);
      const n = (r.items || []).length;
      const body = n > 0 ? fill(t('notif_rt_body'), { start, end, n }) : fill(t('notif_rt_body_empty'), { start, end });
      for (const day of r.days_of_week) {
        notifications.push(weekly(hashId(`${r.id}_day_${day}`), fill(t('notif_rt_title'), { title: r.title }), body, day, start, r.id, exact));
        if (opts.early) {
          const { time, dayShift } = minutesBefore(start, 10);
          notifications.push(weekly(hashId(`${r.id}_early_${day}`), fill(t('notif_rt_early_title'), { title: r.title }), fill(t('notif_rt_early_body'), { start }), shiftWeekday(day, dayShift), time, r.id, exact));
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
};
