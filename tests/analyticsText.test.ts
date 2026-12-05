// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAnalyticsText, percentBar } from '../src/utils/analyticsText.ts';

const L = {
  title: '{m} — IDROK tahlilim', discipline: 'Intizom', bestStreak: 'Eng uzun zanjir', days: 'kun',
  totalDone: 'Bajarilgan odatlar', habits: 'ta odat', level: 'Daraja', aiTitle: 'AI xulosasi', cta: "Qo'shil!",
};
const D = { monthLabel: 'Dekabr 2026', discipline: 78, bestStreak: 12, totalDone: 145, totalHabits: 8, level: 7, aiLine: 'Zo\'r hafta.' };

test('foiz chizig\'i: chegaralar va yaxlitlash', () => {
  assert.equal(percentBar(0), '▱'.repeat(10));
  assert.equal(percentBar(100), '▰'.repeat(10));
  assert.equal(percentBar(78), '▰'.repeat(8) + '▱'.repeat(2));
  assert.equal(percentBar(150), '▰'.repeat(10));
  assert.equal(percentBar(NaN), '▱'.repeat(10));
});

test('tahlil matni: barcha raqamlar va taklif', () => {
  const s = buildAnalyticsText(D, L);
  assert.equal(s.split('\n')[0], 'Dekabr 2026 — IDROK tahlilim');
  assert.match(s, /Intizom: 78%/);
  assert.match(s, /Eng uzun zanjir: 12 kun/);
  assert.match(s, /Bajarilgan odatlar: 145 \(8 ta odat\)/);
  assert.match(s, /Daraja: 7/);
  assert.match(s, /AI xulosasi: Zo'r hafta\./);
  assert.ok(s.endsWith("Qo'shil!"));
});

test("tahlil matni: AI va taklif bo'lmasa — qo'shimcha qatorlar yo'q", () => {
  const s = buildAnalyticsText({ ...D, aiLine: null, totalHabits: 0, discipline: 77.6 }, { ...L, cta: ' ' });
  assert.doesNotMatch(s, /AI/);
  assert.match(s, /Bajarilgan odatlar: 145$/m);
  assert.match(s, /Intizom: 78%/);
  assert.ok(s.endsWith('Daraja: 7'));
});
