// G10 — guruh analitikasi va hisobot: a'zo issiqlik xaritasi (G1), odatlar
// holati (G2), davr hisoboti (E5). Sof funksiyalar; testlanadi:
// tests/groupInsights.test.ts.
import { addDays, diffDays } from "./date.ts";
import { isScheduledOn } from "./groupSchedule.ts";
import { weekStartOf } from "./weekdays.ts";
import type { SheetData } from "./xlsx.ts";

export type InsightHabit = { id: string; name: string; days_of_week?: number[] | null; from?: string | null };
export type InsightLog = { user_id: string; group_habit_id: string; log_date: string; approval_status?: string | null; completed?: boolean | null };
export type InsightMember = { id: string; since: string; name?: string };

/** Hisoblanadigan bajarilish: tasdiqlangan yoki avtomatik */
export function isDoneLog(l: InsightLog): boolean {
  return l.completed !== false && (l.approval_status == null || l.approval_status === "approved" || l.approval_status === "auto");
}

export function dayList(from: string, to: string): string[] {
  const n = diffDays(from, to);
  if (!(n >= 0)) return [];
  return Array.from({ length: n + 1 }, (_, i) => addDays(from, i));
}

const habitOn = (h: InsightHabit, date: string) => (!h.from || h.from <= date) && isScheduledOn(h, date);

/** user|habit|date -> log (bir odatga kuniga bitta) */
function indexLogs(logs: InsightLog[]): Map<string, InsightLog> {
  const m = new Map<string, InsightLog>();
  for (const l of logs) m.set(`${l.user_id}|${l.group_habit_id}|${l.log_date}`, l);
  return m;
}

// ─── G1: issiqlik xaritasi ────────────────────────────────────

export type HeatLevel = "before" | "off" | "none" | "partial" | "full";
export type HeatCell = { date: string; scheduled: number; done: number; level: HeatLevel };

export function memberHeatmap(member: InsightMember, habits: InsightHabit[], logs: InsightLog[], days: string[]): HeatCell[] {
  const idx = indexLogs(logs.filter((l) => l.user_id === member.id));
  return days.map((date) => {
    if (date < member.since) return { date, scheduled: 0, done: 0, level: "before" as const };
    const sched = habits.filter((h) => habitOn(h, date));
    if (sched.length === 0) return { date, scheduled: 0, done: 0, level: "off" as const };
    const done = sched.filter((h) => { const l = idx.get(`${member.id}|${h.id}|${date}`); return !!l && isDoneLog(l); }).length;
    return { date, scheduled: sched.length, done, level: done === 0 ? "none" as const : done >= sched.length ? "full" as const : "partial" as const };
  });
}

/** Xaritadagi umumiy foiz (rejadagi kunlar bo'yicha) */
export function heatmapPct(cells: HeatCell[]): number | null {
  const possible = cells.reduce((s, c) => s + c.scheduled, 0);
  return possible > 0 ? Math.round((cells.reduce((s, c) => s + c.done, 0) / possible) * 100) : null;
}

// ─── Hisob: kim, qaysi odat, qancha imkoniyat ────────────────

type Tally = { done: number; possible: number; pending: number; rejected: number };

function tally(members: InsightMember[], habits: InsightHabit[], logs: InsightLog[], from: string, to: string) {
  const idx = indexLogs(logs);
  const byMember = new Map<string, Tally & { activeDays: Set<string> }>();
  const byHabit = new Map<string, Tally>();
  for (const m of members) byMember.set(m.id, { done: 0, possible: 0, pending: 0, rejected: 0, activeDays: new Set() });
  for (const h of habits) byHabit.set(h.id, { done: 0, possible: 0, pending: 0, rejected: 0 });

  for (const date of dayList(from, to)) {
    for (const h of habits) {
      if (!habitOn(h, date)) continue;
      for (const m of members) {
        if (date < m.since) continue;
        const mt = byMember.get(m.id)!, ht = byHabit.get(h.id)!;
        mt.possible++; ht.possible++;
        const l = idx.get(`${m.id}|${h.id}|${date}`);
        if (!l || l.completed === false) continue;
        if (isDoneLog(l)) { mt.done++; ht.done++; mt.activeDays.add(date); }
        else if (l.approval_status === "pending") { mt.pending++; ht.pending++; }
        else if (l.approval_status === "rejected") { mt.rejected++; ht.rejected++; }
      }
    }
  }
  return { byMember, byHabit };
}

const pctOf = (done: number, possible: number) => (possible > 0 ? Math.round((done / possible) * 100) : null);

// ─── G2: odatlar holati ───────────────────────────────────────

export type HabitHealth = { id: string; name: string; pct: number | null; prevPct: number | null; trend: number | null; fading: boolean };

/** Oxirgi `window` kun va undan oldingi `window` kun; past yoki tez tushayotgan — "so'nmoqda" */
export function habitHealth(habits: InsightHabit[], logs: InsightLog[], members: InsightMember[], today: string, window = 14): HabitHealth[] {
  const cur = tally(members, habits, logs, addDays(today, -(window - 1)), today).byHabit;
  const prev = tally(members, habits, logs, addDays(today, -(2 * window - 1)), addDays(today, -window)).byHabit;
  return habits.map((h) => {
    const c = cur.get(h.id)!, p = prev.get(h.id)!;
    const pct = pctOf(c.done, c.possible);
    const prevPct = pctOf(p.done, p.possible);
    const trend = pct !== null && prevPct !== null ? pct - prevPct : null;
    const fading = pct !== null && (pct < 40 || (trend !== null && trend <= -20));
    return { id: h.id, name: h.name, pct, prevPct, trend, fading };
  }).sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101));
}

// ─── E5: davr hisoboti ───────────────────────────────────────

export type ReportPeriod = "this_week" | "last_week" | "this_month" | "last_month";

/** Davr: [from, to]; joriy davr bugun bilan tugaydi */
export function periodRange(kind: ReportPeriod, today: string): { from: string; to: string } {
  if (kind === "this_week") return { from: weekStartOf(today), to: today };
  if (kind === "last_week") { const ws = addDays(weekStartOf(today), -7); return { from: ws, to: addDays(ws, 6) }; }
  const monthStart = `${today.slice(0, 7)}-01`;
  if (kind === "this_month") return { from: monthStart, to: today };
  const lastEnd = addDays(monthStart, -1);
  return { from: `${lastEnd.slice(0, 7)}-01`, to: lastEnd };
}

export type ReportMemberRow = { id: string; name: string; done: number; possible: number; pct: number | null; pending: number; rejected: number; activeDays: number };
export type ReportHabitRow = { id: string; name: string; done: number; possible: number; pct: number | null };

export function buildReport(members: InsightMember[], habits: InsightHabit[], logs: InsightLog[], from: string, to: string) {
  const { byMember, byHabit } = tally(members, habits, logs, from, to);
  const rows: ReportMemberRow[] = members.map((m) => {
    const x = byMember.get(m.id)!;
    return { id: m.id, name: m.name || "", done: x.done, possible: x.possible, pct: pctOf(x.done, x.possible), pending: x.pending, rejected: x.rejected, activeDays: x.activeDays.size };
  }).sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || b.done - a.done || a.name.localeCompare(b.name));
  const habitRows: ReportHabitRow[] = habits.map((h) => {
    const x = byHabit.get(h.id)!;
    return { id: h.id, name: h.name, done: x.done, possible: x.possible, pct: pctOf(x.done, x.possible) };
  });
  return { rows, habitRows };
}

export type ReportLabels = {
  members: string; habits: string; n: string; member: string; habit: string; done: string; possible: string; pct: string;
  pending: string; rejected: string; activeDays: string; group: string; period: string;
};

/** Ikki varaq: a'zolar va odatlar; tepada guruh nomi va davr */
export function reportSheets(report: ReturnType<typeof buildReport>, L: ReportLabels, groupName: string, from: string, to: string): SheetData[] {
  const head = (cols: (string | number)[]) => cols;
  return [
    {
      name: L.members,
      widths: [5, 28, 12, 12, 10, 12, 12, 12],
      rows: [
        head([L.n, L.member, L.done, L.possible, L.pct, L.pending, L.rejected, L.activeDays]),
        ...report.rows.map((r, i) => [i + 1, r.name, r.done, r.possible, r.pct ?? "", r.pending, r.rejected, r.activeDays]),
        [],
        ["", `${L.group}: ${groupName}`],
        ["", `${L.period}: ${from} — ${to}`],
      ],
    },
    {
      name: L.habits,
      widths: [5, 28, 12, 12, 10],
      rows: [
        head([L.n, L.habit, L.done, L.possible, L.pct]),
        ...report.habitRows.map((h, i) => [i + 1, h.name, h.done, h.possible, h.pct ?? ""]),
      ],
    },
  ];
}
