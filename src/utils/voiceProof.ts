// Ovozli isbot (G12, B7) — format tanlash va vaqt ko'rinishi. Sof funksiyalar;
// testlanadi: tests/voiceProof.test.ts.

export const VOICE_MAX_SECONDS = 90;

/** Server qabul qiladigan formatlar, afzallik tartibida */
const FORMATS = [
  { mime: "audio/webm;codecs=opus", base: "audio/webm", ext: "webm" },
  { mime: "audio/webm", base: "audio/webm", ext: "webm" },
  { mime: "audio/ogg;codecs=opus", base: "audio/ogg", ext: "ogg" },
  { mime: "audio/mp4", base: "audio/mp4", ext: "m4a" },
  { mime: "audio/aac", base: "audio/aac", ext: "aac" },
] as const;

export type VoiceFormat = { mime: string; base: string; ext: string };

/** Qurilma yoza oladigan birinchi format; hech biri bo'lmasa — null */
export function pickVoiceFormat(isSupported: (mime: string) => boolean): VoiceFormat | null {
  for (const f of FORMATS) {
    try { if (isSupported(f.mime)) return { ...f }; } catch { /* keyingisi */ }
  }
  return null;
}

/** Yozuv davomiyligi: 1..90 soniya (butun) */
export function clampVoiceSeconds(ms: number): number {
  return Math.max(1, Math.min(VOICE_MAX_SECONDS, Math.round(ms / 1000)));
}

/** 75 -> "1:15" */
export function formatVoiceTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
