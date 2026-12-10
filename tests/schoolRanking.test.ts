// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankClasses, schoolTotals, normalizeSchoolCode } from '../src/utils/schoolRanking.ts';

const row = (name: string, members: number, planned: number, done: number, tp = 0, td = 0) =>
  ({ group_id: name, name, members, planned, done, today_planned: tp, today_done: td });

test("maktab reytingi: foiz, teng o'rin, rejasiz oxirida", () => {
  const r = rankClasses([row('7-B', 10, 100, 80), row('7-A', 30, 300, 240, 30, 15), row('8-A', 5, 0, 0), row('9-A', 20, 200, 190)]);
  assert.deepEqual(r.map((c) => [c.name, c.pct, c.rank]), [['9-A', 95, 1], ['7-A', 80, 2], ['7-B', 80, 2], ['8-A', null, null]]);
  assert.equal(r[1].todayPct, 50);
  assert.equal(r[0].todayPct, null);
});

test("maktab umumiy va kod", () => {
  assert.deepEqual(schoolTotals([row('a', 10, 100, 50, 10, 10), row('b', 5, 50, 50, 0, 0)]), { members: 15, pct: 67, todayPct: 100 });
  assert.deepEqual(schoolTotals([]), { members: 0, pct: null, todayPct: null });
  assert.equal(normalizeSchoolCode(' ab12-cd34 ef'), 'AB12CD34');
});
