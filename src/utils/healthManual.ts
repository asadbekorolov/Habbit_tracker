// Health sahifasida qo'lda o'zgartirilgan ko'rsatkichlar (kun bo'yicha).
//
// Avval bitta qo'lda kiritish (masalan +0.25 L suv) butun kun uchun Health
// Connect sinxronini o'chirib qo'yardi — qadamlar yangilanmay qolardi.
// Endi "qo'lda" belgisi har bir ko'rsatkich uchun alohida: sinxron faqat
// foydalanuvchi o'zi kiritgan ko'rsatkichga tegmaydi.

// Kalitlar foydalanuvchi bo'yicha: hisob almashganda (teardown ishlamay qolsa
// ham) oldingi foydalanuvchi qiymatlari yangisining qatoriga yuborilmaydi.
const key = (uid: string, date: string) => `health_manual_${uid}_${date}`;

/** Kunlik qiymatlar keshi kaliti (HealthPage) */
export const healthCacheKey = (uid: string, date: string) => `health_metrics_${uid}_${date}`;

export function getManualMetrics(uid: string, date: string): Set<string> {
  try {
    const raw = localStorage.getItem(key(uid, date));
    const list = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.map(String) : []);
  } catch {
    return new Set();
  }
}

function writeManual(uid: string, date: string, set: Set<string>) {
  try {
    if (set.size === 0) localStorage.removeItem(key(uid, date));
    else localStorage.setItem(key(uid, date), JSON.stringify([...set]));
  } catch { /* xotira to'la — e'tiborsiz */ }
}

export function markManualMetrics(uid: string, date: string, metrics: Iterable<string>) {
  const set = getManualMetrics(uid, date);
  for (const m of metrics) set.add(m);
  writeManual(uid, date, set);
}

/** "Avtomatikka qaytarish": ko'rsatkich yana sinxrondan yangilanadi */
export function unmarkManualMetric(uid: string, date: string, metric: string) {
  const set = getManualMetrics(uid, date);
  if (set.delete(metric)) writeManual(uid, date, set);
}

/** Sinxron natijasidan foydalanuvchi qo'lda kiritgan maydonlarni olib tashlaydi */
export function withoutManual<T extends Record<string, unknown>>(payload: T, manual: ReadonlySet<string>): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(payload)) if (!manual.has(k)) (out as any)[k] = v;
  return out;
}

/**
 * Serverdagi qiymatlar + qo'lda kiritilgan mahalliy qiymatlar (ular ustun).
 * `pending` — serverga yetib bormagan qo'lda kiritilgan qiymatlar (qayta yuborish uchun).
 */
export function mergeHealthValues<T extends Record<string, number | null>>(
  server: T,
  local: Partial<T> | null,
  manual: ReadonlySet<string>,
): { values: T; pending: Partial<T> } {
  const values = { ...server };
  const pending: Partial<T> = {};
  if (local) {
    for (const k of manual) {
      if (!(k in local)) continue;
      const lv = local[k as keyof T];
      if (lv === undefined) continue;
      (values as any)[k] = lv;
      if (server[k as keyof T] !== lv) (pending as any)[k] = lv;
    }
  }
  return { values, pending };
}
