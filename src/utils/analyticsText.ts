// Tahlilni oddiy matn ko'rinishida ulashish (chat, izoh, Telegram xabari).
// Sof modul — testlanadi. Emoji yo'q: faqat raqamlar va oddiy belgilar.

export interface AnalyticsTextData {
  monthLabel: string;
  /** 0..100 */
  discipline: number;
  bestStreak: number;
  totalDone: number;
  totalHabits: number;
  level: number;
  aiLine: string | null;
}

export interface AnalyticsTextLabels {
  /** "{m}" — oy nomi */
  title: string;
  discipline: string;
  bestStreak: string;
  days: string;
  totalDone: string;
  habits: string;
  level: string;
  aiTitle: string;
  /** Oxirgi qator — taklif (bo'sh bo'lsa qo'yilmaydi) */
  cta: string;
}

/** 10 katakli chiziq: 78% -> ▰▰▰▰▰▰▰▰▱▱ */
export function percentBar(pct: number, cells = 10): string {
  const p = Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : 0;
  const full = Math.round((p / 100) * cells);
  return "▰".repeat(full) + "▱".repeat(cells - full);
}

export function buildAnalyticsText(d: AnalyticsTextData, L: AnalyticsTextLabels): string {
  const pct = Math.round(Math.min(100, Math.max(0, d.discipline || 0)));
  const lines = [
    L.title.replace("{m}", d.monthLabel),
    "",
    `${L.discipline}: ${pct}%`,
    percentBar(pct),
    `${L.bestStreak}: ${d.bestStreak} ${L.days}`,
    `${L.totalDone}: ${d.totalDone}${d.totalHabits > 0 ? ` (${d.totalHabits} ${L.habits})` : ""}`,
    `${L.level}: ${d.level}`,
  ];
  const ai = d.aiLine?.trim();
  if (ai) lines.push("", `${L.aiTitle}: ${ai}`);
  const cta = L.cta.trim();
  if (cta) lines.push("", cta);
  return lines.join("\n");
}
