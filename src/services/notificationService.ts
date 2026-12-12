// Qurilmadagi eslatmalar (kunlik eslatma + odat eslatmalari).
//
// Yagona kirish nuqtasi — syncReminders(): saqlangan sozlamalar va odatlar
// ro'yxatidan rejani yig'adi (utils/reminderPlan.ts) va telefondagi holat
// bilan solishtiradi. Reja o'zgargan yoki tizim eslatmalarni tashlab yuborgan
// bo'lsa — hammasini bekor qilib qayta qo'yadi. Shu sabab til, odat nomi,
// hafta kunlari, ruxsat yoki umumiy tugma o'zgarsa alohida kod kerak emas.
//
// Jadval `on: { hour, minute }` ko'rinishida: plagin har ishlagandan keyin
// keyingi kunni (yoki haftani) o'zi hisoblaydi va qurilma qayta yoqilganda
// to'g'ri tiklaydi. `at + every` ishlatilmaydi — u bilan oraliq "qo'yilgan
// paytdan birinchi jiringlashgacha" bo'lib qolardi.
import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor } from '@capacitor/core';
import { getT, loadLang } from '../utils/i18n';
import { currentLang } from '../utils/serviceT';
import { listHabitReminders } from '../utils/reminders';
import {
  DAILY_REMINDER_ID, LEGACY_DAILY_IDS, capWeekday, dailyReminderKind, habitReminderIds,
  parseTime, planHabitReminders, readNotifPrefs, reminderSignature,
  type NotifPrefs, type ReminderHabit,
} from '../utils/reminderPlan';
import { cleanHabitName } from '../components/HabitIcon';

/** Ruxsat berildi — push va eslatmalar qayta sozlanadi */
export const NOTIF_PERMISSION_EVENT = 'idrok:notif-permission';
/** Eslatma vaqti yoki umumiy tugma o'zgardi */
export const REMINDERS_CHANGED_EVENT = 'idrok:reminders-changed';

export type NotifPermission = 'granted' | 'denied' | 'prompt' | 'unsupported';

const CHANNEL_ID = 'habit-reminders';
const IDS_KEY = 'habit_notif_ids';
const SIG_KEY = 'habit_notif_sig';

/**
 * Bildirishnoma matnlari uchun tarjimon: foydalanuvchi tanlagan til
 * (localStorage "lang"). ru/en lug'ati alohida yuklanadi — avval kutiladi,
 * yuklanmasa getT o'zbekchaga qaytadi.
 */
export async function notifT() {
  const lang = currentLang();
  try { await loadLang(lang); } catch { /* o'zbekchada qolinadi */ }
  return getT(lang);
}

function emit(name: string) {
  try { window.dispatchEvent(new Event(name)); } catch { /* SSR / test */ }
}

/** "Barcha eslatmalar" tugmasi va kunlik eslatma vaqti (qurilmada, hisob bo'yicha) */
export const notifPrefsStore = {
  get(uid: string): NotifPrefs {
    try { return readNotifPrefs(localStorage.getItem(`notif_${uid}`)); } catch { return readNotifPrefs(null); }
  },
  set(uid: string, prefs: NotifPrefs) {
    try { localStorage.setItem(`notif_${uid}`, JSON.stringify(prefs)); } catch { /* yo'q */ }
    emit(REMINDERS_CHANGED_EVENT);
  },
};

let chain: Promise<unknown> = Promise.resolve();

async function doSync(uid: string, habits: ReminderHabit[]): Promise<number> {
  if (!Capacitor.isNativePlatform()) return 0;
  const prefs = notifPrefsStore.get(uid);
  const active = prefs.enabled && (await notificationService.permission()) === 'granted';
  const reminders = listHabitReminders(localStorage);
  const plan = active ? planHabitReminders(reminders, habits) : [];
  const daily = active ? prefs.time : null;
  const exact = active ? await notificationService.exactAllowed() : false;
  const sig = reminderSignature({ lang: currentLang(), exact, daily, plan });
  const wanted = [...(daily ? [DAILY_REMINDER_ID] : []), ...plan.map((p) => p.id)];

  // Tizim eslatmalarni tashlab yuborgan bo'lishi mumkin (majburiy to'xtatish,
  // batareya tejagichlar) — imzo bir xil bo'lsa ham haqiqiy holat tekshiriladi.
  let intact = false;
  try {
    const pending = new Set((await LocalNotifications.getPending()).notifications.map((n) => n.id));
    intact = wanted.every((id) => pending.has(id));
  } catch { intact = false; }
  let prevSig: string | null = null;
  try { prevSig = localStorage.getItem(SIG_KEY); } catch { /* yo'q */ }
  if (prevSig === sig && intact) return wanted.length;

  // Bekor qilish: oldin qo'yilganlar, eski versiya id'lari va qurilmadagi
  // barcha eslatma kalitlarining mumkin bo'lgan id'lari
  const cancel = new Set<number>(LEGACY_DAILY_IDS);
  try { (JSON.parse(localStorage.getItem(IDS_KEY) || '[]') as number[]).forEach((id) => cancel.add(id)); } catch { /* yo'q */ }
  for (const r of reminders) habitReminderIds(r.habitId).forEach((id) => cancel.add(id));
  try { await LocalNotifications.cancel({ notifications: [...cancel].map((id) => ({ id })) }); } catch { /* yo'q bo'lsa ham mayli */ }

  if (wanted.length) {
    await notificationService.createNotificationChannel();
    const t = await notifT();
    const base = {
      channelId: CHANNEL_ID,
      smallIcon: 'ic_stat_notification',
      iconColor: '#10B981',
      // Ruxsat bo'lmasa plagin "Budilnik va eslatmalar" sozlamasini ochib yuboradi —
      // shuning uchun aniq vaqt faqat ruxsat allaqachon berilganda so'raladi
      isExactNotification: exact,
    };
    const notifications: any[] = [];
    const d = parseTime(daily);
    if (d) {
      const kind = dailyReminderKind(d.hour);
      notifications.push({
        ...base,
        id: DAILY_REMINDER_ID,
        title: t(`anl_notif_${kind}_title`),
        body: t(`anl_notif_${kind}_body`),
        schedule: { on: { hour: d.hour, minute: d.minute, second: 0 }, allowWhileIdle: true },
        extra: { link: '' },
      });
    }
    for (const p of plan) {
      notifications.push({
        ...base,
        id: p.id,
        title: t('anl_notif_habit_title'),
        body: t('anl_notif_habit_body').split('{name}').join(cleanHabitName(p.name) || 'IDROK'),
        schedule: {
          on: { ...(p.weekday ? { weekday: capWeekday(p.weekday) } : {}), hour: p.hour, minute: p.minute, second: 0 },
          allowWhileIdle: true,
        },
        extra: { link: '', habitId: p.habitId },
      });
    }
    await LocalNotifications.schedule({ notifications });
  }
  try {
    localStorage.setItem(IDS_KEY, JSON.stringify(wanted));
    localStorage.setItem(SIG_KEY, sig);
  } catch { /* yo'q */ }
  return wanted.length;
}

export const notificationService = {
  /** Mahalliy eslatmalar faqat mobil ilovada ishlaydi */
  supported(): boolean {
    return Capacitor.isNativePlatform();
  },

  async permission(): Promise<NotifPermission> {
    if (!Capacitor.isNativePlatform()) return 'unsupported';
    try {
      const { display } = await LocalNotifications.checkPermissions();
      return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'prompt';
    } catch {
      return 'prompt';
    }
  },

  async initNotifications(): Promise<boolean> {
    const granted = await this.requestNotificationPermission();
    if (granted) await this.createNotificationChannel();
    return granted;
  },

  /** Kanal nomi joriy tilda (bir xil id bilan qayta yaratish nomni yangilaydi) */
  async createNotificationChannel() {
    if (!Capacitor.isNativePlatform()) return;
    try {
      const t = await notifT();
      await LocalNotifications.createChannel({
        id: CHANNEL_ID,
        name: t('anl_notif_channel_name'),
        description: t('anl_notif_channel_desc'),
        importance: 5,
        visibility: 1,
        vibration: true,
        sound: undefined,
      });
    } catch (err) {
      console.error('Failed to create notification channel:', err);
    }
  },

  /** Ruxsat so'raydi (kerak bo'lsa). Vebda — false: mahalliy eslatma yo'q. */
  async requestNotificationPermission(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return true;
      const result = await LocalNotifications.requestPermissions();
      const granted = result.display === 'granted';
      if (granted) emit(NOTIF_PERMISSION_EVENT);
      return granted;
    } catch (err) {
      console.error('Failed to request notification permission:', err);
      return false;
    }
  },

  /** Aniq vaqtda jiringlash ruxsati (Android 12+; 14+ da standart — berilmagan) */
  async exactAllowed(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    try {
      return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted';
    } catch {
      return false;
    }
  },

  /** "Budilnik va eslatmalar" tizim sozlamasini ochadi; qaytgach — holat */
  async requestExact(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    try {
      const granted = (await LocalNotifications.changeExactNotificationSetting()).exact_alarm === 'granted';
      emit(REMINDERS_CHANGED_EVENT);
      return granted;
    } catch {
      return false;
    }
  },

  /**
   * Telefondagi eslatmalarni reja bilan moslaydi. Chaqiruvlar navbat bilan
   * bajariladi — tez ketma-ket bosishda ikki moslash aralashib ketmaydi.
   * Qaytaradi: qo'yilgan eslatmalar soni.
   */
  syncReminders(uid: string, habits: ReminderHabit[]): Promise<number> {
    const run = chain.then(() => doSync(uid, habits));
    chain = run.catch(() => {});
    return run;
  },

  /** Eslatma kaliti o'zgardi — useHabitReminders qayta moslaydi */
  remindersChanged() {
    emit(REMINDERS_CHANGED_EVENT);
  },

  /** Odat o'chirilganda: barcha (kunlik va haftalik) eslatmalari */
  async cancelHabitReminder(habitId: string) {
    if (!Capacitor.isNativePlatform()) return;
    try {
      await LocalNotifications.cancel({ notifications: habitReminderIds(habitId).map((id) => ({ id })) });
    } catch (err) {
      console.error('Failed to cancel habit reminder:', err);
    }
  },

  /** Qaytaradi: yuborildimi (ruxsat yo'q yoki veb — false) */
  async sendTestNotificationNow(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    try {
      const t = await notifT();
      await this.createNotificationChannel();
      await LocalNotifications.schedule({
        notifications: [
          {
            title: t('st_notif_test'),
            body: t('anl_notif_test_body'),
            id: 1_900_000_000 + Math.floor(Math.random() * 100000),
            channelId: CHANNEL_ID,
            smallIcon: 'ic_stat_notification',
            iconColor: '#10B981',
            isExactNotification: false,
          },
        ],
      });
      return true;
    } catch (err) {
      console.error('Failed to send test notification:', err);
      return false;
    }
  },
};
