// Ilovaga tashqaridan keladigan to'plamlar: havola, maxsus sxema va .idrok fayl.
//
//  - https://<sayt>/p/KOD?ref=X  — Android App Links (ilova o'rnatilgan bo'lsa ilovada ochiladi)
//  - https://<sayt>/?pack=KOD     — eski havolalar
//  - idrok://pack/KOD?ref=X       — maxsus sxema (veb-banner "Ilovada ochish" ishlatadi)
//  - content://…/Toplam.idrok     — Telegram va boshqalardan kelgan fayl (ichida JSON)
//  - https://<sayt>/g/KOD, idrok://group/KOD — guruh taklifi
//
// Fayl ichidagi odatlar ishlatilmaydi: faqat KOD olinadi va to'plam serverdan
// (get_habit_pack) o'qiladi — fayl qo'lda o'zgartirilsa ham xavf yo'q.
import { normalizePackCode, parsePackFromPath } from "./habitPack.ts";
import { normalizeReferralCode } from "./referral.ts";
import { normalizeGroupCode, parseGroupFromPath } from "./groupInvite.ts";

export const APP_PACKAGE = "com.idrok.app";
export const APP_SCHEME = "idrok";
export const PACK_FILE_EXT = ".idrok";
export const PACK_FILE_FORMAT = "idrok-pack";
const PACK_FILE_VERSION = 1;
/** Fayl kichik bo'ladi; kattasi — boshqa narsa */
const MAX_PACK_FILE_CHARS = 16_000;

export type IncomingLink =
  | { kind: "pack"; code: string; ref: string | null }
  | { kind: "group"; code: string }
  | { kind: "file"; uri: string };

function refOf(params: URLSearchParams): string | null {
  return normalizeReferralCode(params.get("ref"));
}

/** Ilovani ochgan URL'ni tahlil qiladi; to'plamga aloqasi bo'lmasa — null */
export function parseIncomingUrl(raw: string | null | undefined): IncomingLink | null {
  const url = (raw || "").trim();
  if (!url) return null;

  if (/^(content|file):\/\//i.test(url)) return { kind: "file", uri: url };

  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }

  if (u.protocol === `${APP_SCHEME}:`) {
    // idrok://pack/KOD — URL'da "pack" host, KOD esa yo'l bo'ladi
    const host = u.hostname.toLowerCase();
    const segment = u.pathname.replace(/^\/+|\/+$/g, "");
    if (host === "group") {
      let gcode: string | null = null;
      try { gcode = normalizeGroupCode(decodeURIComponent(segment)); } catch { gcode = null; }
      return gcode ? { kind: "group", code: gcode } : null;
    }
    if (host !== "pack") return null;
    let code: string | null = null;
    try { code = normalizePackCode(decodeURIComponent(segment)); } catch { code = null; }
    return code ? { kind: "pack", code, ref: refOf(u.searchParams) } : null;
  }

  if (u.protocol === "https:") {
    const group = parseGroupFromPath(u.pathname);
    if (group) return { kind: "group", code: group };
    const fromPath = parsePackFromPath(u.pathname);
    const code = fromPath ?? (u.pathname === "/" || u.pathname === "" ? normalizePackCode(u.searchParams.get("pack")) : null);
    return code ? { kind: "pack", code, ref: refOf(u.searchParams) } : null;
  }

  return null;
}

/** .idrok fayl matni (JSON). Odamga ham tushunarli bo'lishi uchun havola ham yoziladi. */
export function buildPackFile(p: { code: string; title: string; ref?: string | null; url: string }): string {
  const body: Record<string, unknown> = {
    format: PACK_FILE_FORMAT,
    v: PACK_FILE_VERSION,
    code: p.code,
    title: p.title,
    url: p.url,
  };
  if (p.ref) body.ref = p.ref;
  return JSON.stringify(body, null, 2);
}

/** .idrok fayl matnidan kod va taklif kodi; IDROK fayli bo'lmasa — null */
export function parsePackFile(text: string | null | undefined): { code: string; ref: string | null; title: string | null } | null {
  if (typeof text !== "string" || !text.trim() || text.length > MAX_PACK_FILE_CHARS) return null;
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^﻿/, ""));
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const d = data as Record<string, unknown>;
  if (d.format !== PACK_FILE_FORMAT) return null;
  const code = normalizePackCode(d.code);
  if (!code) return null;
  const title = typeof d.title === "string" && d.title.trim() ? d.title.trim().slice(0, 80) : null;
  return { code, ref: normalizeReferralCode(d.ref), title };
}

/** "Ertalabki tartib!" -> "Ertalabki-tartib.idrok" (faqat lotin harf/raqam; bo'sh bo'lsa standart nom) */
export function packFileName(title: string | null | undefined, fallback = "IDROK-toplam"): string {
  const base = (title || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['‘’ʻʼ`]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return `${base || fallback}${PACK_FILE_EXT}`;
}

/**
 * Android Chrome uchun "ilovada ochish" havolasi. Ilova o'rnatilmagan bo'lsa
 * Chrome o'zi Play Market'dagi sahifani ochadi.
 */
export function appIntentUrl(code: string, ref?: string | null): string {
  const q = ref ? `?${new URLSearchParams({ ref }).toString()}` : "";
  return `intent://pack/${encodeURIComponent(code)}${q}#Intent;scheme=${APP_SCHEME};package=${APP_PACKAGE};end`;
}

/** Brauzer Android'dami (ilovaning o'zi emas) — banner faqat shunda kerak */
export function isAndroidBrowser(userAgent: string | null | undefined): boolean {
  return /Android/i.test(userAgent || "");
}
