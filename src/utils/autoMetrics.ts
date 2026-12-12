// Avtomatik uyqu va ekran vaqti — sof yordamchilar (Toshkent vaqti, UTC+5, yozgi vaqt yo'q).

const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;

/** "YYYY-MM-DD" Toshkent kunining boshlanishi (epoch ms). */
export function tashkentDayStartMs(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d) - TASHKENT_OFFSET_MS;
}

/**
 * "O'tgan tun" oynasi: kechagi 18:00 dan bugungi 14:00 gacha (Toshkent),
 * hozirgi vaqtdan oshmaydi. Uyqu uyg'ongan kunga yoziladi.
 */
export function lastNightWindow(today: string, nowMs: number): { startMs: number; endMs: number } {
  const dayStart = tashkentDayStartMs(today);
  return { startMs: dayStart - 6 * 3_600_000, endMs: Math.min(nowMs, dayStart + 14 * 3_600_000) };
}

export interface SleepSampleLike {
  startDate: string;
  endDate: string;
  sleepState?: string;
}

const ASLEEP = new Set(['asleep', 'deep', 'light', 'rem']);

/** @capgo/capacitor-health namunasi: sessiya, bosqichlari alohida massivda. */
export interface RawSleepSample {
  startDate: string;
  endDate: string;
  sleepState?: string;
  stages?: { startDate: string; endDate: string; stage: string }[];
}

/**
 * Sessiyani bosqichlarga yoyadi: Samsung Health va boshqalar bosqich yozadi
 * (chuqur/yengil/REM/uyg'oq) — butun sessiya sanalsa uyg'oq vaqt ham uyquga
 * qo'shilib ketadi. Bosqichi yo'q sessiya o'zicha qoladi.
 */
export function flattenSleepSamples(samples: readonly RawSleepSample[]): SleepSampleLike[] {
  const out: SleepSampleLike[] = [];
  for (const s of samples) {
    if (Array.isArray(s.stages) && s.stages.length > 0) {
      for (const st of s.stages) out.push({ startDate: st.startDate, endDate: st.endDate, sleepState: st.stage });
    } else {
      out.push({ startDate: s.startDate, endDate: s.endDate, sleepState: s.sleepState });
    }
  }
  return out;
}

/**
 * Uxlangan daqiqalar: oynadagi "uxlash" bosqichlari kesishmalari birlashtiriladi
 * (sessiya + bosqichlar ikki marta sanalmasin). Bosqichi yo'q namuna — uyqu sessiyasi;
 * bosqichli namunalar bo'lsa, "awake"/"inBed" chiqarib tashlanadi.
 */
export function mergeSleepMinutes(samples: readonly SleepSampleLike[], window: { startMs: number; endMs: number }): number {
  const hasStages = samples.some((s) => s.sleepState && ASLEEP.has(s.sleepState));
  const intervals: [number, number][] = [];
  for (const s of samples) {
    const state = s.sleepState;
    const counts = hasStages ? !!state && ASLEEP.has(state) : !state || ASLEEP.has(state);
    if (!counts) continue;
    const a = Math.max(Date.parse(s.startDate), window.startMs);
    const b = Math.min(Date.parse(s.endDate), window.endMs);
    if (Number.isFinite(a) && Number.isFinite(b) && b > a) intervals.push([a, b]);
  }
  intervals.sort((x, y) => x[0] - y[0]);
  let total = 0;
  let cur: [number, number] | null = null;
  for (const iv of intervals) {
    if (!cur || iv[0] > cur[1]) {
      if (cur) total += cur[1] - cur[0];
      cur = [iv[0], iv[1]];
    } else if (iv[1] > cur[1]) {
      cur[1] = iv[1];
    }
  }
  if (cur) total += cur[1] - cur[0];
  return Math.round(total / 60_000);
}

/** Kesishgan oraliqlar birlashmasi uzunligi (ms) */
function unionMs(intervals: [number, number][]): number {
  const list = intervals.filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a).sort((x, y) => x[0] - y[0]);
  let total = 0;
  let cur: [number, number] | null = null;
  for (const iv of list) {
    if (!cur || iv[0] > cur[1]) {
      if (cur) total += cur[1] - cur[0];
      cur = [iv[0], iv[1]];
    } else if (iv[1] > cur[1]) {
      cur[1] = iv[1];
    }
  }
  if (cur) total += cur[1] - cur[0];
  return total;
}

/**
 * Uxlangan daqiqalar — har sessiya alohida baholanadi:
 *  - bosqichli sessiya (soat): faqat "uxlash" bosqichlari, uyg'oq vaqt chiqariladi;
 *  - bosqichsiz sessiya (telefon, qo'lda): butun oraliq, lekin bosqichli
 *    sessiya qamragan qismi olib tashlanadi (uning uyg'oq vaqti qaytib qo'shilmasin).
 * Avval bitta bosqichli sessiya bo'lsa, barcha bosqichsizlari tashlab yuborilardi
 * (23:00–03:00 soat + 03:00–07:00 telefon = 4 soat chiqardi).
 */
export function sleepMinutesFromSessions(samples: readonly RawSleepSample[], window: { startMs: number; endMs: number }): number {
  const clip = (a: number, b: number): [number, number] => [Math.max(a, window.startMs), Math.min(b, window.endMs)];
  const asleep: [number, number][] = [];
  const spans: [number, number][] = [];
  const plain: [number, number][] = [];
  for (const s of samples) {
    const a = Date.parse(s.startDate), b = Date.parse(s.endDate);
    if (Array.isArray(s.stages) && s.stages.length > 0) {
      spans.push([a, b]);
      for (const st of s.stages) if (ASLEEP.has(st.stage)) asleep.push(clip(Date.parse(st.startDate), Date.parse(st.endDate)));
    } else if (!s.sleepState || ASLEEP.has(s.sleepState)) {
      plain.push([a, b]);
    }
  }
  spans.sort((x, y) => x[0] - y[0]);
  for (const [a, b] of plain) {
    let from = a;
    for (const [sa, sb] of spans) {
      if (sb <= from || sa >= b) continue;
      if (sa > from) asleep.push(clip(from, sa));
      from = Math.max(from, sb);
    }
    if (from < b) asleep.push(clip(from, b));
  }
  return Math.round(unionMs(asleep) / 60_000);
}

/** 370 -> "6s 10d" (uz) / "6ч 10м" (ru) / "6h 10m" (en). */
export function formatHoursMinutes(minutes: number, lang: 'uz' | 'ru' | 'en' = 'uz'): string {
  const m = Math.max(0, Math.round(minutes || 0));
  const [h, mm] = lang === 'ru' ? ['ч', 'м'] : lang === 'en' ? ['h', 'm'] : ['s', 'd'];
  return `${Math.floor(m / 60)}${h} ${m % 60}${mm}`;
}

/** Daqiqa -> health_logs uchun soat (2 xona aniqlik). */
export function minutesToHours(minutes: number): number {
  return Math.round((Math.max(0, minutes) / 60) * 100) / 100;
}
