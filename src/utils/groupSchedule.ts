// Guruh odatlari: hafta kunlari va tasdiqlash usuli (068) — sof funksiyalar.
import { isoWeekdayOf } from "./date.ts";
import { normalizeDays } from "./weekdays.ts";

export type ApprovalMode = "admin" | "peer" | "auto";

export function normalizeApprovalMode(v: unknown): ApprovalMode {
  return v === "peer" || v === "auto" ? v : "admin";
}

/** Odat shu sanada rejadami (kunlar bo'sh/yo'q — har kuni) */
export function isScheduledOn(habit: { days_of_week?: number[] | null }, date: string): boolean {
  return normalizeDays(habit.days_of_week).includes(isoWeekdayOf(date));
}

/** Guruh uchun dam kuni: hech qaysi faol odat rejada emas (odat yo'q — dam emas) */
export function makeIsOffDay(habits: { days_of_week?: number[] | null }[]): (date: string) => boolean {
  if (habits.length === 0) return () => false;
  const union = new Set(habits.flatMap((h) => normalizeDays(h.days_of_week)));
  return (date) => !union.has(isoWeekdayOf(date));
}

/**
 * Kunlar yorlig'i: har kuni — null; ketma-ket bo'lsa "Du–Ju", aks holda "Du, Ch, Ju".
 * `short` — DAYS_SHORT[lang] (0 = Yakshanba).
 */
export function daysLabel(days: number[] | null | undefined, short: string[]): string | null {
  const d = normalizeDays(days);
  if (d.length === 7) return null;
  const name = (iso: number) => short[iso % 7];
  const consecutive = d.length >= 3 && d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  return consecutive ? `${name(d[0])}–${name(d[d.length - 1])}` : d.map(name).join(", ");
}

/** Tekshirish ro'yxati: sardor — hammasi; a'zo — faqat "peer" odatlardagi boshqalarning belgisi */
export function reviewableItems<T extends { user_id: string; group_habit_id: string }>(
  pending: T[], habits: { id: string; approval_mode?: string | null }[], me: string, isAdmin: boolean,
): T[] {
  if (isAdmin) return pending;
  const peer = new Set(habits.filter((h) => normalizeApprovalMode(h.approval_mode) === "peer").map((h) => h.id));
  return pending.filter((p) => p.user_id !== me && peer.has(p.group_habit_id));
}

/** Rasm o'lchami: uzun tomoni ko'pi bilan `max` */
export function fitSize(w: number, h: number, max: number): { w: number; h: number } {
  if (w <= 0 || h <= 0) return { w: 0, h: 0 };
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * k), h: Math.round(h * k) };
}
