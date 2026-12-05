// 2D personajning qomati va kontekst holati — sof funksiyalar (testlanadi).
// React hook: src/hooks/useCharacterAvatar.ts
import type { TKey } from "./i18n";

export type Gender = "male" | "female";
export type BodyTier = "slim" | "athletic" | "robust";
export type ContextState = "shoe_tie" | "morning_stretch" | "resting" | "idle";
/** Ekrandagi holat: kontekst + vaqtinchalik g'alaba */
export type CharacterPose = ContextState | "celebrate";

export const POSE_LABEL_KEY: Record<CharacterPose, TKey> = {
  idle: "char_state_idle",
  shoe_tie: "char_state_shoe_tie",
  morning_stretch: "char_state_morning",
  resting: "char_state_resting",
  celebrate: "char_state_celebrate",
};

export function normalizeGender(raw: unknown): Gender {
  return raw === "female" ? "female" : "male";
}

export function computeBmi(heightCm: number | null | undefined, weightKg: number | null | undefined) {
  const h = heightCm && heightCm > 50 ? heightCm : 175;
  const w = weightKg && weightKg > 20 ? weightKg : 70;
  const m = h / 100;
  /** Yaxlitlanmagan qiymat — rasm tanlash shundan (bmiStep) */
  const raw = w / (m * m);
  const bmi = Math.round(raw * 10) / 10;
  return { bmi, raw, heightCm: h, weightKg: w };
}

export function bodyTierOf(bmi: number): BodyTier {
  if (bmi < 18.5) return "slim";
  if (bmi >= 25) return "robust";
  return "athletic";
}

/** Sport / yugurish odati nomi (o'zbek, rus, ingliz) */
const SPORT_WORDS = [
  "sport", "yugur", "mashq", "trenirovka", "gym", "zal", "turnik", "otjimaniye", "fitnes", "fitness",
  "velosiped", "suzish", "futbol", "kardio", "cardio", "run", "jog", "workout", "push-up", "pushup",
  "спорт", "бег", "трениров", "зал", "фитнес", "отжим", "пробеж",
];

export function isSportHabit(name: string | null | undefined): boolean {
  const s = (name || "").toLowerCase();
  if (!s) return false;
  return SPORT_WORDS.some((w) => s.includes(w));
}

/**
 * Kontekst: tunda (22:00–04:59) doim dam olish — navbatdagi odat nima
 * bo'lishidan qat'i nazar; aks holda navbatdagi odat sport bo'lsa — krossovka
 * bog'lash; 05:00–08:59 tonggi kerilish.
 */
export function contextStateOf(hour: number, nextHabitName?: string | null): ContextState {
  if (hour >= 22 || hour < 5) return "resting";
  if (isSportHabit(nextHabitName)) return "shoe_tie";
  if (hour >= 5 && hour < 9) return "morning_stretch";
  return "idle";
}

/** Toshkent vaqti bo'yicha kun boshidan o'tgan daqiqa */
export function tashkentMinutes(now: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Tashkent" }).formatToParts(now);
    const h = Number(parts.find((p) => p.type === "hour")?.value);
    const m = Number(parts.find((p) => p.type === "minute")?.value);
    if (Number.isFinite(h) && Number.isFinite(m)) return (h % 24) * 60 + m;
  } catch { /* eski brauzer */ }
  return now.getHours() * 60 + now.getMinutes();
}

/** Toshkent vaqti bo'yicha soat (qurilma mintaqasidan qat'i nazar) */
export function tashkentHour(now: Date = new Date()): number {
  try {
    const h = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Tashkent" }).format(now);
    const n = Number(h);
    if (Number.isFinite(n)) return n % 24;
  } catch { /* eski brauzer */ }
  return now.getHours();
}
