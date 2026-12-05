// Health sahifasida qo'lda o'zgartirilgan ko'rsatkichlar (kun bo'yicha).
//
// Avval bitta qo'lda kiritish (masalan +0.25 L suv) butun kun uchun Health
// Connect sinxronini o'chirib qo'yardi — qadamlar yangilanmay qolardi.
// Endi "qo'lda" belgisi har bir ko'rsatkich uchun alohida: sinxron faqat
// foydalanuvchi o'zi kiritgan ko'rsatkichga tegmaydi.

const key = (date: string) => `health_manual_${date}`;

export function getManualMetrics(date: string): Set<string> {
  try {
    const raw = localStorage.getItem(key(date));
    const list = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.map(String) : []);
  } catch {
    return new Set();
  }
}

export function markManualMetrics(date: string, metrics: Iterable<string>) {
  const set = getManualMetrics(date);
  for (const m of metrics) set.add(m);
  try {
    localStorage.setItem(key(date), JSON.stringify([...set]));
  } catch { /* xotira to'la — e'tiborsiz */ }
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
