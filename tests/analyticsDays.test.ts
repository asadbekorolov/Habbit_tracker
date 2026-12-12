// Tahlil: kunlik reja/bajarilgan va eng uzun seriya (src/utils/analyticsDays.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDayStats, dayRate, habitPeriodStats, bestDayStreak } from "../src/utils/analyticsDays.ts";

// 2026-12-07 — Dushanba
const MON = "2026-12-07", SUN = "2026-12-13";
const created = "2026-11-01T10:00:00Z";

test("maxraj: faqat rejalashtirilgan, faol, ijobiy odatlar", () => {
  const habits = [
    { id: "a", type: "positive", is_active: true, days_of_week: [1, 2, 3, 4, 5, 6], created_at: created },
    { id: "b", type: "positive", is_active: true, days_of_week: null, created_at: created },
    { id: "n", type: "negative", is_active: true, days_of_week: null, created_at: created },
    { id: "x", type: "positive", is_active: false, days_of_week: null, created_at: created },
  ];
  const logs = [
    { habit_id: "a", log_date: MON, completed: true },
    { habit_id: "n", log_date: MON, completed: true },
    { habit_id: "x", log_date: MON, completed: true },
  ];
  const s = buildDayStats(habits, logs, MON, SUN);
  assert.deepEqual(s[MON], { planned: 2, done: 1 }, "salbiy va o'chirilgan sanalmaydi");
  assert.deepEqual(s[SUN], { planned: 1, done: 0 }, "yakshanba — faqat har kungi odat");
  assert.equal(dayRate(s[MON]), 0.5);
  assert.equal(dayRate({ planned: 0, done: 0 }), null, "dam olish kuni");
});

test("odat yaratilishidan oldingi kunlar hisobga kirmaydi", () => {
  const habits = [{ id: "a", type: "positive", is_active: true, days_of_week: null, created_at: "2026-12-10T03:00:00Z" }];
  const s = buildDayStats(habits, [], MON, SUN);
  assert.equal(s["2026-12-09"].planned, 0);
  assert.equal(s["2026-12-10"].planned, 1);
});

test("odat foizi — rejalashtirilgan kunlardan", () => {
  const h = { id: "a", days_of_week: [1, 3, 5], created_at: created };
  const logs = [MON, "2026-12-09", "2026-12-11"].map((d) => ({ habit_id: "a", log_date: d, completed: true }));
  assert.deepEqual(habitPeriodStats(h, logs, MON, SUN), { eligible: 3, done: 3 }, "Du/Chor/Ju — 3/3, 43% emas");
});

test("eng uzun seriya: muzlatish va dam olish kunlari", () => {
  const best = bestDayStreak({
    activeDates: ["2026-12-01", "2026-12-02", "2026-12-04", "2026-12-06", "2026-12-07"],
    freezeDates: ["2026-12-03"],
    isRestDay: (d) => d === "2026-12-05",
    from: "2026-11-30",
    to: "2026-12-08",
  });
  assert.equal(best, 6, "1,2,(3 muzlatish),4,(5 dam),6,7");
  assert.equal(bestDayStreak({ activeDates: ["2026-12-01", "2026-12-03"], from: "2026-12-01", to: "2026-12-03" }), 1);
});
