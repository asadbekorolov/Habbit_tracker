// G11 — jamoalar musobaqasi (D6), guruh tendensiyasi (G3), nishonlar (D8).
// Sof funksiyalar; testlanadi: tests/groupCompete.test.ts.
// Bajarilish — tasdiqlangan loglar (ScoreLog); har a'zo-kun uchun rejadagi
// odatlar sonidan oshmaydi. Foiz — bajarilgan / rejada.
import { addDays, diffDays } from "./date.ts";
import { isScheduledOn } from "./groupSchedule.ts";
import { weekStartOf } from "./weekdays.ts";
import type { ScoreLog } from "./groupScore.ts";

export type CompeteHabit = { id: string; days_of_week?: number[] | null; from?: string | null };
export type CompeteMember = { id: string; since: string };

const scheduledCount = (habits: readonly CompeteHabit[], date: string) =>
  habits.filter((h) => (!h.from || h.from <= date) && isScheduledOn(h, date)).length;

function countByMemberDay(logs: readonly ScoreLog[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of logs) { const k = `${l.user_id}|${l.log_date}`; m.set(k, (m.get(k) || 0) + 1); }
  return m;
}

/** A'zoning davrdagi bajarilgani va rejadagisi */
function memberTally(m: CompeteMember, habits: readonly CompeteHabit[], counts: Map<string, number>, from: string, to: string) {
  let done = 0, possible = 0;
  const start = m.since > from ? m.since : from;
  for (let d = start, guard = 0; d <= to && guard < 3700; d = addDays(d, 1), guard++) {
    const n = scheduledCount(habits, d);
    if (n === 0) continue;
    possible += n;
    done += Math.min(n, counts.get(`${m.id}|${d}`) || 0);
  }
  return { done, possible };
}

const pctOf = (done: number, possible: number) => (possible > 0 ? Math.round((done / possible) * 100) : null);

// ─── D6: jamoalar musobaqasi ──────────────────────────────────

export type CompeteTeam = { id: string; name: string; emoji?: string | null; memberIds: string[] };
export type TeamStanding = { id: string; name: string; emoji?: string | null; pct: number | null; size: number; rank: number | null };

/**
 * Jamoa foizi — a'zolar foizlarining o'rtachasi (son bilan emas: katta jamoa
 * ustun bo'lmasin). Rejasi yo'q a'zo hisobga olinmaydi. Teng foiz — bir xil o'rin.
 */
export function teamStandings(
  teams: readonly CompeteTeam[], members: readonly CompeteMember[], habits: readonly CompeteHabit[],
  logs: readonly ScoreLog[], from: string, to: string,
): TeamStanding[] {
  const counts = countByMemberDay(logs.filter((l) => l.log_date >= from && l.log_date <= to));
  const byId = new Map(members.map((m) => [m.id, m]));
  const rows = teams.map((t) => {
    const pcts = t.memberIds
      .map((id) => byId.get(id))
      .filter((m): m is CompeteMember => !!m)
      .map((m) => { const x = memberTally(m, habits, counts, from, to); return x.possible > 0 ? x.done / x.possible : null; })
      .filter((p): p is number => p !== null);
    const size = t.memberIds.filter((id) => byId.has(id)).length;
    const pct = pcts.length ? Math.round((pcts.reduce((s, p) => s + p, 0) / pcts.length) * 100) : null;
    return { id: t.id, name: t.name, emoji: t.emoji, pct, size, rank: null as number | null };
  }).sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || a.name.localeCompare(b.name));
  let prev: number | null = null, prevRank = 0;
  rows.forEach((r, i) => {
    if (r.pct === null) return;
    r.rank = r.pct === prev ? prevRank : i + 1;
    prev = r.pct; prevRank = r.rank;
  });
  return rows;
}

// ─── G3: tendensiya ───────────────────────────────────────────

export type TrendWeek = { weekStart: string; pct: number | null; partial: boolean };

/** Oxirgi `weeks` hafta (joriy — bugungacha), guruh bo'yicha bajarilish foizi */
export function weeklyTrend(
  members: readonly CompeteMember[], habits: readonly CompeteHabit[], logs: readonly ScoreLog[], today: string, weeks = 8,
): TrendWeek[] {
  const counts = countByMemberDay(logs);
  const thisWeek = weekStartOf(today);
  const out: TrendWeek[] = [];
  for (let k = weeks - 1; k >= 0; k--) {
    const ws = addDays(thisWeek, -7 * k);
    const we = k === 0 ? today : addDays(ws, 6);
    let done = 0, possible = 0;
    for (const m of members) { const x = memberTally(m, habits, counts, ws, we); done += x.done; possible += x.possible; }
    out.push({ weekStart: ws, pct: pctOf(done, possible), partial: k === 0 });
  }
  return out;
}

/** Tendensiya: tugagan oxirgi hafta oldingisiga nisbatan (punkt) */
export function trendDelta(weeks: readonly TrendWeek[]): number | null {
  const full = weeks.filter((w) => !w.partial && w.pct !== null);
  if (full.length < 2) return null;
  return (full[full.length - 1].pct as number) - (full[full.length - 2].pct as number);
}

// ─── D8: nishonlar ────────────────────────────────────────────

export type BadgeKey = "together_30" | "together_100" | "together_365" | "total_100" | "total_1000" | "total_10000" | "perfect_week";
export const TOGETHER_STEPS = [30, 100, 365] as const;
export const TOTAL_STEPS = [100, 1000, 10000] as const;

export function isBadgeKey(v: unknown): v is BadgeKey {
  return typeof v === "string" && /^(together_(30|100|365)|total_(100|1000|10000)|perfect_week)$/.test(v);
}

export type BadgeRow = { badge: string; period?: string | null; earned_at: string };
export type BadgeView = {
  key: BadgeKey;
  earned: boolean;
  count: number;          // mukammal hafta necha marta
  last: string | null;    // oxirgi olingan sana (earned_at yoki hafta)
  progress?: { value: number; target: number };
};

/**
 * Ko'rinish: har turdan olinganlar + keyingi (qulflangan, progress bilan).
 * Mukammal hafta — doim (soni bilan). `ageDays` — guruh yoshi, `total` — jami bajarilish.
 */
export function badgeViews(rows: readonly BadgeRow[], ageDays: number, total: number, memberCount: number): BadgeView[] {
  const has = new Map<string, BadgeRow>();
  for (const r of rows) if (!has.has(r.badge) || (has.get(r.badge)!.earned_at < r.earned_at)) has.set(r.badge, r);
  const out: BadgeView[] = [];
  const family = (prefix: "together" | "total", steps: readonly number[], value: number) => {
    let next = true;
    for (const n of steps) {
      const key = `${prefix}_${n}` as BadgeKey;
      const r = has.get(key);
      if (r) out.push({ key, earned: true, count: 1, last: r.earned_at });
      else if (next) { out.push({ key, earned: false, count: 0, last: null, progress: { value: Math.max(0, Math.min(value, n)), target: n } }); next = false; }
    }
  };
  family("together", TOGETHER_STEPS, memberCount >= 2 ? ageDays : 0);
  family("total", TOTAL_STEPS, total);
  const weeks = rows.filter((r) => r.badge === "perfect_week");
  const lastWeek = weeks.reduce<string | null>((m, r) => (r.period && (!m || r.period > m) ? r.period : m), null);
  out.push({ key: "perfect_week", earned: weeks.length > 0, count: weeks.length, last: lastWeek });
  return out;
}

/** Guruh yoshi (kun) */
export function groupAgeDays(createdDate: string, today: string): number {
  return Math.max(0, diffDays(createdDate, today));
}
