// Odat ikonkasi (yoki nomi) -> personaj nima qilayotgani. Sof modul (testlanadi).
// Ikonka foydalanuvchining aniq tanlovi, shuning uchun birinchi u qaraladi:
// shtanga — mashq, kitob — o'qish, tomchi — suv ichish va h.k. Umumiy ikonkalar
// (Sparkles, Target, Zap...) hech narsa demaydi — unda odat nomiga qaraymiz.
import { getHabitCategory } from "./habitCategory.ts";
import { isSportHabit } from "./characterState.ts";

export type HabitActivity =
  | "workout" | "run"
  | "read" | "learn" | "write"
  | "meditate" | "pray"
  | "drink" | "tea" | "eat"
  | "sleep" | "morning"
  | "code" | "music";

export const HABIT_ACTIVITIES: readonly HabitActivity[] = [
  "workout", "run", "read", "learn", "write", "meditate", "pray",
  "drink", "tea", "eat", "sleep", "morning", "code", "music",
];

/** Lucide ikonka nomi (habits.emoji da saqlanadi) va eski emoji -> harakat */
const BY_ICON: Record<string, HabitActivity> = {
  // Sport
  Dumbbell: "workout", Activity: "workout", HeartPulse: "workout", Bike: "workout",
  "\u{1F3CB}️": "workout", "\u{1F3CB}️‍♂️": "workout", "\u{1F4AA}": "workout",
  Footprints: "run",
  "\u{1F3C3}": "run", "\u{1F3C3}‍♂️": "run", "\u{1F6B6}": "run", "\u{1F6B6}‍♂️": "run",
  // Kitob, dars, yozish
  BookOpen: "read", Book: "read", BookMarked: "read", Library: "read",
  "\u{1F4DA}": "read", "\u{1F4D6}": "read",
  GraduationCap: "learn", Brain: "learn", School: "learn", Languages: "learn",
  "\u{1F393}": "learn", "\u{1F9E0}": "learn",
  PenTool: "write", Pen: "write", PenLine: "write", NotebookPen: "write", Notebook: "write",
  "✍️": "write", "\u{1F4D3}": "write",
  // Ruhiyat
  Heart: "meditate", Flower2: "meditate", Leaf: "meditate", Wind: "meditate",
  "\u{1F9D8}": "meditate", "\u{1F9D8}‍♂️": "meditate", "\u{1F33F}": "meditate",
  MoonStar: "pray",
  "\u{1F54C}": "pray", "\u{1F6D0}": "pray",
  // Ichish va ovqat
  Droplets: "drink", GlassWater: "drink", CupSoda: "drink",
  "\u{1F4A7}": "drink", "\u{1F964}": "drink",
  Coffee: "tea", "☕": "tea",
  Apple: "eat", Utensils: "eat", Salad: "eat", Carrot: "eat",
  "\u{1F34E}": "eat", "\u{1F957}": "eat", "\u{1F373}": "eat", "\u{1F95A}": "eat",
  // Uyqu va tong
  Moon: "sleep", Bed: "sleep", BedDouble: "sleep",
  "\u{1F4A4}": "sleep", "\u{1F634}": "sleep", "\u{1F6CC}": "sleep",
  Sunrise: "morning", Sun: "morning", AlarmClock: "morning",
  "\u{1F305}": "morning", "☀️": "morning", "⏰": "morning",
  // Ish va musiqa
  Monitor: "code", Laptop: "code", Code: "code", Code2: "code", Terminal: "code",
  "\u{1F4BB}": "code", "\u{1F5A5}️": "code",
  Music: "music", Headphones: "music", Mic: "music", Guitar: "music",
  "\u{1F3A7}": "music", "\u{1F399}️": "music", "\u{1F3B5}": "music",
};

const RUN_WORDS = /yugur|\brun|jog|qadam|walk|yurish|piyoda|бег|пробеж|ходьб|шаг/;

/** Nom bo'yicha (ikonka umumiy bo'lsa) */
function activityByName(name: string): HabitActivity | null {
  const n = name.toLowerCase();
  switch (getHabitCategory(name, "")) {
    case "workout": return RUN_WORDS.test(n) ? "run" : "workout";
    case "reading": return "read";
    case "journal": return "write";
    case "mindfulness": return "meditate";
    case "prayer": return "pray";
    case "water": return "drink";
    case "health": return "eat";
    case "sleep": return "sleep";
    case "morning": return "morning";
    case "code": return "code";
    default:
      if (isSportHabit(name)) return RUN_WORDS.test(n) ? "run" : "workout";
      return null;
  }
}

/**
 * Navbatdagi odat uchun personaj harakati; hech narsa mos kelmasa — null
 * (unda vaqtga qarab: tong, kun, kech).
 */
export function habitActivityOf(icon: string | null | undefined, name: string | null | undefined): HabitActivity | null {
  const byIcon = icon ? BY_ICON[icon.trim()] : undefined;
  if (byIcon) return byIcon;
  return name ? activityByName(name) : null;
}

/** "HH:MM" yoki "HH:MM:SS" -> kun boshidan daqiqa; noto'g'ri bo'lsa null */
function toMin(hm: string | null | undefined): number | null {
  if (!hm) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(hm.trim());
  if (!m) return null;
  return (+m[1] % 24) * 60 + +m[2];
}

/**
 * Personaj HOZIR shu odat harakatini qilsinmi? Navbatdagi odat ertangi tong
 * bo'lsa ham, yarim tunda u "tetik uyg'onish"ni ko'rsatmasligi kerak.
 *  - Vaqti belgilangan odat: faqat o'z oynasida (boshlanishdan 15 daqiqa
 *    oldin — tugashigacha; tugash yo'q bo'lsa — boshlanishdan 60 daqiqa).
 *  - Vaqtsiz odat: tunda (22:00–04:59) hech narsa — faqat uyquga tayyorgarlik;
 *    tonggi harakat faqat 04:00–11:59, uyqu harakati faqat 20:00–04:59.
 * `nowMin` — Toshkent vaqti bo'yicha kun boshidan daqiqa.
 */
export function activityForNow(
  activity: HabitActivity | null,
  nowMin: number,
  scheduledStart?: string | null,
  scheduledEnd?: string | null,
): HabitActivity | null {
  if (!activity) return null;
  const start = toMin(scheduledStart);
  if (start != null) {
    const end = toMin(scheduledEnd) ?? start + 60;
    const from = start - 15;
    // Yarim tundan o'tadigan oynalar (masalan 23:30–00:30) uchun ±1 kun
    return [nowMin, nowMin + 1440, nowMin - 1440].some((n) => n >= from && n <= (end < start ? end + 1440 : end))
      ? activity
      : null;
  }
  const hour = Math.floor(nowMin / 60) % 24;
  if (activity === "sleep") return hour >= 20 || hour < 5 ? activity : null;
  if (activity === "morning") return hour >= 4 && hour < 12 ? activity : null;
  if (hour >= 22 || hour < 5) return null;
  return activity;
}
