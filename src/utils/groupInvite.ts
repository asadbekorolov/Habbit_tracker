// Guruh taklif havolasi: /g/KOD. Android App Links uchun alohida yo'l —
// ilova o'rnatilgan bo'lsa havola ilovada ochiladi, bo'lmasa veb-ilovada.
// Kod saqlanadi; tizimga kirgach guruhlar sahifasi qo'shilish oynasini
// kod bilan ochadi (yoki a'zo bo'lsa — guruhning o'zini).
import { PUBLIC_SITE_URL } from "../config/site.ts";

const STORAGE_KEY = "pending_group_invite";
/** Saqlangan kod o'zgarganda (ilova ochiq paytida kelgan havola) */
export const PENDING_GROUP_INVITE_EVENT = "idrok:pending-group-invite";
/** Bir kundan eski saqlangan kod e'tiborsiz */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Taklif kodi: katta harf/raqam, 4–12 belgi (eski kodlar 6, yangilari 8) */
export function normalizeGroupCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length >= 4 && code.length <= 12 ? code : null;
}

export function groupInviteLink(code: string): string {
  return `${PUBLIC_SITE_URL}/g/${encodeURIComponent(code)}`;
}

/** "/g/ab12cd34" yoki "/g/ab12cd34/" -> "AB12CD34"; boshqa yo'l — null */
export function parseGroupFromPath(pathname: string): string | null {
  const m = /^\/g\/([^/]+)\/?$/.exec(pathname || "");
  if (!m) return null;
  try { return normalizeGroupCode(decodeURIComponent(m[1])); } catch { return null; }
}

export function setPendingGroupInvite(code: string): void {
  const c = normalizeGroupCode(code);
  if (!c) return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ code: c, at: Date.now() })); } catch { /* xotira yopiq */ }
  // Keyingi tikda: render paytida boshqa komponent navigatsiya qilmasin
  try { setTimeout(() => window.dispatchEvent(new Event(PENDING_GROUP_INVITE_EVENT)), 0); } catch { /* SSR/test */ }
}

/** Saqlangan kod bormi (o'chirmasdan) */
export function hasPendingGroupInvite(): boolean {
  try { return !!localStorage.getItem(STORAGE_KEY); } catch { return false; }
}

/** Saqlangan kodni oladi va o'chiradi (bir marta ishlatiladi) */
export function takePendingGroupInvite(now: number = Date.now()): string | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { code?: unknown; at?: unknown };
    if (typeof v.at !== "number" || now - v.at > MAX_AGE_MS) return null;
    return normalizeGroupCode(v.code);
  } catch {
    return null;
  }
}
