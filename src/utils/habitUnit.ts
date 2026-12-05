// Odat birligini (bazada o'zbekcha saqlanadi: "daqiqa", "ta", "stakan"...)
// joriy tilda ko'rsatish. Saqlangan qiymat va taqqoslashlar o'zgarmaydi —
// faqat ekrandagi yozuv. Noma'lum (foydalanuvchi yozgan) birlik o'zicha qoladi.
type TFn = (key: any, fallback?: string) => string;

const UNIT_KEY: Record<string, string> = {
  daqiqa: "minutes",
  ta: "pieces",
  soat: "hours",
  qadam: "health_steps_unit",
  stakan: "health_water_unit",
  bet: "hab_unit_page",
  kkal: "health_kcal",
};

export function unitLabel(t: TFn, unit: string | null | undefined): string {
  if (!unit) return "";
  const key = UNIT_KEY[unit.trim().toLowerCase()];
  return key ? t(key, unit) : unit;
}
