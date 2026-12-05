// "Bugungi kun" jadvali: kun tartibi bloklari va vaqti belgilangan odatlar
// bitta vaqt chizig'ida. Sof modul (React'siz) — node testlari bilan tekshiriladi.
//
// Odatga bog'langan band (routine_items.habit_id) bajarilganligini odatning
// bugungi logidan oladi — yagona manba. Erkin vazifa — o'z belgisidan.
import type { Habit, Routine, RoutineItem } from '../services/supabase';

export type PlanStatus = 'done' | 'now' | 'upcoming' | 'past';

export interface PlanItem {
  item: RoutineItem;
  /** Bog'langan odat (o'chirilgan/yo'q bo'lsa — null) */
  habit: Habit | null;
  done: boolean;
}

export interface PlanBlock {
  kind: 'block';
  key: string;
  routine: Routine;
  start: string;
  end: string;
  items: PlanItem[];
  done: number;
  total: number;
  status: PlanStatus;
}

export interface PlanHabit {
  kind: 'habit';
  key: string;
  habit: Habit;
  start: string;
  end: string | null;
  done: boolean;
  status: PlanStatus;
}

export type PlanEntry = PlanBlock | PlanHabit;

export interface DayPlan {
  entries: PlanEntry[];
  /** Hozir davom etayotgan yozuv */
  current: PlanEntry | null;
  /** Navbatdagi (hali boshlanmagan) yozuv */
  next: PlanEntry | null;
  /** "Hozir" chizig'i shu indeksdagi yozuvdan oldin turadi (entries.length — oxirida) */
  nowIndex: number;
}

export interface DayPlanInput {
  routines: Routine[];
  habits: Habit[];
  /** Bugun bajarilgan odatlar */
  doneHabitIds: ReadonlySet<string>;
  /** Toshkent vaqti "HH:MM" */
  nowHM: string;
  /** 1 = Dushanba … 7 = Yakshanba */
  weekday: number;
}

export const hm = (t: string | null | undefined) => (t || '').slice(0, 5);

export function toMinutes(t: string): number {
  const [h, m] = hm(t).split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

/** Davomiylik (daqiqa); tunni kesib o'tsa ham to'g'ri (23:00–06:00 = 420) */
export function durationMinutes(start: string, end: string): number {
  const d = toMinutes(end) - toMinutes(start);
  return d > 0 ? d : d + 24 * 60;
}

function isWithin(now: string, start: string, end: string): boolean {
  if (!end || start === end) return false;
  return start < end ? now >= start && now < end : now >= start || now < end;
}

const scheduledToday = (days: number[] | null | undefined, weekday: number) =>
  !days || days.length === 0 || days.includes(weekday);

function timeStatus(now: string, start: string, end: string | null, done: boolean): PlanStatus {
  if (done) return 'done';
  if (end && isWithin(now, start, end)) return 'now';
  if (!end && now >= start && toMinutes(now) - toMinutes(start) < 30) return 'now';
  return now < start ? 'upcoming' : 'past';
}

export function buildDayPlan({ routines, habits, doneHabitIds, nowHM, weekday }: DayPlanInput): DayPlan {
  const habitById = new Map(habits.map((h) => [h.id, h]));
  const entries: PlanEntry[] = [];
  const habitsInBlocks = new Set<string>();

  for (const routine of routines) {
    if (!routine.is_active || !scheduledToday(routine.days_of_week, weekday)) continue;
    const start = hm(routine.time_start);
    const end = hm(routine.time_end);
    const items: PlanItem[] = (routine.items || [])
      .slice()
      .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
      .map((item) => {
        const habit = item.habit_id ? habitById.get(item.habit_id) ?? null : null;
        if (habit) habitsInBlocks.add(habit.id);
        const done = habit ? doneHabitIds.has(habit.id) : !!item.is_completed_today;
        return { item, habit, done };
      });
    const done = items.filter((i) => i.done).length;
    const total = items.length;
    entries.push({
      kind: 'block', key: `r:${routine.id}`, routine, start, end, items, done, total,
      status: timeStatus(nowHM, start, end, total > 0 && done === total),
    });
  }

  for (const habit of habits) {
    if (!habit.scheduled_start || habitsInBlocks.has(habit.id)) continue;
    if (!scheduledToday(habit.days_of_week, weekday)) continue;
    const start = hm(habit.scheduled_start);
    const end = habit.scheduled_end ? hm(habit.scheduled_end) : null;
    const done = doneHabitIds.has(habit.id);
    entries.push({ kind: 'habit', key: `h:${habit.id}`, habit, start, end, done, status: timeStatus(nowHM, start, end, done) });
  }

  entries.sort((a, b) => a.start.localeCompare(b.start) || (a.kind === 'block' ? -1 : 1));

  const current = entries.find((e) => e.status === 'now') ?? null;
  const next = entries.find((e) => e.status === 'upcoming' && e.start > nowHM) ?? null;
  let nowIndex = entries.findIndex((e) => e.start > nowHM);
  if (nowIndex === -1) nowIndex = entries.length;
  return { entries, current, next, nowIndex };
}

// ─── Kunlar ─────────────────────────────────────────────────────────────
export type DayPreset = 'every' | 'weekdays' | 'weekend' | 'custom';

export const DAY_PRESETS: Record<Exclude<DayPreset, 'custom'>, number[]> = {
  every: [1, 2, 3, 4, 5, 6, 7],
  weekdays: [1, 2, 3, 4, 5],
  weekend: [6, 7],
};

export function dayPresetOf(days: number[] | null | undefined): DayPreset {
  const key = [...new Set(days || [])].sort().join(',');
  for (const [preset, list] of Object.entries(DAY_PRESETS)) if (list.join(',') === key) return preset as DayPreset;
  return 'custom';
}

// ─── Blok nomidan vaqt va ikonka taklifi ────────────────────────────────
export interface BlockSuggestion {
  start: string;
  end: string;
  icon: string;
  days: number[];
}

const BLOCK_RULES: ReadonlyArray<readonly [RegExp, BlockSuggestion]> = [
  [/uyqu|uxla|sleep|bed\b|уйқу|сон|сна\b|спать/, { start: '22:30', end: '23:00', icon: 'Bed', days: DAY_PRESETS.every }],
  [/tush(lik)?\b|lunch|обед|тушлик/, { start: '13:00', end: '14:00', icon: 'Utensils', days: DAY_PRESETS.every }],
  [/sport|mashq|gym|workout|trenir|тренир|спорт|машқ/, { start: '18:00', end: '19:00', icon: 'Dumbbell', days: DAY_PRESETS.every }],
  [/kitob|read|book|чтени|книг|китоб/, { start: '20:30', end: '21:00', icon: 'BookOpen', days: DAY_PRESETS.every }],
  [/dars|o'qish|study|lesson|university|universitet|учеб|урок|дарс/, { start: '15:00', end: '17:00', icon: 'GraduationCap', days: DAY_PRESETS.weekdays }],
  [/(?:^|\s)ish(?:\s|$|lar|da|ga|xona)|fokus|focus|work|офис|office|работ|фокус/, { start: '09:00', end: '13:00', icon: 'Briefcase', days: DAY_PRESETS.weekdays }],
  [/kech|evening|night|tun|вечер|кеч/, { start: '21:30', end: '23:00', icon: 'Moon', days: DAY_PRESETS.every }],
  [/tong|ertalab|erta|morning|утр|тонг|эрта/, { start: '06:30', end: '08:00', icon: 'Sunrise', days: DAY_PRESETS.every }],
];

export function suggestBlock(title: string | null | undefined): BlockSuggestion | null {
  const n = (title || '').toLowerCase().replace(/[‘’ʻʼ`´]/g, "'").trim();
  if (n.length < 2) return null;
  for (const [re, s] of BLOCK_RULES) if (re.test(n)) return s;
  return null;
}

// ─── Eslatmalar ─────────────────────────────────────────────────────────
/** Eslatmalarni qayta qo'yish kerakmi — shu imzo o'zgarganda */
export function routineNotificationSignature(routines: Routine[], extra = ''): string {
  return JSON.stringify([
    extra,
    ...routines
      .map((r) => [r.id, r.title, hm(r.time_start), hm(r.time_end), [...(r.days_of_week || [])].sort(), !!r.is_active, (r.items || []).length])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  ]);
}

/** "HH:MM" dan N daqiqa oldingi vaqt va hafta kuni siljishi (00:05 − 10 = kecha 23:55) */
export function minutesBefore(time: string, minutes: number): { time: string; dayShift: number } {
  let total = toMinutes(time) - minutes;
  let dayShift = 0;
  while (total < 0) { total += 24 * 60; dayShift -= 1; }
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return { time: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`, dayShift };
}

/** ISO hafta kunini siljitish (1..7 ichida aylanadi) */
export const shiftWeekday = (day: number, shift: number) => ((((day - 1 + shift) % 7) + 7) % 7) + 1;

// ─── Odatlar bilan bog'lash ─────────────────────────────────────────────
/** Boshlanish vaqti blok oralig'iga tushadigan odatlar (blokka taklif qilish uchun) */
export function habitsInWindow(habits: Habit[], start: string, end: string): Habit[] {
  const s = hm(start);
  const e = hm(end);
  return habits
    .filter((h) => {
      if (!h.scheduled_start) return false;
      const t = hm(h.scheduled_start);
      return s < e ? t >= s && t < e : t >= s || t < e;
    })
    .sort((a, b) => hm(a.scheduled_start).localeCompare(hm(b.scheduled_start)));
}

/** Odatga bog'langan bandlarning bajarilganligini odat logidan oladi */
export function withHabitCompletion(routines: Routine[], doneHabitIds: ReadonlySet<string>): Routine[] {
  return routines.map((r) => ({
    ...r,
    items: (r.items || []).map((it) => (it.habit_id ? { ...it, is_completed_today: doneHabitIds.has(it.habit_id) } : it)),
  }));
}
