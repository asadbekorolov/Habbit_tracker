/**
 * Claude habit analysis — client side.
 *
 * The request goes through our own Vercel function (api/ai-analysis.ts),
 * which holds the Anthropic API key. The key must NEVER be put in this file
 * or in any VITE_* env variable: everything VITE_* is bundled into the
 * web build and the Android/iOS app, where anyone can read it.
 *
 * Tangalar faqat serverda yechiladi va AI natija bermasa o'sha yerda
 * qaytariladi (kunlik chegara bor — server `refunded` bilan aytadi).
 * Aloqa javob kelguncha uzilsa, server hisobotni ai_coach_notes ga yozib
 * qo'ygan bo'ladi — shu yerdan olinadi.
 */

import { supabase } from "./supabase";
import { postApi } from "./apiClient";
import { st } from "../utils/serviceT";
import type { TKey } from "../utils/i18n";
import { isNetworkError, parseAiReport, type AiReport } from "../utils/aiReport";

// Server xato kodlari -> foydalanuvchi tilidagi xabar (ai_err_* kalitlari)
const AI_ERROR_KEYS: Record<string, TKey> = {
  network: "ai_err_network",
  unauthorized: "ai_err_unauthorized",
  not_configured: "ai_err_not_configured",
  rate_limited: "ai_err_rate_limited",
  payload_too_large: "ai_err_payload_too_large",
  refused: "ai_err_refused",
  insufficient_coins: "ai_err_insufficient_coins",
  ai_error: "ai_err_ai_error",
  empty_response: "ai_err_empty_response",
  bad_format: "ai_err_bad_format",
  charge_failed: "ai_err_charge_failed",
  network_error: "ai_err_network_error",
  ai_busy: "ai_err_ai_busy",
  http_502: "ai_err_network",
  http_503: "ai_err_network",
  http_504: "ai_err_network",
};
// Tangalar qaytarilishi kerak bo'lgan xatolar: server qaytarmagan bo'lsa — boshqa xabar
const REFUND_CODES = new Set(["refused", "ai_error", "empty_response", "bad_format", "network_error", "ai_busy"]);
const aiErrorMessage = (code: string) => st(AI_ERROR_KEYS[code] ?? "ai_err_generic");

/** Server saqlagan hisobot (so'rov boshlangandan keyin yozilgan bo'lsa) */
async function recoverSavedReport(userId: string, since: number): Promise<AiReport | null> {
  const { data } = await supabase.from("ai_coach_notes").select("note, generated_at").eq("user_id", userId).maybeSingle();
  if (!data?.note || !data.generated_at || new Date(data.generated_at).getTime() < since) return null;
  return parseAiReport(data.note);
}

export async function requestClaudeHabitAnalysis(telemetryPayload: string): Promise<AiReport> {
  const { data } = await supabase.auth.getSession();
  if (!data.session?.access_token) throw new Error(aiErrorMessage("unauthorized"));
  const userId = data.session.user.id;
  const startedAt = Date.now() - 5_000;

  let response: Response;
  try {
    response = await postApi("/api/ai-analysis", { payload: telemetryPayload });
  } catch (e) {
    // Tarmoq xatosi: so'rov serverga yetmagan bo'lishi ham, yetib, javob
    // kelguncha aloqa uzilgan bo'lishi ham mumkin — serverda saqlangan hisobotni tekshiramiz
    console.warn("AI analysis request failed:", isNetworkError(e) ? "network" : "other");
    const saved = await recoverSavedReport(userId, startedAt).catch(() => null);
    if (saved) return saved;
    throw new Error(aiErrorMessage("network"));
  }

  const result = await response.json().catch(() => null);
  // Yangi server — tuzilgan report; eski server (hali yangilanmagan) — oddiy matn.
  // Ikkalasida ham tanga yechilgan, shuning uchun natija albatta ko'rsatiladi.
  const report = result?.ok
    ? parseAiReport(result.report) ?? (typeof result.text === "string" ? parseAiReport({ summary: result.text }) : null)
    : null;
  if (!report) {
    const code = result?.error || (result?.ok ? "bad_format" : `http_${response.status}`);
    console.warn("AI analysis failed:", code);
    // Gateway vaqti tugadi (504) — server baribir tugatib saqlagan bo'lishi mumkin
    if (!result) {
      const saved = await recoverSavedReport(userId, startedAt).catch(() => null);
      if (saved) return saved;
    }
    if (REFUND_CODES.has(code) && result?.refunded === false) throw new Error(st("ai_err_not_refunded"));
    throw new Error(aiErrorMessage(code));
  }
  return report;
}
