// Guruh reytingi — yagona ball ta'rifi: 1 ta tasdiqlangan bajarilish = 1 ball.
// (Haftalik sovrin ham shu tartibda aniqlanadi: serverdagi settle_group_week
// har tasdiqlangan logga teng ball beradi, durangda — ko'proq bajarilish,
// keyin ertaroq boshlagan.) Faqat hozirgi a'zolar reytingda.
import { addDays, isoWeekdayOf } from "./date.ts";

export type ScoreLog = { user_id: string; log_date: string };
export type RatingPeriod = "week" | "month" | "all";

/** Davr boshlanish sanasi (YYYY-MM-DD); "all" — null */
export function periodStart(period: RatingPeriod, today: string): string | null {
  if (period === "all") return null;
  if (period === "month") return `${today.slice(0, 7)}-01`;
  // Dushanba — hafta boshi
  return addDays(today, -(isoWeekdayOf(today) - 1));
}

export type RankRow = { userId: string; points: number; rank: number };

/**
 * A'zolarni davr bo'yicha tartiblaydi. Ballar teng bo'lsa — bir xil o'rin
 * (1, 2, 2, 4). Ball 0 bo'lganlar ham ro'yxatda (oxirida).
 */
export function rankMembers(memberIds: readonly string[], logs: readonly ScoreLog[], from: string | null): RankRow[] {
  const points = new Map<string, number>(memberIds.map((id) => [id, 0]));
  for (const l of logs) {
    if (!points.has(l.user_id)) continue;
    if (from && l.log_date < from) continue;
    points.set(l.user_id, (points.get(l.user_id) || 0) + 1);
  }
  const sorted = [...points.entries()]
    .map(([userId, p]) => ({ userId, points: p }))
    .sort((a, b) => b.points - a.points || memberIds.indexOf(a.userId) - memberIds.indexOf(b.userId));
  let prevPoints = -1;
  let prevRank = 0;
  return sorted.map((r, i) => {
    const rank = r.points === prevPoints ? prevRank : i + 1;
    prevPoints = r.points;
    prevRank = rank;
    return { ...r, rank };
  });
}
