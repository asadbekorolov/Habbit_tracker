// Guruh musobaqalari (G7) — sof funksiyalar (testlanadi: tests/groupChallenge.test.ts).
// Server faqat saqlaydi va yakun/maqsad xabarlarini yuboradi; natija shu
// yerda mavjud loglardan hisoblanadi.
import { addDays, diffDays, isoWeekdayOf } from "./date.ts";

export type ChallengeKind = "daily" | "team";
export type ChallengeStatus = "upcoming" | "active" | "ended";

export type Challenge = {
  id: string;
  group_id: string;
  title: string;
  kind: ChallengeKind | string;
  group_habit_id: string | null;
  target: number | null;
  start_date: string;
  end_date: string;
  created_by?: string | null;
  goal_reached_at?: string | null;
  finished_at?: string | null;
  group_habits?: { name?: string | null; emoji?: string | null; unit?: string | null; days_of_week?: number[] | null } | null;
};

export type ChallengeLog = { user_id: string; log_date: string; group_habit_id: string; reps?: number | null };

export const MAX_ACTIVE_CHALLENGES = 3;
export const MAX_CHALLENGE_DAYS = 90;

export function challengeStatus(c: Pick<Challenge, "start_date" | "end_date">, today: string): ChallengeStatus {
  if (today < c.start_date) return "upcoming";
  if (today > c.end_date) return "ended";
  return "active";
}

export function challengeLength(c: Pick<Challenge, "start_date" | "end_date">): number {
  return diffDays(c.start_date, c.end_date) + 1;
}

/** Faol — bugun bilan qolgan kunlar; boshlanmagan — boshlanishigacha kunlar */
export function daysLeft(c: Pick<Challenge, "start_date" | "end_date">, today: string): number {
  const s = challengeStatus(c, today);
  if (s === "upcoming") return diffDays(today, c.start_date);
  if (s === "active") return diffDays(today, c.end_date) + 1;
  return 0;
}

/** Musobaqadagi rejadagi kunlar (odat kunlari bo'yicha), `until` gacha */
export function scheduledDays(c: Pick<Challenge, "start_date" | "end_date">, days: number[] | null | undefined, until?: string): string[] {
  const last = until && until < c.end_date ? until : c.end_date;
  const set = days && days.length > 0 ? new Set(days) : null;
  const out: string[] = [];
  for (let d = c.start_date, guard = 0; d <= last && guard < 400; d = addDays(d, 1), guard++) {
    if (!set || set.has(isoWeekdayOf(d))) out.push(d);
  }
  return out;
}

function counts(c: Challenge, l: ChallengeLog): boolean {
  return l.log_date >= c.start_date && l.log_date <= c.end_date && (!c.group_habit_id || l.group_habit_id === c.group_habit_id);
}

const amount = (l: ChallengeLog) => Math.max(1, Number(l.reps) || 1);

/** Umumiy maqsad: muddat ichidagi miqdor (server _challenge_total bilan bir xil) */
export function teamTotal(c: Challenge, logs: readonly ChallengeLog[]): number {
  let sum = 0;
  for (const l of logs) if (counts(c, l)) sum += amount(l);
  return sum;
}

/** Kim qancha qo'shdi (faqat hozirgi a'zolar, ko'pi birinchi; 0 bo'lganlar yo'q) */
export function contributions(c: Challenge, logs: readonly ChallengeLog[], memberIds: readonly string[]): { userId: string; amount: number }[] {
  const members = new Set(memberIds);
  const by = new Map<string, number>();
  for (const l of logs) {
    if (!members.has(l.user_id) || !counts(c, l)) continue;
    by.set(l.user_id, (by.get(l.user_id) || 0) + amount(l));
  }
  return [...by.entries()]
    .map(([userId, a]) => ({ userId, amount: a }))
    .sort((a, b) => b.amount - a.amount || memberIds.indexOf(a.userId) - memberIds.indexOf(b.userId));
}

export type Standing = { userId: string; done: number; possible: number; total: number; rank: number };

/**
 * Kunlik musobaqa: har a'zo nechta rejadagi kunni bajardi. `possible` —
 * bugungacha (bugun ham) o'tgan rejadagi kunlar, `total` — butun muddat.
 * Teng natijada bir xil o'rin.
 */
export function dailyStandings(
  c: Challenge, logs: readonly ChallengeLog[], memberIds: readonly string[], today: string,
): Standing[] {
  const habitDays = c.group_habit_id ? c.group_habits?.days_of_week ?? null : null;
  const all = scheduledDays(c, habitDays);
  const plan = new Set(all);
  const possible = all.filter((d) => d <= today).length;
  const members = new Set(memberIds);
  const by = new Map<string, Set<string>>(memberIds.map((id) => [id, new Set()]));
  for (const l of logs) {
    if (!members.has(l.user_id) || !counts(c, l) || !plan.has(l.log_date)) continue;
    by.get(l.user_id)!.add(l.log_date);
  }
  const rows = memberIds
    .map((userId) => ({ userId, done: by.get(userId)!.size }))
    .sort((a, b) => b.done - a.done || memberIds.indexOf(a.userId) - memberIds.indexOf(b.userId));
  let prev = -1;
  let prevRank = 0;
  return rows.map((r, i) => {
    const rank = r.done === prev ? prevRank : i + 1;
    prev = r.done;
    prevRank = rank;
    return { ...r, possible, total: all.length, rank };
  });
}

/**
 * Ko'rsatiladiganlar: faol (tez tugaydigani birinchi), boshlanmagan, keyin
 * so'nggi `keepDays` ichida tugaganlar (natija kartasi).
 */
export function visibleChallenges<T extends Challenge>(list: readonly T[], today: string, keepDays = 7): T[] {
  const order: Record<ChallengeStatus, number> = { active: 0, upcoming: 1, ended: 2 };
  const from = addDays(today, -keepDays);
  return list
    .filter((c) => c.end_date >= from)
    .sort((a, b) => {
      const sa = challengeStatus(a, today), sb = challengeStatus(b, today);
      if (sa !== sb) return order[sa] - order[sb];
      if (sa === "active") return a.end_date.localeCompare(b.end_date);
      if (sa === "upcoming") return a.start_date.localeCompare(b.start_date);
      return b.end_date.localeCompare(a.end_date);
    });
}

/** Yangi musobaqaga joy bormi (server challenge_limit bilan bir xil) */
export function canAddChallenge(list: readonly Challenge[], today: string): boolean {
  return list.filter((c) => c.end_date >= today).length < MAX_ACTIVE_CHALLENGES;
}

/** Loglarni qaysi sanadan so'rash kerak (eng erta boshlanish) */
export function challengeLogsFrom(list: readonly Challenge[]): string | null {
  return list.reduce<string | null>((m, c) => (m === null || c.start_date < m ? c.start_date : m), null);
}
