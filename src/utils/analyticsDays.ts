// Tahlil sahifasi uchun kunlik reja va bajarilgan — sof funksiyalar.
// Bosh sahifa bilan bir xil ta'rif: maxraj — shu kunga rejalashtirilgan,
// o'sha kunda mavjud bo'lgan faol ijobiy odatlar; surat — ulardan
// bajarilganlari (salbiy va o'chirilgan odatlar foizni buzmaydi).
import { addDays, getTashkentToday } from './date.ts';
import { isScheduledOn, type WeekSchedule } from './streaks.ts';

export interface DayHabit {
  id: string;
  type?: string | null;
  is_active?: boolean | null;
  days_of_week?: WeekSchedule;
  created_at?: string | null;
}
export interface DayLog { habit_id: string; log_date: string; completed: boolean | null }
export interface DayStat { planned: number; done: number }

/** Odat yaratilgan Toshkent kuni (yo'q bo'lsa — cheklovsiz) */
export function habitStartDay(h: Pick<DayHabit, 'created_at'>): string | null {
  if (!h.created_at) return null;
  const t = Date.parse(h.created_at);
  return Number.isFinite(t) ? getTashkentToday(new Date(t)) : null;
}

/** Shu kun odat hisobga kiradimi (faol, yaratilgan, rejalashtirilgan) */
export function isEligibleOn(h: DayHabit, date: string, start = habitStartDay(h)): boolean {
  if (h.is_active === false) return false;
  if (start && date < start) return false;
  return isScheduledOn(h.days_of_week, date);
}

/** from..to (ikkalasi ham kiradi) har kun uchun { planned, done } */
export function buildDayStats(habits: readonly DayHabit[], logs: readonly DayLog[], from: string, to: string): Record<string, DayStat> {
  const positive = habits.filter((h) => h.type !== 'negative' && h.is_active !== false);
  const starts = new Map(positive.map((h) => [h.id, habitStartDay(h)]));
  const byId = new Map(positive.map((h) => [h.id, h]));
  const doneSet = new Set<string>();
  for (const l of logs) if (l.completed && byId.has(l.habit_id)) doneSet.add(`${l.habit_id}|${l.log_date}`);

  const out: Record<string, DayStat> = {};
  for (let d = from; d <= to; d = addDays(d, 1)) {
    let planned = 0, done = 0;
    for (const h of positive) {
      if (!isEligibleOn(h, d, starts.get(h.id))) continue;
      planned++;
      if (doneSet.has(`${h.id}|${d}`)) done++;
    }
    out[d] = { planned, done };
  }
  return out;
}

/** Kun foizi (0..1); reja yo'q (dam olish) kuni — null */
export function dayRate(s: DayStat | undefined): number | null {
  if (!s || s.planned <= 0) return null;
  return Math.min(s.done, s.planned) / s.planned;
}

/** Odat bo'yicha: davrdagi hisobga kirgan kunlar va bajarilganlari */
export function habitPeriodStats(h: DayHabit, logs: readonly DayLog[], from: string, to: string): { eligible: number; done: number } {
  const start = habitStartDay(h);
  const doneDays = new Set(logs.filter((l) => l.habit_id === h.id && l.completed).map((l) => l.log_date));
  let eligible = 0, done = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    // Faollik bu yerda tekshirilmaydi (ro'yxat faqat faol odatlardan tuziladi)
    if (start && d < start) continue;
    if (!isScheduledOn(h.days_of_week, d)) continue;
    eligible++;
    if (doneDays.has(d)) done++;
  }
  return { eligible, done };
}

/** Eng uzun kunlik seriya (computeDayStreak qoidalari: muzlatish sanaladi, dam olish uzmaydi) */
export function bestDayStreak(params: {
  activeDates: Iterable<string>;
  freezeDates?: Iterable<string>;
  isRestDay?: (date: string) => boolean;
  from: string;
  to: string;
}): number {
  const { from, to, isRestDay = () => false } = params;
  const active = new Set(params.activeDates);
  const freeze = new Set(params.freezeDates ?? []);
  let best = 0, cur = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (active.has(d) || freeze.has(d)) { cur++; if (cur > best) best = cur; continue; }
    if (isRestDay(d)) continue;
    if (d === to) continue; // bugun hali tugamagan — seriyani uzmaydi
    cur = 0;
  }
  return best;
}
