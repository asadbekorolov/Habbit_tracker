// Guruh seriyasi (D4) va haftalik xulosa (D7) — sof funksiyalar
// (testlanadi: tests/groupChallenge.test.ts). Faqat tasdiqlangan loglar
// (ScoreLog) va hozirgi a'zolar; a'zo qo'shilgan kunidan oldin talab qilinmaydi.
import { addDays } from "./date.ts";
import type { ScoreLog } from "./groupScore.ts";

export type MemberSince = { id: string; since: string };

function byDate(logs: readonly ScoreLog[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const l of logs) {
    let s = map.get(l.log_date);
    if (!s) map.set(l.log_date, (s = new Set()));
    s.add(l.user_id);
  }
  return map;
}

/** Kun "to'liq": o'sha kuni a'zo bo'lgan hamma kamida bitta odat bajargan */
export function makeDayComplete(members: readonly MemberSince[], logs: readonly ScoreLog[]) {
  const map = byDate(logs);
  return (day: string): boolean => {
    const required = members.filter((m) => m.since <= day);
    if (required.length === 0) return false;
    const done = map.get(day);
    return !!done && required.every((m) => done.has(m.id));
  };
}

export type GroupStreak = { current: number; todayDone: number; todayNeeded: number; todayComplete: boolean };

/**
 * Hamma bajargan kunlar ketma-ket. Bugun hali to'liq bo'lmasa — seriya
 * kechagacha (kun tugamaguncha uzilmaydi). Dam kunlari uzmaydi.
 */
export function groupStreak(opts: {
  members: readonly MemberSince[];
  logs: readonly ScoreLog[];
  today: string;
  isOffDay?: (d: string) => boolean;
}): GroupStreak {
  const { members, logs, today, isOffDay } = opts;
  const complete = makeDayComplete(members, logs);
  const todayDoneSet = byDate(logs).get(today) || new Set<string>();
  const required = members.filter((m) => m.since <= today);
  const off = isOffDay?.(today) ?? false;
  const todayComplete = complete(today);
  const earliest = members.reduce<string | null>((m, x) => (m === null || x.since < m ? x.since : m), null);

  let current = 0;
  let d = todayComplete ? today : addDays(today, -1);
  for (let guard = 0; earliest && d >= earliest && guard < 3660; guard++, d = addDays(d, -1)) {
    if (complete(d)) current += 1;
    else if (!isOffDay?.(d)) break;
  }
  return {
    current,
    todayDone: required.filter((m) => todayDoneSet.has(m.id)).length,
    todayNeeded: off ? 0 : required.length,
    todayComplete,
  };
}

export type WeekSummary = {
  weekStart: string;
  weekEnd: string;
  total: number;
  prevTotal: number;
  activeCount: number;
  memberCount: number;
  top: { userId: string; points: number } | null;
  improved: { userId: string; delta: number } | null;
  perfectDays: number;
};

/**
 * Tugagan hafta xulosasi (`weekStart` — o'sha haftaning dushanbasi).
 * "Eng ko'p o'sgan" — o'tgan haftaga nisbatan, g'olibdan boshqa a'zo.
 */
export function weekSummary(opts: {
  members: readonly MemberSince[];
  logs: readonly ScoreLog[];
  weekStart: string;
}): WeekSummary {
  const { members, logs, weekStart } = opts;
  const weekEnd = addDays(weekStart, 6);
  const prevStart = addDays(weekStart, -7);
  const ids = new Set(members.map((m) => m.id));
  const cur = new Map<string, number>();
  const prev = new Map<string, number>();
  for (const l of logs) {
    if (!ids.has(l.user_id)) continue;
    if (l.log_date >= weekStart && l.log_date <= weekEnd) cur.set(l.user_id, (cur.get(l.user_id) || 0) + 1);
    else if (l.log_date >= prevStart && l.log_date < weekStart) prev.set(l.user_id, (prev.get(l.user_id) || 0) + 1);
  }
  const order = members.map((m) => m.id);
  const sum = (m: Map<string, number>) => [...m.values()].reduce((s, v) => s + v, 0);

  let top: WeekSummary["top"] = null;
  for (const id of order) {
    const p = cur.get(id) || 0;
    if (p > 0 && (!top || p > top.points)) top = { userId: id, points: p };
  }
  let improved: WeekSummary["improved"] = null;
  for (const id of order) {
    if (id === top?.userId) continue;
    const delta = (cur.get(id) || 0) - (prev.get(id) || 0);
    if (delta > 0 && (!improved || delta > improved.delta)) improved = { userId: id, delta };
  }

  const complete = makeDayComplete(members, logs);
  let perfectDays = 0;
  for (let i = 0; i < 7; i++) if (complete(addDays(weekStart, i))) perfectDays += 1;

  return {
    weekStart, weekEnd,
    total: sum(cur),
    prevTotal: sum(prev),
    activeCount: cur.size,
    memberCount: members.filter((m) => m.since <= weekEnd).length,
    top, improved, perfectDays,
  };
}
