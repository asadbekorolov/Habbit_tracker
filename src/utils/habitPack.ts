// Odatlar to'plami havolasi: /p/KOD (va ixtiyoriy ?ref=TAKLIF_KODI).
// /p/ — Android App Links uchun alohida yo'l: ilova o'rnatilgan bo'lsa havola
// to'g'ridan-to'g'ri ilovada ochiladi. Eski ?pack=KOD havolalari ham ishlaydi.
// Kod ilova ochilishida saqlanadi, tizimga kirgach qabul qilish oynasi ochiladi.
import { PUBLIC_SITE_URL } from "../config/site.ts";
import { normalizeReferralCode } from "./referral.ts";

const STORAGE_KEY = "pending_habit_pack";
/** Saqlangan kod o'zgarganda (ilova ochiq paytida kelgan havola yoki fayl) */
export const PENDING_PACK_EVENT = "idrok:pending-pack";

/** To'plam kodi taklif kodi bilan bir xil formatda (6–8 katta harf/raqam) */
export const normalizePackCode = normalizeReferralCode;

export function packLink(code: string, refCode?: string | null): string {
  const ref = refCode ? `?${new URLSearchParams({ ref: refCode }).toString()}` : "";
  return `${PUBLIC_SITE_URL}/p/${encodeURIComponent(code)}${ref}`;
}

/** "/p/abc1234" yoki "/p/abc1234/" -> "ABC1234"; boshqa yo'l — null */
export function parsePackFromPath(pathname: string): string | null {
  const m = /^\/p\/([^/]+)\/?$/.exec(pathname || "");
  if (!m) return null;
  try { return normalizePackCode(decodeURIComponent(m[1])); } catch { return null; }
}

/** "?pack=abc1234&x=1" -> { code: "ABC1234", rest: "?x=1" } */
export function parsePackFromSearch(search: string): { code: string | null; rest: string } {
  const params = new URLSearchParams(search);
  if (!params.has("pack")) return { code: null, rest: search };
  const code = normalizePackCode(params.get("pack"));
  params.delete("pack");
  const s = params.toString();
  return { code, rest: s ? `?${s}` : "" };
}

export function capturePendingPack(): string | null {
  try {
    const { code: queryCode, rest } = parsePackFromSearch(window.location.search);
    const pathCode = parsePackFromPath(window.location.pathname);
    const isPackPath = /^\/p\//.test(window.location.pathname);
    const pathname = isPackPath ? "/" : window.location.pathname;
    if (rest !== window.location.search || pathname !== window.location.pathname) {
      window.history.replaceState(window.history.state, "", `${pathname}${rest}${window.location.hash}`);
    }
    const code = pathCode ?? queryCode;
    if (code) localStorage.setItem(STORAGE_KEY, code);
    return code;
  } catch {
    return null;
  }
}

export function getPendingPack(): string | null {
  try { return normalizePackCode(localStorage.getItem(STORAGE_KEY)); } catch { return null; }
}

export function clearPendingPack(): void {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* yo'q */ }
}

/** Ilova ochiq paytida kelgan kodni saqlab, qabul qilish oynasiga xabar beradi */
export function setPendingPack(code: string): void {
  const c = normalizePackCode(code);
  if (!c) return;
  try { localStorage.setItem(STORAGE_KEY, c); } catch { /* yo'q */ }
  try { window.dispatchEvent(new CustomEvent(PENDING_PACK_EVENT, { detail: c })); } catch { /* yo'q */ }
}

/** Maxfiylik: ijobiy odatlar sukut bo'yicha belgilangan, salbiy (cheklov) odatlar — yo'q */
export function defaultPackSelection<T extends { id: string; type: string }>(habits: T[]): Set<string> {
  return new Set(habits.filter((h) => h.type !== "negative").map((h) => h.id));
}

export type HabitPackErrorCode =
  | "pack_not_found"
  | "own_pack"
  | "habit_not_owned"
  | "no_habits"
  | "too_many_habits"
  | "invalid_title"
  | "invalid_selection"
  | "rate_limited"
  | "banned"
  | "not_authenticated";

const KNOWN: HabitPackErrorCode[] = [
  "pack_not_found", "own_pack", "habit_not_owned", "no_habits", "too_many_habits",
  "invalid_title", "invalid_selection", "rate_limited", "banned", "not_authenticated",
];

export function habitPackErrorCode(message: string | null | undefined): HabitPackErrorCode | null {
  const m = message || "";
  return KNOWN.find((k) => m.includes(k)) ?? null;
}
