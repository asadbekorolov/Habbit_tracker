// Qurilmadagi eslatmalar rejasi (sof modul — test qilinadi).
//
// Eslatma vaqti qurilmada saqlanadi: "reminder_<habitId>" = "HH:MM"
// (utils/reminders.ts). Bu yerda shundan Android bildirishnomalari ro'yxati
// yig'iladi: har kuni bajariladigan odat — bitta kunlik eslatma, hafta kunlari
// belgilangan odat — har kuniga bittadan haftalik eslatma (dam kuni jiring-
// lamaydi). Vaqt — telefon soati bo'yicha.

export const DAILY_REMINDER_ID = 101;
/** Eski versiyalar qo'ygan kunlik eslatma id'lari — bekor qilishda tozalanadi */
export const LEGACY_DAILY_IDS = [101, 999999, 1001];

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export interface NotifPrefs { enabled: boolean; time: string }
export const DEFAULT_NOTIF_PREFS: NotifPrefs = { enabled: true, time: '21:00' };

export function parseTime(time: string | null | undefined): { hour: number; minute: number } | null {
  const m = TIME_RE.exec(time || '');
  return m ? { hour: Number(m[1]), minute: Number(m[2]) } : null;
}

/** "notif_<uid>" — yo'q yoki buzilgan bo'lsa standart (yoqilgan, 21:00) */
export function readNotifPrefs(raw: string | null | undefined): NotifPrefs {
  let v: any = null;
  try { v = raw ? JSON.parse(raw) : null; } catch { v = null; }
  return {
    enabled: typeof v?.enabled === 'boolean' ? v.enabled : DEFAULT_NOTIF_PREFS.enabled,
    time: parseTime(v?.time) ? v.time : DEFAULT_NOTIF_PREFS.time,
  };
}

/** Barqaror musbat id (Android int oralig'ida). Asosiy id eski versiya bilan bir xil. */
export function stableId(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = ((hash << 5) - hash) + input.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) % 2147483647;
}

/** Odatning barcha mumkin bo'lgan eslatma id'lari: kunlik + 7 ta haftalik */
export function habitReminderIds(habitId: string): number[] {
  return [stableId(habitId), ...[1, 2, 3, 4, 5, 6, 7].map((d) => stableId(`${habitId}_d${d}`))];
}

/** ISO hafta kuni (1 = Du … 7 = Ya) → Capacitor / java.util.Calendar (1 = Ya, 2 = Du … 7 = Sh) */
export function capWeekday(iso: number): number {
  return iso === 7 ? 1 : iso + 1;
}

export interface ReminderHabit { id: string; name: string; days_of_week?: readonly number[] | null; is_active?: boolean | null }

export interface PlannedReminder {
  id: number;
  habitId: string;
  name: string;
  hour: number;
  minute: number;
  /** ISO hafta kuni; yo'q — har kuni */
  weekday?: number;
}

/**
 * Faqat shu foydalanuvchining faol odatlari: boshqa hisobdan qolgan yoki
 * o'chirilgan odat kalitlari rejaga kirmaydi.
 */
export function planHabitReminders(reminders: { habitId: string; time: string }[], habits: ReminderHabit[]): PlannedReminder[] {
  const byId = new Map(habits.filter((h) => h.is_active !== false).map((h) => [h.id, h]));
  const out: PlannedReminder[] = [];
  for (const r of reminders) {
    const habit = byId.get(r.habitId);
    const t = parseTime(r.time);
    if (!habit || !t) continue;
    const days = [...new Set((habit.days_of_week || []).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort();
    if (days.length === 0 || days.length === 7) {
      out.push({ id: stableId(habit.id), habitId: habit.id, name: habit.name, ...t });
    } else {
      for (const d of days) out.push({ id: stableId(`${habit.id}_d${d}`), habitId: habit.id, name: habit.name, ...t, weekday: d });
    }
  }
  return out.sort((a, b) => a.id - b.id);
}

/** Kunlik eslatma matni: 04:00–11:59 ertalab, 12:00–17:59 kunduz, qolgani kech */
export function dailyReminderKind(hour: number): 'morning' | 'afternoon' | 'evening' {
  if (hour >= 4 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'evening';
}

/** Reja o'zgarmagan bo'lsa qayta qo'yilmaydi */
export function reminderSignature(input: { lang: string; exact: boolean; daily: string | null; plan: PlannedReminder[] }): string {
  return JSON.stringify([input.lang, input.exact ? 1 : 0, input.daily, input.plan.map((p) => [p.id, p.name, p.hour, p.minute, p.weekday ?? 0])]);
}
