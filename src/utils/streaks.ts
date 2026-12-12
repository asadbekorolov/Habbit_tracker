// Zanjir (streak) hisoblash — sof funksiya, sanalar "YYYY-MM-DD" (Toshkent).
// Bosh sahifa, Kundalik va odat tafsilotlari bir xil natija ko'rsatishi uchun yagona manba.
import { addDays, isoWeekdayOf } from './date.ts';

export interface StreakLog {
  habit_id: string;
  log_date: string;
  completed: boolean;
}

/** Hafta kunlari (1 = Dushanba ... 7 = Yakshanba); bo'sh/yo'q — har kuni. */
export type WeekSchedule = readonly number[] | null | undefined;

/** Shu kun odat uchun rejalashtirilganmi. */
export function isScheduledOn(schedule: WeekSchedule, date: string): boolean {
  if (!schedule || schedule.length === 0 || schedule.length >= 7) return true;
  return schedule.includes(isoWeekdayOf(date));
}

/**
 * Har bir odat uchun joriy zanjir.
 * - Bugun bajarilgan bo'lsa zanjir bugundan, aks holda kechadan sanaladi
 *   (bugun hali tugamagan — zanjir uzilmagan hisoblanadi).
 * - Muzlatilgan (streak freeze) kunlar zanjirni uzmaydi va sanaladi.
 * - Aqlli zanjir: odat faqat ma'lum kunlarga belgilangan bo'lsa (`schedules`),
 *   rejalashtirilmagan kunlar o'tkazib yuboriladi — zanjirni uzmaydi. Shunday
 *   kunda baribir bajarilgan bo'lsa, u ham sanaladi.
 * - `maxDays` — tarix oynasi (kalendar kunlarida).
 */
export function computeStreaks(params: {
  history: StreakLog[];
  completedToday: Iterable<string>;
  today: string;
  freezeDates?: Iterable<string>;
  maxDays?: number;
  schedules?: Readonly<Record<string, WeekSchedule>>;
  /** Kecha hali ochiq (09:00 gacha) — belgilanmagan kecha zanjirni hali uzmaydi */
  yesterdayOpen?: boolean;
}): Record<string, number> {
  const { history, completedToday, today, maxDays = 31, schedules = {}, yesterdayOpen = false } = params;
  const freeze = new Set(params.freezeDates ?? []);
  const byHabit = new Map<string, Set<string>>();
  const add = (id: string, d: string) => {
    let s = byHabit.get(id);
    if (!s) byHabit.set(id, (s = new Set()));
    s.add(d);
  };
  for (const l of history) if (l.completed) add(l.habit_id, l.log_date);
  for (const id of completedToday) add(id, today);

  const out: Record<string, number> = {};
  for (const [id, days] of byHabit) {
    const schedule = schedules[id];
    let streak = 0;
    let start = days.has(today) ? 0 : 1;
    if (start === 1 && yesterdayOpen && !days.has(addDays(today, -1))) start = 2;
    for (let i = start; i < maxDays; i++) {
      const ds = addDays(today, -i);
      if (days.has(ds)) { streak++; continue; }
      if (!isScheduledOn(schedule, ds)) continue; // dam olish kuni — zanjir uzilmaydi
      if (freeze.has(ds)) { streak++; continue; }
      break;
    }
    if (streak > 0) out[id] = streak;
  }
  return out;
}

// ─── Kunlik seriya (umumiy olov) ──────────────────────────────────────────
// Kamida bitta odat bajarilgan ketma-ket kunlar — nishonlardagi "eng uzun
// ketma-ketlik" (claim_badge_reward) bilan bir xil ta'rif, ustiga:
//  - muzlatilgan kunlar zanjirni uzmaydi va sanaladi;
//  - dam olish kuni (hech bir ijobiy odat rejalashtirilmagan) uzmaydi;
//  - bugun hali tugamagan: bajarilmagan bo'lsa zanjir kechadan sanaladi;
//  - kecha hali ochiq (09:00 gacha) va belgilanmagan bo'lsa — zanjir
//    uzilgan emas, lekin kechani belgilash kerak (`needsYesterday`).

export type DayMark = 'done' | 'freeze' | 'rest' | 'missed' | 'today';

export interface DayStreak {
  /** Joriy seriya (kunlar) */
  current: number;
  /** Bugun kamida 1 ta odat bajarilgan */
  doneToday: boolean;
  /** Kecha belgilanmagan, lekin hali ochiq — belgilansa seriya saqlanadi */
  needsYesterday: boolean;
  /** Oxirgi 7 kun (eng eskisidan bugungacha) */
  week: { date: string; mark: DayMark }[];
}

export function computeDayStreak(params: {
  activeDates: Iterable<string>;
  today: string;
  freezeDates?: Iterable<string>;
  isRestDay?: (date: string) => boolean;
  /** Kecha hali belgilash uchun ochiqmi (isTashkentDateOpen) */
  yesterdayOpen?: boolean;
  maxDays?: number;
}): DayStreak {
  const { today, isRestDay = () => false, yesterdayOpen = false, maxDays = 3650 } = params;
  const active = new Set(params.activeDates);
  const freeze = new Set(params.freezeDates ?? []);
  const doneToday = active.has(today);

  let current = 0;
  let skippedAt = -1; // kecha o'tkazilganda shu paytgacha sanalganlar
  for (let i = doneToday ? 0 : 1; i < maxDays; i++) {
    const ds = addDays(today, -i);
    if (active.has(ds) || freeze.has(ds)) { current++; continue; }
    if (isRestDay(ds)) continue;
    if (i === 1 && yesterdayOpen) { skippedAt = current; continue; }
    break;
  }
  // Kechadan oldingi zanjir bo'lsagina "kechani belgilang" ma'noli.
  const needsYesterday = skippedAt >= 0 && current > skippedAt;
  if (skippedAt >= 0 && !needsYesterday) current = skippedAt;

  const week: DayStreak['week'] = [];
  for (let i = 6; i >= 0; i--) {
    const date = addDays(today, -i);
    const mark: DayMark = active.has(date) ? 'done'
      : i === 0 ? 'today'
      : freeze.has(date) ? 'freeze'
      : isRestDay(date) ? 'rest'
      : 'missed';
    week.push({ date, mark });
  }
  return { current, doneToday, needsYesterday, week };
}

/** Alohida nishonlanadigan seriya marralari */
export function isStreakMilestone(n: number): boolean {
  return n === 3 || n === 7 || n === 14 || n === 21 || n === 30 || n === 50 || (n >= 100 && n % 50 === 0) || (n > 30 && n < 100 && n % 30 === 0);
}
