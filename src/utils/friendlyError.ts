// Foydalanuvchiga xom server/tarmoq xatosi ("new row violates row-level
// security…", "Failed to fetch") ko'rsatilmasin. Servislar o'zi tarjima
// qilgan xatolar (new Error(st('svc_…'))) — o'z matni bilan qoladi.
export function isRawError(e: any): boolean {
  if (!e) return true;
  if (typeof e === "object" && ("code" in e || "details" in e || "hint" in e)) return true;
  if (e?.name === "TypeError" || e?.name === "AbortError") return true;
  const msg = String(e?.message || "");
  return !msg || /fetch|network|violates|permission denied|PGRST|JWT|syntax|does not exist|duplicate key/i.test(msg);
}

/** Tarjima qilingan matn bo'lsa — o'zi, aks holda fallback (va konsolga yoziladi) */
export function friendlyError(e: any, fallback: string): string {
  if (isRawError(e)) {
    if (e) console.error(e);
    return fallback;
  }
  return String(e.message);
}

/**
 * So'rov serverga yetib bormadi (oflayn). supabase-js tarmoq xatosini
 * { message: "TypeError: Failed to fetch" } ko'rinishida qaytaradi — server
 * rad etishidan (RLS, cheklov) farqlash uchun.
 */
export function isOfflineError(e: any): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return /failed to fetch|networkerror|network request failed|load failed|NETWORK_TIMEOUT/i.test(String(e?.message || e || ""));
}
