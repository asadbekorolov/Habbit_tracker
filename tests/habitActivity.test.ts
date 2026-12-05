// Odat ikonkasi/nomi -> personaj harakati (src/utils/habitActivity.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import { habitActivityOf } from "../src/utils/habitActivity.ts";

test("ikonka bo'yicha: shtanga — mashq, kitob — o'qish va h.k.", () => {
  assert.equal(habitActivityOf("Dumbbell", "Ertalabki odat"), "workout");
  assert.equal(habitActivityOf("BookOpen", "Har kuni 20 bet"), "read");
  assert.equal(habitActivityOf("GraduationCap", "Ingliz tili"), "learn");
  assert.equal(habitActivityOf("Brain", null), "learn");
  assert.equal(habitActivityOf("PenTool", "Kundalik"), "write");
  assert.equal(habitActivityOf("Droplets", "2 litr"), "drink");
  assert.equal(habitActivityOf("Coffee", ""), "tea");
  assert.equal(habitActivityOf("Apple", ""), "eat");
  assert.equal(habitActivityOf("Moon", ""), "sleep");
  assert.equal(habitActivityOf("Sunrise", ""), "morning");
  assert.equal(habitActivityOf("Monitor", ""), "code");
  assert.equal(habitActivityOf("Music", ""), "music");
  assert.equal(habitActivityOf("Footprints", ""), "run");
  assert.equal(habitActivityOf("Heart", ""), "meditate");
});

test("ikonka nomdan ustun (foydalanuvchi tanlovi)", () => {
  assert.equal(habitActivityOf("BookOpen", "Sport zal"), "read");
  assert.equal(habitActivityOf("Dumbbell", "Kitob o'qish"), "workout");
});

test("eski emoji ham tushuniladi", () => {
  assert.equal(habitActivityOf("\u{1F4DA}", ""), "read");
  assert.equal(habitActivityOf("\u{1F4AA}", ""), "workout");
  assert.equal(habitActivityOf("\u{1F4A7}", ""), "drink");
  assert.equal(habitActivityOf("\u{1F9D8}", ""), "meditate");
  assert.equal(habitActivityOf("\u{1F54C}", ""), "pray");
});

test("umumiy ikonka — nom bo'yicha", () => {
  assert.equal(habitActivityOf("Sparkles", "Kitob o'qish"), "read");
  assert.equal(habitActivityOf("Sparkles", "Yugurish 3 km"), "run");
  assert.equal(habitActivityOf("Target", "Sport zal"), "workout");
  assert.equal(habitActivityOf("Zap", "Тренировка"), "workout");
  assert.equal(habitActivityOf("Zap", "Утренняя пробежка"), "run");
  assert.equal(habitActivityOf("Sparkles", "Suv ichish"), "drink");
  assert.equal(habitActivityOf("Sparkles", "Bomdod namozi"), "pray");
  assert.equal(habitActivityOf("Sparkles", "Kundalik yozish"), "write");
  assert.equal(habitActivityOf(null, "Dasturlash"), "code");
});

test("hech narsa mos kelmasa — null (vaqtga qarab holat)", () => {
  assert.equal(habitActivityOf("Sparkles", "Oila bilan vaqt"), null);
  assert.equal(habitActivityOf("Target", "Maqsad"), null);
  assert.equal(habitActivityOf(null, null), null);
  assert.equal(habitActivityOf("", ""), null);
});
