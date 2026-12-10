// Guruh lentasi va turtki — sof funksiyalar (testlanadi: tests/groupFeed.test.ts).
// Lenta alohida jadvalsiz, mavjud loglardan yig'iladi: tasdiqlangan
// bajarilishlar + seriya bosqichlari ("7 kun ketma-ket").
import { addDays } from "./date.ts";
import type { ScoreLog } from "./groupScore.ts";

export type FeedLog = {
  id: string;
  user_id: string;
  log_date: string;
  created_at?: string | null;
  approved_at?: string | null;
  approval_status?: string | null;
  completed?: boolean | null;
  proof_path?: string | null;
  voice_path?: string | null;
  voice_seconds?: number | null;
  group_habits?: { name?: string | null; emoji?: string | null } | null;
};

export type FeedEvent =
  | { kind: "done"; key: string; logId: string; userId: string; date: string; at: string; habitName: string; habitEmoji: string | null; proofPath: string | null; voicePath: string | null; voiceSeconds: number | null }
  | { kind: "streak"; key: string; userId: string; date: string; at: string; streak: number };

export const REACTION_KINDS = ["fire", "clap", "strong"] as const;
export type ReactionKind = (typeof REACTION_KINDS)[number];

/** Ballga o'tadigan holat: tasdiqlangan, avtomatik yoki eski (bo'sh) */
export function isApprovedStatus(s: string | null | undefined): boolean {
  return s == null || s === "approved" || s === "auto";
}

/** Bugun belgilangan (rad etilmagan) — turtki kerak emas */
export function countsAsDoneToday(log: FeedLog, today: string): boolean {
  return log.log_date === today && log.completed !== false && log.approval_status !== "rejected";
}

/**
 * `day` bilan tugaydigan ketma-ket kunlar soni (day o'zi bo'lmasa — 0).
 * Dam kunlari (guruhda hech qaysi odat rejada yo'q) seriyani uzmaydi va
 * hisobga ham qo'shilmaydi.
 */
export function streakEndingOn(dates: Set<string>, day: string, isOffDay?: (d: string) => boolean): number {
  if (!dates.has(day)) return 0;
  let n = 0;
  let d = day;
  for (let guard = 0; guard < 3660; guard++) {
    if (dates.has(d)) n += 1;
    else if (!isOffDay?.(d)) break;
    d = addDays(d, -1);
  }
  return n;
}

export function isStreakMilestone(n: number): boolean {
  return [3, 7, 14, 21, 30, 50, 100].includes(n) || (n > 100 && n % 50 === 0);
}

/**
 * Lenta voqealari, yangisi birinchi. Faqat hozirgi a'zolar; bajarilish —
 * faqat tasdiqlangan. Seriya bosqichi — `days` ichidagi kunlar uchun
 * (odatda bugun va kecha), o'sha kuni bosqichga yetgan a'zolar.
 */
export function buildFeed(opts: {
  logs: FeedLog[];
  scoreLogs: ScoreLog[];
  memberIds: Iterable<string>;
  days: string[];
  isOffDay?: (d: string) => boolean;
}): FeedEvent[] {
  const members = new Set(opts.memberIds);
  const events: FeedEvent[] = [];

  for (const l of opts.logs) {
    if (!members.has(l.user_id) || l.completed === false || !isApprovedStatus(l.approval_status)) continue;
    events.push({
      kind: "done",
      key: `d:${l.id}`,
      logId: l.id,
      userId: l.user_id,
      date: l.log_date,
      at: l.approved_at || l.created_at || `${l.log_date}T00:00:00Z`,
      habitName: l.group_habits?.name || "",
      habitEmoji: l.group_habits?.emoji ?? null,
      proofPath: l.proof_path || null,
      voicePath: l.voice_path || null,
      voiceSeconds: l.voice_seconds ?? null,
    });
  }

  const byUser = new Map<string, Set<string>>();
  for (const s of opts.scoreLogs) {
    if (!members.has(s.user_id)) continue;
    let set = byUser.get(s.user_id);
    if (!set) byUser.set(s.user_id, (set = new Set()));
    set.add(s.log_date);
  }
  for (const day of opts.days) {
    for (const [userId, dates] of byUser) {
      const n = streakEndingOn(dates, day, opts.isOffDay);
      if (n > 0 && isStreakMilestone(n)) {
        // Bosqich o'sha kungi oxirgi bajarilishdan keyin ko'rinadi
        const last = events
          .filter((e) => e.kind === "done" && e.userId === userId && e.date === day)
          .reduce((m, e) => (e.at > m ? e.at : m), `${day}T00:00:00Z`);
        events.push({ kind: "streak", key: `s:${userId}:${day}`, userId, date: day, at: last + "~", streak: n });
      }
    }
  }

  return events.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

/** Bugun hali hech narsa belgilamagan a'zolar (o'zimdan tashqari) */
export function waitingMembers(memberIds: string[], logs: FeedLog[], today: string, me: string): string[] {
  const done = new Set(logs.filter((l) => countsAsDoneToday(l, today)).map((l) => l.user_id));
  return memberIds.filter((id) => id !== me && !done.has(id));
}

/** Reaksiyalar: logId → tur → foydalanuvchilar */
export type ReactionRow = { log_id: string; user_id: string; kind: string };
export type ReactionIndex = Record<string, Partial<Record<ReactionKind, string[]>>>;

export function indexReactions(rows: ReactionRow[]): ReactionIndex {
  const idx: ReactionIndex = {};
  for (const r of rows) {
    if (!(REACTION_KINDS as readonly string[]).includes(r.kind)) continue;
    const k = r.kind as ReactionKind;
    const byKind = (idx[r.log_id] ||= {});
    const list = (byKind[k] ||= []);
    if (!list.includes(r.user_id)) list.push(r.user_id);
  }
  return idx;
}

/** Optimistik almashtirish (server javobidan oldin) */
export function toggleReactionLocal(idx: ReactionIndex, logId: string, kind: ReactionKind, userId: string): ReactionIndex {
  const byKind = { ...(idx[logId] || {}) };
  const list = byKind[kind] || [];
  byKind[kind] = list.includes(userId) ? list.filter((u) => u !== userId) : [...list, userId];
  return { ...idx, [logId]: byKind };
}

/** Reyting ko'rinishi: kim kimni ko'radi */
export type RatingMode = "full" | "top3" | "self";

export function normalizeRatingMode(v: unknown): RatingMode {
  return v === "top3" || v === "self" ? v : "full";
}

/**
 * Ko'rinadigan reyting qatorlari. Sardor/co-admin — doim hammasi.
 * top3 — o'rni 1–3 bo'lganlar + o'zim; self — faqat o'zim.
 */
export function visibleRanking<T extends { userId: string; rank: number }>(rows: T[], mode: RatingMode, me: string, isAdmin: boolean): T[] {
  if (isAdmin || mode === "full") return rows;
  if (mode === "self") return rows.filter((r) => r.userId === me);
  return rows.filter((r) => r.rank <= 3 || r.userId === me);
}
