// Personaj kuchlari: mijozdagi nusxalar 062 migratsiyasi bilan bir xilmi.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { SKILLS, habitStatKind, normalizeStats, remainingLabel, skillRoom, SKILL_CAP } from "../src/utils/characterStats.ts";
// @ts-expect-error — test yordamchisi (JS)
import { createDb, migrate } from "./db/harness.mjs";

const SQL = fs.readFileSync(new URL("../supabase/migrations/062_character_stats_skills.sql", import.meta.url), "utf8");

test("skill katalogi 062 bilan bir xil", () => {
  const rows = [...SQL.matchAll(/\('(skill_[a-z_0-9]+)',\s*'(\w+)',\s*(\d+),\s*(\d+),\s*(\d+),\s*\d+\)/g)]
    .map((m) => ({ id: m[1], stat: m[2], bonus: +m[3], hours: +m[4], price: +m[5] }));
  assert.deepEqual(
    rows.sort((a, b) => a.id.localeCompare(b.id)),
    [...SKILLS].map((s) => ({ ...s })).sort((a, b) => a.id.localeCompare(b.id)),
  );
  assert.ok(SQL.includes(`> ${SKILL_CAP}`), "chegara bir xil");
});

test("odat -> kuch turi: mijoz va server bir xil", async () => {
  const db = await createDb();
  await migrate(db, ["047", "060", "062"]);
  const cases: [string, string][] = [
    ["Ertalab yugurish", "positive"], ["10 000 qadam", "positive"], ["Sport zal", "positive"], ["Turnik", "positive"],
    ["Otjimaniye 50 ta", "positive"], ["Kitob o'qish", "positive"], ["Kitob o‘qish", "positive"], ["Erta uxlash", "positive"],
    ["Suv ichish", "positive"], ["Erta turish", "positive"], ["Uyg‘onish 6:00", "positive"], ["Meditatsiya", "positive"],
    ["Ingliz tili", "positive"], ["Chekmaslik", "negative"], ["Утренняя пробежка", "positive"], ["Тренировка", "positive"],
    ["Morning workout", "positive"], ["", "positive"],
  ];
  for (const [name, type] of cases) {
    const r = await db.query("SELECT _habit_stat_kind($1, $2) k", [name, type]);
    assert.equal(habitStatKind(name, type), (r.rows[0] as { k: string }).k, name);
  }
});

test("kuchlarni o'qish va yordamchilar", () => {
  const s = normalizeStats({ level: 3, base: { strength: 20, speed: "x" }, total: { strength: 25, speed: 12, stamina: 11, will: 13 }, skill_bonus: { strength: 10 },
    skills: [{ skill_id: "skill_strength_pro", stat: "strength", bonus: 10, expires_at: "2026-12-04T10:00:00Z" }, { stat: "magic" }] });
  assert.equal(s.base.speed, 0);
  assert.equal(s.power, 61);
  assert.equal(s.skills.length, 1);
  assert.equal(skillRoom(s, "strength"), 5);
  assert.equal(skillRoom(s, "will"), 15);
  assert.equal(remainingLabel("2026-12-04T10:00:00Z", Date.parse("2026-12-04T08:54:30Z")), "1:06");
  assert.equal(remainingLabel("2026-12-04T10:00:00Z", Date.parse("2026-12-04T10:00:01Z")), null);
  assert.equal(normalizeStats(null).power, 0);
});
