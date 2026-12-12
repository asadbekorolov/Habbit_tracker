// Maktab reytingi (G16, E7): institution_overview natijasidan sinflar
// reytingi. Sof funksiyalar — tests/schoolRanking.test.ts.
export type SchoolClassRow = {
  group_id: string; name: string; mine?: boolean; hidden?: boolean; members: number;
  planned: number; done: number; today_planned: number; today_done: number;
};
export type RankedClass = SchoolClassRow & { pct: number | null; todayPct: number | null; rank: number | null };

const pctOf = (done: number, planned: number) => (planned > 0 ? Math.round((Number(done) / Number(planned)) * 100) : null);

/** Foiz bo'yicha (son emas — kichik sinf ham teng raqobatlashadi). Teng foizda —
 *  bir xil o'rin; rejasi yo'q sinflar oxirida, o'rinsiz. */
export function rankClasses(rows: SchoolClassRow[]): RankedClass[] {
  const list = (rows || []).map((r) => ({
    ...r,
    members: Number(r.members) || 0,
    planned: Number(r.planned) || 0,
    done: Number(r.done) || 0,
    today_planned: Number(r.today_planned) || 0,
    today_done: Number(r.today_done) || 0,
    pct: pctOf(r.done, r.planned),
    todayPct: pctOf(r.today_done, r.today_planned),
    rank: null as number | null,
  }));
  list.sort((a, b) => {
    if (a.pct === null || b.pct === null) return a.pct === null ? (b.pct === null ? a.name.localeCompare(b.name) : 1) : -1;
    return b.pct - a.pct || b.members - a.members || a.name.localeCompare(b.name);
  });
  let prev: number | null = null, rank = 0;
  list.forEach((c, i) => {
    if (c.pct === null) return;
    if (c.pct !== prev) { rank = i + 1; prev = c.pct; }
    c.rank = rank;
  });
  return list;
}

/** Maktab bo'yicha umumiy: jami o'quvchi va o'rtacha foiz (rejaga tortilgan) */
export function schoolTotals(rows: SchoolClassRow[]): { members: number; pct: number | null; todayPct: number | null } {
  let m = 0, p = 0, d = 0, tp = 0, td = 0;
  for (const r of rows || []) {
    m += Number(r.members) || 0; p += Number(r.planned) || 0; d += Number(r.done) || 0;
    tp += Number(r.today_planned) || 0; td += Number(r.today_done) || 0;
  }
  return { members: m, pct: pctOf(d, p), todayPct: pctOf(td, tp) };
}

/** Kod: faqat harf/raqam, katta harf, 8 belgi */
export function normalizeSchoolCode(raw: string): string {
  return (raw || "").replace(/[^0-9a-z]/gi, "").toUpperCase().slice(0, 8);
}
