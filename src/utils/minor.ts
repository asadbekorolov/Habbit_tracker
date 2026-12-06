// Voyaga yetmaganlar himoyasi (G8 / E9): 16 yoshgacha profil doim yopiq,
// Telegram aloqa so'rovi yo'q. Server bilan bir xil qoida (070 _is_minor_by).
// Testlanadi: tests/groupKind.test.ts.
export const MINOR_AGE = 16;

export function isMinorProfile(
  p: { birth_date?: string | null; birth_year?: number | null } | null | undefined,
  today: string,
): boolean {
  if (!p) return false;
  if (p.birth_date) {
    const [y, m, d] = today.split("-").map(Number);
    const limit = `${String(y - MINOR_AGE).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    return p.birth_date.slice(0, 10) > limit;
  }
  if (p.birth_year) return Number(today.slice(0, 4)) - p.birth_year < MINOR_AGE;
  return false;
}
