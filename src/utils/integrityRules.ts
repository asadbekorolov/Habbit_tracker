// Halollik auditi qoidalari — sof funksiyalar (testlanadi: tests/integrityAudit.test.ts).
// Qurilma bilan ishlovchi qism (bosishlar jurnali, ekran vaqti, server) —
// src/services/integrityAudit.ts.
//
// Vaqtlar millisekundda (epoch). Toshkent — UTC+5, yozgi vaqt yo'q.
import { isScheduledOn, type WeekSchedule } from "./streaks.ts";
import { isSportHabit } from "./characterState.ts";

export type FlagKind = "BURST_CHECK" | "LATE_NIGHT_DUMP" | "DISTRACTION_CONFLICT" | "SCREEN_TIME_EXCUSE";
export const FLAG_KINDS: readonly FlagKind[] = ["BURST_CHECK", "LATE_NIGHT_DUMP", "DISTRACTION_CONFLICT", "SCREEN_TIME_EXCUSE"];

/** Bitta bosish: odat holati o'zgargan payt (navbatga tushgan zahoti yoziladi) */
export interface TapEntry {
  habitId: string;
  /** Qaysi kun uchun belgilandi (log_date, Toshkent) */
  date: string;
  /** Bosilgan payt, ms */
  at: number;
  status: "done" | "fail" | "neutral";
}

export interface AppUsage {
  packageName: string;
  appName: string;
  totalMinutes: number;
  isGame?: boolean;
  /** Toshkent soati bo'yicha daqiqalar (0..23) */
  hourlyBreakdown: number[];
}

export type FlagDetails = Record<string, string | number | string[]>;

export interface AuditFlag {
  kind: FlagKind;
  /** Flag qaysi kunga tegishli (YYYY-MM-DD, Toshkent) */
  date: string;
  habitId: string | null;
  /** Takrorlanmaslik kaliti (serverda unique) */
  key: string;
  details: FlagDetails;
}

export interface HabitInfo {
  id: string;
  name: string;
  type: "positive" | "negative";
  days_of_week?: WeekSchedule;
  created_at?: string | null;
}

// ─── Chegaralar ─────────────────────────────────────────────────────────
export const BURST_WINDOW_MS = 10_000;
export const BURST_MIN_HABITS = 3;
export const LATE_NIGHT_FROM_MIN = 23 * 60 + 45; // 23:45
export const LATE_NIGHT_MIN_HABITS = 2;
export const CONFLICT_MIN_MINUTES = 25;
export const EXCUSE_MIN_MINUTES = 90;

const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;

/** ms -> Toshkent { date: "YYYY-MM-DD", hour, minute, hm: "23:56" } */
export function tashkentClock(ms: number) {
  const iso = new Date(ms + TASHKENT_OFFSET_MS).toISOString();
  const hour = Number(iso.slice(11, 13));
  const minute = Number(iso.slice(14, 16));
  return { date: iso.slice(0, 10), hour, minute, hm: iso.slice(11, 16) };
}

// ─── Chalg'ituvchi ilovalar ─────────────────────────────────────────────
const DISTRACTION_APPS: Record<string, string> = {
  "com.instagram.android": "Instagram",
  "com.instagram.lite": "Instagram Lite",
  "com.zhiliaoapp.musically": "TikTok",
  "com.ss.android.ugc.trill": "TikTok",
  "com.zhiliaoapp.musically.go": "TikTok Lite",
  "com.google.android.youtube": "YouTube",
  "app.revanced.android.youtube": "YouTube",
  "com.facebook.katana": "Facebook",
  "com.facebook.lite": "Facebook Lite",
  "com.snapchat.android": "Snapchat",
  "com.twitter.android": "X",
  "video.like": "Likee",
  "com.vkontakte.android": "VK",
  "com.netflix.mediaclient": "Netflix",
  "tv.twitch.android.app": "Twitch",
};

export function isDistractionApp(app: Pick<AppUsage, "packageName" | "isGame">): boolean {
  return !!app.isGame || app.packageName in DISTRACTION_APPS;
}

/** Tanish ilovalar uchun chiroyli nom (paket ko'rinmasa plagin paket nomini qaytaradi) */
export function displayAppName(app: Pick<AppUsage, "packageName" | "appName">): string {
  const known = DISTRACTION_APPS[app.packageName];
  if (app.appName && app.appName !== app.packageName) return app.appName;
  return known ?? app.packageName;
}

export function distractionMinutesAt(usage: AppUsage[], hour: number): { minutes: number; apps: string[] } {
  let minutes = 0;
  const apps: { name: string; m: number }[] = [];
  for (const a of usage) {
    if (!isDistractionApp(a)) continue;
    const m = Number(a.hourlyBreakdown?.[hour]) || 0;
    if (m > 0) { minutes += m; apps.push({ name: displayAppName(a), m }); }
  }
  apps.sort((x, y) => y.m - x.m);
  return { minutes: Math.round(minutes), apps: apps.map((a) => `${a.name} ${Math.round(a.m)}`) };
}

export function distractionTotal(usage: AppUsage[]): { minutes: number; apps: string[] } {
  const list = usage.filter(isDistractionApp).map((a) => ({ name: displayAppName(a), m: a.totalMinutes }));
  list.sort((x, y) => y.m - x.m);
  return { minutes: list.reduce((s, a) => s + a.m, 0), apps: list.slice(0, 3).map((a) => `${a.name} ${a.m}`) };
}

// ─── Jurnal yordamchilari ───────────────────────────────────────────────
/** Har (odat, sana) uchun oxirgi bosish holati */
export function finalStatuses(taps: TapEntry[]): Map<string, TapEntry["status"]> {
  const last = new Map<string, TapEntry>();
  for (const t of taps) {
    const k = `${t.habitId}|${t.date}`;
    const prev = last.get(k);
    if (!prev || t.at >= prev.at) last.set(k, t);
  }
  return new Map([...last].map(([k, t]) => [k, t.status]));
}

/** "Bajarildi" bosishlari, faqat oxirida ham bajarilgan holatda qolganlari */
function effectiveDoneTaps(taps: TapEntry[]): TapEntry[] {
  const final = finalStatuses(taps);
  return taps
    .filter((t) => t.status === "done" && final.get(`${t.habitId}|${t.date}`) === "done")
    .sort((a, b) => a.at - b.at);
}

// ─── 1. Yoppasiga belgilash ─────────────────────────────────────────────
/** 10 soniya ichida 3+ turli odat "bajarildi" */
export function detectBursts(taps: TapEntry[]): AuditFlag[] {
  const done = effectiveDoneTaps(taps);
  const flags: AuditFlag[] = [];
  let i = 0;
  while (i < done.length) {
    const start = done[i];
    const habits = new Set<string>();
    let j = i;
    while (j < done.length && done[j].at - start.at <= BURST_WINDOW_MS) {
      habits.add(done[j].habitId);
      j++;
    }
    if (habits.size >= BURST_MIN_HABITS) {
      const span = Math.max(1, Math.round((done[j - 1].at - start.at) / 1000));
      flags.push({
        kind: "BURST_CHECK",
        date: start.date,
        habitId: null,
        key: `BURST_CHECK:${start.date}:${start.at}`,
        details: { count: habits.size, seconds: span, at: tashkentClock(start.at).hm, habits: [...habits] },
      });
      i = j;
    } else {
      i++;
    }
  }
  return flags;
}

// ─── 2. Tun yarmi shoshilinchligi ───────────────────────────────────────
/** 23:45–23:59 da 2+ turli odat "bajarildi" (bosilgan kun bo'yicha) */
export function detectLateNightDumps(taps: TapEntry[]): AuditFlag[] {
  const byDay = new Map<string, { habits: Set<string>; first: number }>();
  for (const t of effectiveDoneTaps(taps)) {
    const c = tashkentClock(t.at);
    if (c.hour * 60 + c.minute < LATE_NIGHT_FROM_MIN) continue;
    const g = byDay.get(c.date) ?? { habits: new Set<string>(), first: t.at };
    g.habits.add(t.habitId);
    g.first = Math.min(g.first, t.at);
    byDay.set(c.date, g);
  }
  const flags: AuditFlag[] = [];
  for (const [day, g] of byDay) {
    if (g.habits.size < LATE_NIGHT_MIN_HABITS) continue;
    flags.push({
      kind: "LATE_NIGHT_DUMP",
      date: day,
      habitId: null,
      key: `LATE_NIGHT_DUMP:${day}`,
      details: { count: g.habits.size, at: tashkentClock(g.first).hm, habits: [...g.habits] },
    });
  }
  return flags;
}

// ─── 3. Vaqt va ilova ziddiyati ─────────────────────────────────────────
/**
 * Odat belgilangan soatda chalg'ituvchi ilovalar (Instagram, TikTok, YouTube,
 * o'yinlar) jami 25+ daqiqa. Salbiy (cheklov) odatlar tekshirilmaydi.
 * usageByDay — bosilgan kun (Toshkent) bo'yicha ilovalar ro'yxati.
 */
export function detectDistractionConflicts(
  taps: TapEntry[],
  usageByDay: Record<string, AppUsage[] | undefined>,
  habitsById: Map<string, HabitInfo>,
): AuditFlag[] {
  const flags = new Map<string, AuditFlag>();
  for (const t of effectiveDoneTaps(taps)) {
    const h = habitsById.get(t.habitId);
    if (h && h.type === "negative") continue;
    const c = tashkentClock(t.at);
    const usage = usageByDay[c.date];
    if (!usage) continue;
    // Ma'lumot soatlik: belgilashdan OLDINGI vaqtga qaraymiz. Soat boshida
    // (22:05) bosilgan bo'lsa — oldingi soat (21:00), aks holda keyin
    // ochilgan Instagram (22:10) ham ziddiyat sanalardi.
    const hour = c.minute >= 30 ? c.hour : c.hour - 1;
    if (hour < 0) continue;
    const { minutes, apps } = distractionMinutesAt(usage, hour);
    if (minutes < CONFLICT_MIN_MINUTES) continue;
    const key = `DISTRACTION_CONFLICT:${t.date}:${t.habitId}`;
    if (flags.has(key)) continue;
    flags.set(key, {
      kind: "DISTRACTION_CONFLICT",
      date: t.date,
      habitId: t.habitId,
      key,
      details: {
        habit: h?.name ?? "",
        at: c.hm,
        hour: `${String(hour).padStart(2, "0")}:00`,
        minutes,
        apps: apps.slice(0, 3),
      },
    });
  }
  return [...flags.values()];
}

// ─── 4. Bajarilmagan odat + ko'p ekran vaqti ────────────────────────────
const STUDY_WORDS = ["o'qi", "o‘qi", "kitob", "dars", "ingliz", "til ", "tilini", "kurs", "study", "read", "learn", "чтен", "книг", "учеб", "английск"];

export function isStudyHabit(name: string | null | undefined): boolean {
  const s = (name || "").toLowerCase();
  return STUDY_WORDS.some((w) => s.includes(w));
}

export function isImportantHabit(name: string | null | undefined): boolean {
  return isSportHabit(name) || isStudyHabit(name);
}

const TIME_EXCUSE = /vaqt|ulgur|bo['‘’ʻ]lmadi|band\b|bandman|band edim|врем|не успел|занят|no time|busy|didn['’]t have time/i;

export function isTimeExcuse(reason: string | null | undefined): boolean {
  return !!reason && TIME_EXCUSE.test(reason);
}

/**
 * Kun bo'yicha: chalg'ituvchi ilovalarda jami 90+ daqiqa bo'lgan kunda
 * muhim (sport / o'qish) odat bajarilmagan yoki "vaqt bo'lmadi" degan sabab
 * yozilgan. Bugungi kun uchun faqat aniq "bajarilmadi" (sababi bilan)
 * belgilanganlari tekshiriladi — kun hali tugamagan.
 */
export function detectScreenTimeExcuses(params: {
  date: string;
  today: string;
  usage: AppUsage[];
  habits: HabitInfo[];
  /** odat id -> holat shu kunda */
  statusOf: (habitId: string) => "done" | "fail" | "none";
  reasonOf: (habitId: string) => string | null | undefined;
}): AuditFlag[] {
  const { date, today, usage, habits, statusOf, reasonOf } = params;
  if (date > today) return [];
  const total = distractionTotal(usage);
  if (total.minutes < EXCUSE_MIN_MINUTES) return [];
  const flags: AuditFlag[] = [];
  for (const h of habits) {
    if (h.type !== "positive") continue;
    if (!isScheduledOn(h.days_of_week, date)) continue;
    if (h.created_at && h.created_at.slice(0, 10) > date) continue;
    const status = statusOf(h.id);
    if (status === "done") continue;
    const reason = reasonOf(h.id);
    const excuse = isTimeExcuse(reason);
    if (date === today && !(status === "fail" && excuse)) continue;
    if (!excuse && !isImportantHabit(h.name)) continue;
    const details: FlagDetails = { habit: h.name, minutes: total.minutes, apps: total.apps };
    if (reason) details.reason = reason.slice(0, 80);
    flags.push({ kind: "SCREEN_TIME_EXCUSE", date, habitId: h.id, key: `SCREEN_TIME_EXCUSE:${date}:${h.id}`, details });
  }
  return flags;
}

// ─── Halollik indeksi ───────────────────────────────────────────────────
/** Faqat ma'lumot uchun: kechqurun bir nechta odatni ketma-ket belgilash
 *  yoki 23:45 da belgilash odatiy (kun 09:00 gacha ochiq) — indeksni
 *  tushirmaydi va ogohlantirishga sanalmaydi. */
export const INFO_FLAG_KINDS: ReadonlySet<FlagKind> = new Set<FlagKind>(["BURST_CHECK", "LATE_NIGHT_DUMP"]);

/** Indeks va ogohlantirishga ta'sir qiladigan belgilar soni */
export function scoredFlagCount(flags: Pick<AuditFlag, "kind">[]): number {
  return flags.filter((f) => !INFO_FLAG_KINDS.has(f.kind)).length;
}

/**
 * Oxirgi 7 kun: vaqt-ilova ziddiyatidagi "bajarildi" belgilari ulushi
 * ayiriladi, har "ekran vaqti bahonasi" — yana -5. Ma'lumot bo'lmasa — null.
 */
export function integrityScore(params: { doneMarks: number; flags: Pick<AuditFlag, "kind" | "date" | "habitId" | "details">[] }): number | null {
  const { doneMarks, flags } = params;
  if (doneMarks <= 0 && flags.length === 0) return null;
  const suspicious = new Set<string>();
  let excuses = 0;
  for (const f of flags) {
    if (INFO_FLAG_KINDS.has(f.kind)) continue;
    if (f.kind === "SCREEN_TIME_EXCUSE") { excuses++; continue; }
    const ids = Array.isArray(f.details?.habits) ? (f.details.habits as string[]) : f.habitId ? [f.habitId] : [];
    for (const id of ids) suspicious.add(`${id}|${f.date}`);
  }
  const base = doneMarks > 0 ? 1 - Math.min(doneMarks, suspicious.size) / doneMarks : 1;
  return Math.max(0, Math.min(100, Math.round(base * 100 - excuses * 5)));
}

/** Kartadagi va AI dagi ogohlantirish chegarasi */
export const INTEGRITY_WARN_BELOW = 75;
export const FLAGS_WARN_AT = 3;

export function isIntegrityWarning(score: number | null, flagCount: number): boolean {
  return (score !== null && score < INTEGRITY_WARN_BELOW) || flagCount >= FLAGS_WARN_AT;
}

// ─── AI uchun tavsif (o'zbekcha, payload) ───────────────────────────────
const list = (v: unknown) => (Array.isArray(v) ? (v as string[]).join(", ") : "");

/** Bitta flagning AI tahliliga yuboriladigan qatori */
export function describeFlagForAi(f: Pick<AuditFlag, "kind" | "date" | "habitId" | "details">, nameOf: (id: string) => string | undefined): string {
  const d = f.details || {};
  const habit = String(d.habit || (f.habitId ? nameOf(f.habitId) : "") || "odat");
  switch (f.kind) {
    case "BURST_CHECK":
      return `${f.date} ${d.at ?? ""} | Yoppasiga belgilash | ${d.count} ta odat ${d.seconds} soniya ichida "bajarildi" qilingan`;
    case "LATE_NIGHT_DUMP":
      return `${f.date} ${d.at ?? ""} | Tun yarmi shoshilinchligi | 23:45–23:59 oralig'ida ${d.count} ta odat birdaniga belgilangan`;
    case "DISTRACTION_CONFLICT":
      return `${f.date} ${d.at ?? ""} | Vaqt va ilova ziddiyati | "${habit}" bajarildi deb belgilangan soatda (${d.hour}) chalg'ituvchi ilovalarda ${d.minutes} daqiqa: ${list(d.apps)}`;
    case "SCREEN_TIME_EXCUSE":
      return `${f.date} | Bajarilmagan odat va ekran vaqti | "${habit}" bajarilmagan${d.reason ? `, sabab: "${d.reason}"` : ""}; o'sha kuni chalg'ituvchi ilovalarda jami ${d.minutes} daqiqa (${list(d.apps)})`;
  }
}
