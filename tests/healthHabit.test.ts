// Salomatlik: kiritish chegaralari va odatni avtomatik belgilash (src/utils/healthHabit.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseHealthInput, autoFillDecision, stepHabitsToComplete, healthValueFor } from "../src/utils/healthHabit.ts";
import { sleepMinutesFromSessions } from "../src/utils/autoMetrics.ts";

test("kiritish: vergul, bo'sh, oraliq", () => {
  assert.deepEqual(parseHealthInput("sleep_hours", "7,5"), { kind: "ok", value: 7.5 });
  assert.deepEqual(parseHealthInput("sleep_hours", ""), { kind: "empty" }, "bo'sh — o'zgarish yo'q");
  assert.deepEqual(parseHealthInput("sleep_hours", "30"), { kind: "invalid" });
  assert.deepEqual(parseHealthInput("screen_time_hours", "-2"), { kind: "invalid" });
  assert.deepEqual(parseHealthInput("heart_rate", "9999"), { kind: "invalid" });
  assert.deepEqual(parseHealthInput("heart_rate", "0"), { kind: "invalid" });
  assert.deepEqual(parseHealthInput("steps", "12500.6"), { kind: "ok", value: 12501 });
  assert.deepEqual(parseHealthInput("steps", "abc"), { kind: "invalid" });
  assert.deepEqual(parseHealthInput("water_glasses", 1.25), { kind: "ok", value: 1.25 });
});

test("belgilash: yaxlitlamasdan solishtiriladi, 0 — yo'q", () => {
  const sleep8 = { unit: "soat", target_value: 8 };
  assert.equal(autoFillDecision("sleep_hours", sleep8, 7.5)?.completed, false, "7.5 soat 8 soatlik maqsad emas");
  assert.deepEqual(autoFillDecision("sleep_hours", sleep8, 8.25), { value: 8.25, target: 8, completed: true });
  assert.equal(autoFillDecision("steps", { unit: "qadam", target_value: 10000 }, 0), null);
  assert.equal(autoFillDecision("steps", { unit: "daqiqa", target_value: 20 }, 12000), null, "birlik mos emas");
  assert.equal(autoFillDecision("water_glasses", { unit: "stakan", target_value: 8 }, 2)?.completed, true, "2 L = 8 stakan");
  assert.equal(healthValueFor("screen_time_hours", { unit: "soat", target_value: 1 }, 5), null, "ekran vaqti avtomatik belgilanmaydi");
});

test("fon sinxroni: faqat 'qadam' birlikli, rejadagi, maqsadga yetgan odat", () => {
  // 2026-12-07 — Dushanba
  const habits = [
    { id: "a", type: "positive", is_active: true, unit: "qadam", target_value: 6000, days_of_week: null },
    { id: "b", type: "positive", is_active: true, unit: "qadam", target_value: 15000, days_of_week: null },
    { id: "c", name: "Piyoda yurish", type: "positive", is_active: true, unit: "daqiqa", target_value: 20, days_of_week: null },
    { id: "d", type: "positive", is_active: true, unit: "qadam", target_value: 5000, days_of_week: [6, 7] },
    { id: "e", type: "positive", is_active: true, unit: "qadam", target_value: 5000, days_of_week: null },
    { id: "f", type: "positive", is_active: false, unit: "qadam", target_value: 5000, days_of_week: null },
    { id: "g", name: "Uyqudan oldin yurish", type: "positive", is_active: true, unit: null, target_value: 1, days_of_week: null },
  ];
  const out = stepHabitsToComplete(habits, 9000, "2026-12-07", new Set(["e"]));
  assert.deepEqual(out, [{ habitId: "a", value: 9000 }], "b — maqsad katta, c — birlik, d — reja, e — belgilangan, f — nofaol, g — ha/yo'q");
  assert.deepEqual(stepHabitsToComplete(habits, 0, "2026-12-07", new Set()), []);
});

test("uyqu: aralash manbalar (soat bosqichli + telefon bosqichsiz)", () => {
  const iso = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 6, h, m)).toISOString();
  const window = { startMs: Date.UTC(2026, 11, 6, 13), endMs: Date.UTC(2026, 11, 7, 9) };
  const watch = {
    startDate: iso(18), endDate: iso(22),
    stages: [
      { startDate: iso(18), endDate: iso(20), stage: "deep" },
      { startDate: iso(20), endDate: iso(20, 30), stage: "awake" },
      { startDate: iso(20, 30), endDate: iso(22), stage: "light" },
    ],
  };
  // Alohida (kesishmaydigan) bosqichsiz sessiya ham sanaladi: 3.5 + 4 soat
  assert.equal(sleepMinutesFromSessions([watch, { startDate: iso(22), endDate: iso(26) }], window), 450);
  // Ustma-ust tushgan bosqichsiz sessiya soatning uyg'oq vaqtini qaytarmaydi
  assert.equal(sleepMinutesFromSessions([watch, { startDate: iso(17, 30), endDate: iso(22, 30) }], window), 270);
  // Faqat bosqichsiz, kesishgan ikki manba — birlashma
  assert.equal(sleepMinutesFromSessions([{ startDate: iso(18), endDate: iso(24) }, { startDate: iso(19), endDate: iso(25) }], window), 420);
  // Uyg'oq deb belgilangan bosqichsiz namuna sanalmaydi
  assert.equal(sleepMinutesFromSessions([{ startDate: iso(18), endDate: iso(20), sleepState: "awake" }], window), 0);
});
