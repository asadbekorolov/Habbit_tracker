// Halollik auditi qoidalari (src/utils/integrityRules.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  detectBursts, detectLateNightDumps, detectDistractionConflicts, detectScreenTimeExcuses,
  integrityScore, isIntegrityWarning, scoredFlagCount, isTimeExcuse, tashkentClock, distractionTotal, displayAppName,
  type TapEntry, type AppUsage, type HabitInfo,
} from "../src/utils/integrityRules.ts";

/** Toshkent vaqti "2026-11-30 21:15:03" -> ms */
const tk = (s: string) => Date.parse(s.replace(" ", "T") + "+05:00");
const tap = (habitId: string, at: string, status: TapEntry["status"] = "done", date = at.slice(0, 10)): TapEntry =>
  ({ habitId, date, at: tk(at), status });

const hours = (h: number, m: number) => { const a = new Array(24).fill(0); a[h] = m; return a; };
const app = (packageName: string, hourly: number[], extra: Partial<AppUsage> = {}): AppUsage =>
  ({ packageName, appName: packageName, totalMinutes: hourly.reduce((s, x) => s + x, 0), hourlyBreakdown: hourly, ...extra });

test("Toshkent soati", () => {
  assert.deepEqual(tashkentClock(tk("2026-11-30 23:56:10")), { date: "2026-11-30", hour: 23, minute: 56, hm: "23:56" });
  assert.equal(tashkentClock(Date.parse("2026-11-30T19:30:00Z")).date, "2026-12-01", "UTC 19:30 = Toshkent 00:30");
});

test("BURST_CHECK: 10 soniyada 3 ta odat — flag", () => {
  const f = detectBursts([tap("a", "2026-11-30 21:00:00"), tap("b", "2026-11-30 21:00:03"), tap("c", "2026-11-30 21:00:07")]);
  assert.equal(f.length, 1);
  assert.equal(f[0].kind, "BURST_CHECK");
  assert.equal(f[0].details.count, 3);
  assert.equal(f[0].details.seconds, 7);
  assert.equal(f[0].details.at, "21:00");
});

test("BURST_CHECK: 2 ta, sekin, bir odatni qayta bosish yoki bekor qilinganlari — flag yo'q", () => {
  assert.equal(detectBursts([tap("a", "2026-11-30 21:00:00"), tap("b", "2026-11-30 21:00:02")]).length, 0);
  assert.equal(detectBursts([tap("a", "2026-11-30 21:00:00"), tap("b", "2026-11-30 21:00:06"), tap("c", "2026-11-30 21:00:12")]).length, 0, "11+ soniya");
  assert.equal(detectBursts([tap("a", "2026-11-30 21:00:00"), tap("a", "2026-11-30 21:00:01"), tap("b", "2026-11-30 21:00:02")]).length, 0, "turli odatlar soni 2");
  assert.equal(detectBursts([
    tap("a", "2026-11-30 21:00:00"), tap("b", "2026-11-30 21:00:01"), tap("c", "2026-11-30 21:00:02"),
    tap("c", "2026-11-30 21:00:05", "neutral"),
  ]).length, 0, "biri bekor qilingan — 2 ta qoldi");
});

test("BURST_CHECK: ikki alohida to'lqin — ikki flag", () => {
  const f = detectBursts([
    tap("a", "2026-11-30 08:00:00"), tap("b", "2026-11-30 08:00:02"), tap("c", "2026-11-30 08:00:04"),
    tap("d", "2026-11-30 22:00:00"), tap("e", "2026-11-30 22:00:01"), tap("f", "2026-11-30 22:00:02"), tap("g", "2026-11-30 22:00:03"),
  ]);
  assert.deepEqual(f.map((x) => x.details.count), [3, 4]);
  assert.notEqual(f[0].key, f[1].key);
});

test("LATE_NIGHT_DUMP: 23:45–23:59 da 2+ odat", () => {
  const f = detectLateNightDumps([tap("a", "2026-11-30 23:56:00"), tap("b", "2026-11-30 23:58:30"), tap("c", "2026-11-30 23:30:00")]);
  assert.equal(f.length, 1);
  assert.equal(f[0].date, "2026-11-30");
  assert.equal(f[0].details.count, 2);
  assert.equal(f[0].details.at, "23:56");
  assert.equal(detectLateNightDumps([tap("a", "2026-11-30 23:50:00")]).length, 0, "bitta odat");
  assert.equal(detectLateNightDumps([tap("a", "2026-11-30 23:44:00"), tap("b", "2026-11-30 23:44:30")]).length, 0, "23:45 dan oldin");
  assert.equal(detectLateNightDumps([tap("a", "2026-12-01 00:02:00"), tap("b", "2026-12-01 00:03:00")]).length, 0, "yarim tundan keyin");
});

test("DISTRACTION_CONFLICT: belgilangan soatda chalg'ituvchi ilovada 25+ daqiqa", () => {
  const habits = new Map<string, HabitInfo>([
    ["run", { id: "run", name: "Yugurish", type: "positive" }],
    ["noig", { id: "noig", name: "Instagramsiz kun", type: "negative" }],
  ]);
  const usage = { "2026-11-30": [app("com.instagram.android", hours(21, 18)), app("com.google.android.youtube", hours(21, 10)), app("org.telegram.messenger", hours(21, 40))] };
  const f = detectDistractionConflicts([tap("run", "2026-11-30 21:40:00"), tap("noig", "2026-11-30 21:41:00")], usage, habits);
  assert.equal(f.length, 1, "salbiy odat tekshirilmaydi");
  assert.equal(f[0].habitId, "run");
  assert.equal(f[0].details.minutes, 28, "Telegram chalg'ituvchi emas");
  assert.deepEqual(f[0].details.apps, ["Instagram 18", "YouTube 10"]);
  assert.equal(f[0].details.hour, "21:00");

  const few = { "2026-11-30": [app("com.instagram.android", hours(21, 20))] };
  assert.equal(detectDistractionConflicts([tap("run", "2026-11-30 21:40:00")], few, habits).length, 0, "20 daqiqa — kam");
  const game = { "2026-11-30": [app("com.supercell.clashroyale", hours(7, 30), { isGame: true })] };
  assert.equal(detectDistractionConflicts([tap("run", "2026-11-30 07:40:00")], game, habits).length, 1, "o'yin ham hisoblanadi");
  // 22:05 da belgilab, 22:10 dan Instagram — ziddiyat emas (oldingi soatga qaraladi)
  const after = { "2026-11-30": [app("com.instagram.android", hours(22, 30))] };
  assert.equal(detectDistractionConflicts([tap("run", "2026-11-30 22:05:00")], after, habits).length, 0, "belgilashdan keyingi ilova");
  const before = { "2026-11-30": [app("com.instagram.android", hours(21, 30))] };
  assert.equal(detectDistractionConflicts([tap("run", "2026-11-30 22:05:00")], before, habits).length, 1, "oldingi soatdagi ilova");
  assert.equal(detectDistractionConflicts([tap("run", "2026-11-30 21:40:00")], {}, habits).length, 0, "ma'lumot yo'q");
});

test("SCREEN_TIME_EXCUSE: muhim odat bajarilmagan yoki 'vaqt bo'lmadi' + 90+ daqiqa", () => {
  const habits: HabitInfo[] = [
    { id: "run", name: "Ertalab yugurish", type: "positive" },
    { id: "read", name: "Kitob o'qish", type: "positive" },
    { id: "water", name: "Suv ichish", type: "positive" },
    { id: "meet", name: "Meditatsiya", type: "positive" },
    { id: "sun", name: "Yakshanba sport", type: "positive", days_of_week: [7] },
  ];
  const usage = [app("com.instagram.android", hours(20, 240)), app("com.google.android.youtube", hours(22, 95))];
  const status: Record<string, "done" | "fail" | "none"> = { run: "none", read: "done", water: "none", meet: "fail" };
  const reasons: Record<string, string> = { meet: "Vaqt bo'lmadi" };
  const f = detectScreenTimeExcuses({
    date: "2026-11-30", today: "2026-12-01", usage, habits,
    statusOf: (id) => status[id] ?? "none", reasonOf: (id) => reasons[id],
  });
  assert.deepEqual(f.map((x) => x.habitId).sort(), ["meet", "run"], "suv — muhim emas va bahona yo'q; o'qish bajarilgan; yakshanba emas");
  const run = f.find((x) => x.habitId === "run")!;
  assert.equal(run.details.minutes, 335);
  assert.deepEqual(run.details.apps, ["Instagram 240", "YouTube 95"]);
  assert.equal(f.find((x) => x.habitId === "meet")!.details.reason, "Vaqt bo'lmadi");

  const low = detectScreenTimeExcuses({ date: "2026-11-30", today: "2026-12-01", usage: [app("com.instagram.android", hours(20, 80))], habits, statusOf: () => "none", reasonOf: () => null });
  assert.equal(low.length, 0, "80 daqiqa — chegaradan past");

  const today = detectScreenTimeExcuses({ date: "2026-12-01", today: "2026-12-01", usage, habits, statusOf: (id) => status[id] ?? "none", reasonOf: (id) => reasons[id] });
  assert.deepEqual(today.map((x) => x.habitId), ["meet"], "bugun — faqat aniq 'bajarilmadi' + vaqt bahonasi");
});

test("vaqt bahonasini tanish", () => {
  for (const r of ["Vaqt bo'lmadi", "ulgurmadim", "Ishda band edim", "Не успел", "нет времени", "no time"]) assert.ok(isTimeExcuse(r), r);
  for (const r of ["Kasal edim", "Yomg'ir yog'di", "", null]) assert.ok(!isTimeExcuse(r), String(r));
});

test("Halollik indeksi va ogohlantirish", () => {
  assert.equal(integrityScore({ doneMarks: 0, flags: [] }), null);
  assert.equal(integrityScore({ doneMarks: 20, flags: [] }), 100);
  const burst = { kind: "BURST_CHECK" as const, date: "2026-11-30", habitId: null, details: { habits: ["a", "b", "c", "d"] } };
  assert.equal(integrityScore({ doneMarks: 20, flags: [burst] }), 100, "kechki ketma-ket belgilash indeksni tushirmaydi");
  const conflict = (id: string) => ({ kind: "DISTRACTION_CONFLICT" as const, date: "2026-11-30", habitId: id, details: {} });
  assert.equal(integrityScore({ doneMarks: 20, flags: [conflict("a"), conflict("b"), conflict("c"), conflict("d")] }), 80, "4/20 ziddiyat");
  const excuse = { kind: "SCREEN_TIME_EXCUSE" as const, date: "2026-11-29", habitId: "run", details: {} };
  assert.equal(integrityScore({ doneMarks: 20, flags: [burst, excuse, excuse] }), 90);
  assert.equal(integrityScore({ doneMarks: 2, flags: [conflict("a"), conflict("b"), conflict("c")] }), 0, "shubhali ulush 100% dan oshmaydi");
  assert.equal(scoredFlagCount([burst, burst, burst, excuse] as any), 1);
  assert.equal(isIntegrityWarning(74, 0), true);
  assert.equal(isIntegrityWarning(80, 3), true);
  assert.equal(isIntegrityWarning(80, 2), false);
  assert.equal(isIntegrityWarning(null, 0), false);
});

test("ilova nomlari va jami chalg'ituvchi vaqt", () => {
  assert.equal(displayAppName({ packageName: "com.zhiliaoapp.musically", appName: "com.zhiliaoapp.musically" }), "TikTok");
  assert.equal(displayAppName({ packageName: "com.foo", appName: "Foo App" }), "Foo App");
  const t = distractionTotal([app("com.instagram.android", hours(1, 30)), app("org.telegram.messenger", hours(1, 300)), app("x.game", hours(2, 45), { isGame: true, appName: "Puzzle" })]);
  assert.equal(t.minutes, 75);
  assert.deepEqual(t.apps, ["Puzzle 45", "Instagram 30"]);
});

test("AI uchun flag tavsifi", async () => {
  const { describeFlagForAi } = await import("../src/utils/integrityRules.ts");
  const nameOf = (id: string) => ({ run: "Yugurish" } as Record<string, string>)[id];
  assert.equal(
    describeFlagForAi({ kind: "LATE_NIGHT_DUMP", date: "2026-11-30", habitId: null, details: { count: 4, at: "23:56" } }, nameOf),
    "2026-11-30 23:56 | Tun yarmi shoshilinchligi | 23:45–23:59 oralig'ida 4 ta odat birdaniga belgilangan",
  );
  const ex = describeFlagForAi({ kind: "SCREEN_TIME_EXCUSE", date: "2026-11-29", habitId: "run", details: { minutes: 335, apps: ["Instagram 240", "YouTube 95"], reason: "Vaqt bo'lmadi" } }, nameOf);
  assert.ok(ex.includes('"Yugurish" bajarilmagan, sabab: "Vaqt bo\'lmadi"') && ex.includes("335 daqiqa (Instagram 240, YouTube 95)"), ex);
});
