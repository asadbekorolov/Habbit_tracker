// Guruh turi (G8): do'stlar yoki sinf. Sinfda sardor va co-adminlar
// (o'qituvchilar) — kuzatuvchi: reyting, seriya va turtkida qatnashmaydi.
// Testlanadi: tests/groupKind.test.ts.
import { addDays, diffDays } from "./date.ts";
import type { ScoreLog } from "./groupScore.ts";
import type { MemberSince } from "./groupStreak.ts";

export type GroupKind = "friends" | "class";

export function normalizeGroupKind(v: unknown): GroupKind {
  return v === "class" ? "class" : "friends";
}

/** Sinfdagi kuzatuvchilar (ega + co-adminlar); do'stlar guruhida — hech kim */
export function observerIds(kind: GroupKind, members: readonly { user_id: string; role?: string | null }[], ownerId: string): Set<string> {
  if (kind !== "class") return new Set();
  return new Set(members.filter((m) => m.user_id === ownerId || m.role === "admin").map((m) => m.user_id));
}

export type InactiveMember = { id: string; lastDate: string | null; days: number };

/**
 * `minDays` va undan ko'p kun tasdiqlangan bajarilishi yo'q a'zolar (eng
 * uzog'i birinchi). Yangi qo'shilganlar (minDays kundan kam) — hisobga olinmaydi.
 */
export function inactiveMembers(members: readonly MemberSince[], logs: readonly ScoreLog[], today: string, minDays = 3): InactiveMember[] {
  const last = new Map<string, string>();
  for (const l of logs) {
    if (l.log_date > today) continue;
    const prev = last.get(l.user_id);
    if (!prev || l.log_date > prev) last.set(l.user_id, l.log_date);
  }
  const cutoff = addDays(today, -minDays);
  const out: InactiveMember[] = [];
  for (const m of members) {
    const lastDate = last.get(m.id) || null;
    const ref = lastDate && lastDate > m.since ? lastDate : m.since;
    if (ref > cutoff) continue;
    out.push({ id: m.id, lastDate, days: diffDays(ref, today) });
  }
  return out.sort((a, b) => b.days - a.days);
}

/** Maktab uchun tayyor odat shablonlari (E6) */
export type HabitTemplate = {
  key: string;
  icon: string;
  type: "positive" | "negative";
  target: number;
  unit: string;
  days: number[];
};

export const SCHOOL_TEMPLATES: readonly HabitTemplate[] = [
  { key: "reading", icon: "BookOpen", type: "positive", target: 20, unit: "bet", days: [1, 2, 3, 4, 5, 6, 7] },
  { key: "homework", icon: "GraduationCap", type: "positive", target: 1, unit: "", days: [1, 2, 3, 4, 5, 6] },
  { key: "sport", icon: "Dumbbell", type: "positive", target: 20, unit: "daqiqa", days: [1, 2, 3, 4, 5, 6, 7] },
  { key: "sleep", icon: "Bed", type: "positive", target: 1, unit: "", days: [1, 2, 3, 4, 5, 6, 7] },
  { key: "screen", icon: "Smartphone", type: "negative", target: 1, unit: "", days: [1, 2, 3, 4, 5, 6, 7] },
  { key: "water", icon: "Droplets", type: "positive", target: 6, unit: "stakan", days: [1, 2, 3, 4, 5, 6, 7] },
];
