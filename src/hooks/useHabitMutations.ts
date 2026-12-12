// Odat yaratish / tahrirlash / o'chirish / eslatma — yagona joyda
// (Bosh sahifa, odat tafsilotlari oynasi va Odatlarni boshqarish sahifasi).
import { useQueryClient } from '@tanstack/react-query';
import type { Habit } from '../services/supabase';
import { deleteHabit, updateHabit } from '../services/db';
import { notificationService, notifPrefsStore } from '../services/notificationService';
import { habitCache } from './queries';
import { useAddHabit } from './useAddHabit';
import { getHabitOrder, setHabitOrder } from '../utils/habitOrder';
import { trackEvent } from '../utils/analytics';

/** AddHabitModal.onAdd() qaytaradigan shakl */
export interface HabitFormData {
  name: string;
  emoji: string;
  type: 'positive' | 'negative';
  description?: string;
  target_value?: number;
  unit?: string;
  scheduledStart?: string;
  scheduledEnd?: string;
  reminder?: string;
  daysOfWeek?: number[];
}

const reminderKey = (habitId: string) => `reminder_${habitId}`;

/** Eslatma vaqti ("HH:MM") — qurilmada saqlanadi (mahalliy bildirishnoma). */
export function getHabitReminder(habitId: string): string | null {
  try { return localStorage.getItem(reminderKey(habitId)); } catch { return null; }
}

/**
 * Eslatma vaqtini saqlaydi; telefonga qo'yishni useHabitReminders bajaradi
 * (odat nomi va hafta kunlari bilan — dam kuni jiringlamaydi).
 * Xatolar: notif_unsupported (veb), notif_denied (ruxsat berilmadi).
 */
export async function setHabitReminder(habitId: string, time: string | null, uid?: string | null) {
  if (time) {
    if (!notificationService.supported()) throw new Error('notif_unsupported');
    // Ruxsat berilmasa eslatma ishlamaydi — "yoqilgan" deb saqlamaymiz
    const granted = await notificationService.initNotifications();
    if (!granted) throw new Error('notif_denied');
    try { localStorage.setItem(reminderKey(habitId), time); } catch { /* yo'q */ }
    // "Barcha eslatmalar" o'chiq bo'lsa — foydalanuvchi eslatma so'rayapti: yoqiladi
    if (uid) {
      const prefs = notifPrefsStore.get(uid);
      if (!prefs.enabled) notifPrefsStore.set(uid, { ...prefs, enabled: true });
    }
  } else {
    try { localStorage.removeItem(reminderKey(habitId)); } catch { /* yo'q */ }
    await notificationService.cancelHabitReminder(habitId);
  }
  notificationService.remindersChanged();
}

export function useHabitMutations(uid: string) {
  const queryClient = useQueryClient();
  const addMutation = useAddHabit();

  async function create(data: HabitFormData): Promise<Habit> {
    const habit = await addMutation.mutateAsync({ userId: uid, ...data });
    trackEvent('habit_created', { type: data.type }, uid);
    // Odat allaqachon yaratildi — eslatma qo'yilmasa ham xato deb ko'rsatmaymiz
    // (aks holda foydalanuvchi qayta bosib, ikkinchi nusxa yaratadi).
    if (data.reminder) await setHabitReminder(habit.id, data.reminder, uid).catch((e) => console.warn('reminder', e));
    return habit;
  }

  /**
   * @param previous tahrirlanayotgan odatning oldingi holati — hafta kunlari
   *   faqat o'zgarganda yuboriladi (052 hali qo'llanmagan bazada ham ishlaydi).
   */
  async function update(habitId: string, data: HabitFormData, previous?: Pick<Habit, "days_of_week">): Promise<Habit> {
    const prevDays = previous?.days_of_week;
    const sendDays = !!data.daysOfWeek && (data.daysOfWeek.length < 7 || (!!prevDays && prevDays.length < 7));
    const updated = await updateHabit(habitId, {
      name: data.name,
      emoji: data.emoji,
      description: data.description,
      target_value: data.target_value,
      unit: data.unit,
      scheduled_start: data.scheduledStart || null,
      scheduled_end: data.scheduledEnd || null,
      ...(sendDays ? { days_of_week: data.daysOfWeek } : {}),
      ...(data.type ? { type: data.type } : {}),
    } as any);
    habitCache.updated(queryClient, uid, { ...updated, id: habitId });
    // Odat allaqachon saqlandi — eslatma qo'yilmasa (ruxsat yo'q) tahrir xato emas
    await setHabitReminder(habitId, data.reminder || null, uid).catch((e) => console.warn('reminder', e));
    return updated;
  }

  async function remove(habitId: string): Promise<void> {
    await deleteHabit(habitId);
    await notificationService.cancelHabitReminder(habitId).catch(() => {});
    try { localStorage.removeItem(reminderKey(habitId)); } catch { /* yo'q */ }
    setHabitOrder(uid, getHabitOrder(uid).filter((id) => id !== habitId));
    habitCache.removed(queryClient, uid, habitId);
  }

  return { create, update, remove, isCreating: addMutation.isPending };
}
