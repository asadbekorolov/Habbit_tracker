// G9 — avtomatik tekshiruv: taymer, Health Connect va ishonch bali.
// Server qoidalari (071) bilan bir xil; testlanadi: tests/autoVerify.test.ts.

export type AutoCheck = "none" | "timer" | "steps" | "sleep";
export type VerifySource = "trust" | "spot" | "timer" | "health" | null;

export function normalizeAutoCheck(v: unknown): AutoCheck {
  return v === "timer" || v === "steps" || v === "sleep" ? v : "none";
}

/** Maqsad chegaralari: taymer 1–240 daqiqa, qadam 100–100000, uyqu 1–14 soat */
export const AUTO_CHECK_LIMITS: Record<Exclude<AutoCheck, "none">, [number, number]> = {
  timer: [1, 240],
  steps: [100, 100000],
  sleep: [1, 14],
};

export function validAutoCheck(check: AutoCheck, type: "positive" | "negative", target: number): boolean {
  if (check === "none") return true;
  if (type !== "positive") return false;
  const [lo, hi] = AUTO_CHECK_LIMITS[check];
  return Number.isFinite(target) && target >= lo && target <= hi;
}

/** Tekshiruv tanlanganda formaga mos o'lchov (maqsad chegaradan tashqarida bo'lsa — standart) */
export function autoCheckForm(check: Exclude<AutoCheck, "none">, currentTarget: number): { metric: "time" | "count"; target: number; unit: string } {
  const [lo, hi] = AUTO_CHECK_LIMITS[check];
  const fallback = check === "timer" ? 20 : check === "steps" ? 8000 : 7;
  const target = currentTarget >= lo && currentTarget <= hi ? currentTarget : fallback;
  if (check === "timer") return { metric: "time", target, unit: "" };
  return { metric: "count", target, unit: check === "steps" ? "qadam" : "soat" };
}

/** Health Connect qiymati shu chegaradan oshsa o'tadi (uyqu — daqiqada) */
export function metricThreshold(check: AutoCheck, target: number): number | null {
  if (check === "steps") return target;
  if (check === "sleep") return target * 60;
  return null;
}

export function metricReached(check: AutoCheck, target: number, value: number | null | undefined): boolean {
  const th = metricThreshold(check, target);
  return th !== null && typeof value === "number" && value >= th;
}

/** Taymer: qolgan vaqt (ms), 0 dan kam emas. Server 5 soniya erta qabul qiladi. */
export function timerRemainingMs(startedAt: string | number | Date, targetMin: number, nowMs: number): number {
  const start = new Date(startedAt).getTime();
  if (!Number.isFinite(start)) return targetMin * 60_000;
  return Math.max(0, start + targetMin * 60_000 - nowMs);
}

/** 65000 -> "01:05", 3_725_000 -> "1:02:05" */
export function formatClock(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** 425 daqiqa -> { h: 7, m: 5 } */
export function splitMinutes(min: number): { h: number; m: number } {
  const v = Math.max(0, Math.round(min));
  return { h: Math.floor(v / 60), m: v % 60 };
}

// Ishonch bali — server (_trusted) bilan bir xil chegaralar
export const TRUST_MIN_GOOD = 10;
export const TRUST_MIN_PCT = 90;
export const TRUST_COOLDOWN_DAYS = 14;
export const SPOT_CHECK_PCT = 15;

/** Yaxshi ulush (%), ma'lumot bo'lmasa null */
export function trustPercent(good: number, bad: number): number | null {
  const total = (good || 0) + (bad || 0);
  return total > 0 ? Math.round(((good || 0) / total) * 100) : null;
}

/** Ishonchli bo'lish uchun yana nechta tasdiqlangan belgilash kerak (taxminan) */
export function goodNeeded(good: number, bad: number): number {
  return Math.max(TRUST_MIN_GOOD - good, 9 * bad - good, 0);
}

export function normalizeVerifySource(v: unknown): VerifySource {
  return v === "trust" || v === "spot" || v === "timer" || v === "health" ? v : null;
}
