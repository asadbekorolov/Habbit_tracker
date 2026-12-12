// Salomatlik ko'rsatkichlari: kiritish chegaralari va odatni avtomatik
// to'ldirish qoidalari — sof funksiyalar (HealthPage va healthSyncService
// bir xil mantiq ishlatadi; 088 dagi server chegaralari bilan bir xil).
import { isScheduledOn, type WeekSchedule } from './streaks.ts';

export type HealthMetric = 'steps' | 'water_glasses' | 'screen_time_hours' | 'sleep_hours' | 'calories' | 'heart_rate';

/** Ruxsat etilgan oraliq (088 _health_log_guard bilan bir xil) */
export const HEALTH_LIMITS: Record<HealthMetric, { min: number; max: number; integer: boolean }> = {
  steps: { min: 0, max: 200000, integer: true },
  water_glasses: { min: 0, max: 20, integer: false }, // litr
  screen_time_hours: { min: 0, max: 24, integer: false },
  sleep_hours: { min: 0, max: 24, integer: false },
  calories: { min: 0, max: 20000, integer: true },
  heart_rate: { min: 20, max: 250, integer: true },
};

export type ParsedHealthInput = { kind: 'empty' } | { kind: 'invalid' } | { kind: 'ok'; value: number };

/**
 * Foydalanuvchi yozgan matn → qiymat. Bo'sh — "o'zgarish yo'q"; vergul ham
 * kasr belgisi ("7,5"); oraliqdan tashqari yoki raqam emas — invalid.
 */
export function parseHealthInput(metric: HealthMetric, raw: string | number | null | undefined): ParsedHealthInput {
  const text = String(raw ?? '').trim().replace(',', '.');
  if (!text) return { kind: 'empty' };
  if (!/^\d+(\.\d+)?$/.test(text)) return { kind: 'invalid' };
  const n = Number(text);
  const lim = HEALTH_LIMITS[metric];
  if (!Number.isFinite(n) || n < lim.min || n > lim.max) return { kind: 'invalid' };
  return { kind: 'ok', value: lim.integer ? Math.round(n) : Math.round(n * 100) / 100 };
}

export interface HealthHabitLike {
  id?: string;
  name?: string;
  type?: string | null;
  is_active?: boolean | null;
  unit?: string | null;
  target_value?: number | null;
  days_of_week?: WeekSchedule;
}

/**
 * Salomatlik ko'rsatkichini odat birligiga o'tkazadi. Birlik mos kelmasa —
 * null (qadamlar "daqiqa"ga, litr "stakan"ga yozilmasin). Odat birliklari
 * bazada o'zbekcha (utils/habitUnit.ts).
 */
export function healthValueFor(metric: string, habit: HealthHabitLike, v: number): number | null {
  const unit = (habit.unit || '').trim().toLowerCase();
  const check = !unit && (habit.target_value || 1) <= 1; // ha/yo'q odat
  switch (metric) {
    case 'steps':
      return unit === 'qadam' || unit === 'ta' || check ? v : null;
    case 'water_glasses': // litr
      if (unit === 'stakan') return v * 4; // 250 ml
      if (unit === 'l' || unit === 'litr') return v;
      if (unit === 'ml') return v * 1000;
      return check ? (v > 0 ? 1 : 0) : null;
    case 'sleep_hours':
      if (unit === 'soat') return v;
      if (unit === 'daqiqa') return v * 60;
      return check ? (v > 0 ? 1 : 0) : null;
    default:
      // Ekran vaqti — "kamroq yaxshi": kun tugamaguncha bajarildi deb bo'lmaydi
      return null;
  }
}

/**
 * "Belgilash" tugmasi: qiymat odat maqsadiga yetdimi. Solishtirish
 * yaxlitlanmagan qiymatda (7.5 soat 8 soatlik maqsadni bajarmaydi).
 * Qiymat yo'q/0 yoki birlik mos emas — null.
 */
export function autoFillDecision(metric: string, habit: HealthHabitLike, v: number | null | undefined): { value: number; target: number; completed: boolean } | null {
  if (v == null || !(v > 0)) return null;
  const val = healthValueFor(metric, habit, v);
  if (val === null) return null;
  const target = habit.target_value || 1;
  return { value: Math.round(val * 100) / 100, target, completed: val >= target };
}

/**
 * Fon sinxroni o'zi belgilaydigan odatlar. Faqat shubhasiz holat: birligi
 * "qadam" bo'lgan ijobiy faol odat, bugunga rejalashtirilgan, maqsadi bor
 * va qadamlar unga yetgan. Nom bo'yicha taxmin qilinmaydi ("Uyqudan oldin
 * kitob o'qish" uyqu odati emas), bugun allaqachon belgilangani tegilmaydi.
 */
export function stepHabitsToComplete(habits: readonly HealthHabitLike[], steps: number, today: string, loggedIds: ReadonlySet<string>): { habitId: string; value: number }[] {
  if (!(steps > 0)) return [];
  const out: { habitId: string; value: number }[] = [];
  for (const h of habits) {
    if (!h.id || h.type !== 'positive' || h.is_active === false) continue;
    if ((h.unit || '').trim().toLowerCase() !== 'qadam') continue;
    const target = h.target_value || 0;
    if (target <= 1 || steps < target) continue;
    if (!isScheduledOn(h.days_of_week, today) || loggedIds.has(h.id)) continue;
    out.push({ habitId: h.id, value: steps });
  }
  return out;
}
