// Ota-ona ko'rinishi (G15, E8): server hisobotidan (guardian_child_report)
// kunlik va umumiy ko'rsatkichlar. Sof funksiyalar — tests/guardianReport.test.ts.
import { addDays, getTashkentToday } from "./date.ts";
import { isScheduledOn } from "./groupSchedule.ts";

export type ReportHabit = { id: string; name: string; emoji?: string | null; days_of_week?: number[] | null; created_at: string; archived_at?: string | null };
export type ReportLog = { habit_id: string; date: string; status: string };
export type ReportGroup = { id: string; name: string; joined_at?: string | null; habits: ReportHabit[]; logs: ReportLog[] };
export type ChildReport = { today: string; from: string; name: string; groups: ReportGroup[] };

export type HabitDayState = "done" | "pending" | "rejected" | "todo" | "missed" | "off";
export type DayCell = { date: string; planned: number; done: number };
export type GroupSummary = {
  id: string;
  name: string;
  days: DayCell[];
  planned: number;
  done: number;
  pct: number | null;
  todayHabits: { id: string; name: string; emoji: string | null; state: HabitDayState }[];
};

const dayOf = (ts?: string | null) => (ts ? getTashkentToday(new Date(ts)) : "0000-01-01");

/** Odat shu kuni farzand uchun rejadami (qo'shilgandan, yaratilgandan keyin, arxivgacha) */
export function plannedOn(h: ReportHabit, date: string, joinedDay: string): boolean {
  if (date < joinedDay || date < dayOf(h.created_at)) return false;
  if (h.archived_at && date >= dayOf(h.archived_at)) return false;
  return isScheduledOn(h, date);
}

export function normalizeStatus(s: string): "done" | "pending" | "rejected" | "undone" {
  if (s === "approved" || s === "auto") return "done";
  if (s === "pending") return "pending";
  if (s === "rejected") return "rejected";
  return "undone";
}

export function summarizeGroup(g: ReportGroup, from: string, today: string): GroupSummary {
  const joinedDay = dayOf(g.joined_at);
  const status = new Map<string, string>();
  for (const l of g.logs) status.set(`${l.habit_id}|${l.date}`, normalizeStatus(l.status));

  const days: DayCell[] = [];
  let planned = 0, done = 0;
  for (let d = from; d <= today; d = addDays(d, 1)) {
    let p = 0, n = 0;
    for (const h of g.habits) {
      if (!plannedOn(h, d, joinedDay)) continue;
      p++;
      if (status.get(`${h.id}|${d}`) === "done") n++;
    }
    days.push({ date: d, planned: p, done: n });
    planned += p;
    done += n;
  }

  const todayHabits = g.habits
    .filter((h) => !h.archived_at || dayOf(h.archived_at) > today)
    .map((h) => {
      const s = status.get(`${h.id}|${today}`);
      const state: HabitDayState = !plannedOn(h, today, joinedDay) ? "off"
        : s === "done" ? "done" : s === "pending" ? "pending" : s === "rejected" ? "rejected" : "todo";
      return { id: h.id, name: h.name, emoji: h.emoji ?? null, state };
    });

  return { id: g.id, name: g.name, days, planned, done, pct: planned > 0 ? Math.round((done / planned) * 100) : null, todayHabits };
}

export function summarizeReport(r: ChildReport): GroupSummary[] {
  return (r.groups || []).map((g) => summarizeGroup(g, r.from, r.today));
}

/** Kod: faqat harf/raqam, katta harf, 10 belgi */
export function normalizeGuardianCode(raw: string): string {
  return (raw || "").replace(/[^0-9a-z]/gi, "").toUpperCase().slice(0, 10);
}

/** "ABCDE12345" -> "ABCDE-12345" (o'qish oson) */
export function formatGuardianCode(code: string): string {
  const c = normalizeGuardianCode(code);
  return c.length > 5 ? `${c.slice(0, 5)}-${c.slice(5)}` : c;
}
