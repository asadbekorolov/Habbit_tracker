// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeGroup, plannedOn, normalizeGuardianCode, formatGuardianCode, normalizeStatus } from '../src/utils/guardianReport.ts';

// 2026-12-07 — dushanba
const T = '2026-12-10'; // payshanba
const H = (id: string, extra: any = {}) => ({ id, name: id, created_at: '2026-11-01T00:00:00Z', ...extra });

test("ota-ona hisoboti: reja, foiz, bugungi holat", () => {
  const g = {
    id: 'g', name: '7-A', joined_at: '2026-12-08T05:00:00Z',
    habits: [H('a'), H('b', { days_of_week: [1, 3, 5] }), H('c', { created_at: '2026-12-10T03:00:00Z' }), H('old', { archived_at: '2026-12-09T10:00:00Z' })],
    logs: [
      { habit_id: 'a', date: '2026-12-08', status: 'approved' },
      { habit_id: 'a', date: '2026-12-09', status: 'auto' },
      { habit_id: 'b', date: '2026-12-09', status: 'rejected' },
      { habit_id: 'a', date: T, status: 'pending' },
      { habit_id: 'old', date: '2026-12-08', status: 'approved' },
    ],
  };
  const s = summarizeGroup(g, '2026-12-07', T);
  // 07: qo'shilmagan; 08 (sesh): a, old; 09 (chor): a, b; 10 (pay): a, c
  assert.deepEqual(s.days.map((d) => [d.planned, d.done]), [[0, 0], [2, 2], [2, 1], [2, 0]]);
  assert.equal(s.pct, 50);
  assert.deepEqual(s.todayHabits.map((h) => [h.id, h.state]), [['a', 'pending'], ['b', 'off'], ['c', 'todo']]);
});

test("ota-ona hisoboti: reja yo'q — foiz null; holatlar; kod", () => {
  const s = summarizeGroup({ id: 'g', name: 'x', habits: [], logs: [] }, '2026-12-09', T);
  assert.equal(s.pct, null);
  assert.equal(plannedOn(H('z'), '2026-10-31', '0000-01-01'), false);
  assert.deepEqual(['approved', 'auto', 'pending', 'rejected', 'undone'].map(normalizeStatus), ['done', 'done', 'pending', 'rejected', 'undone']);
  assert.equal(normalizeGuardianCode(' ab-cde 12345xyz'), 'ABCDE12345');
  assert.equal(formatGuardianCode('abcde12345'), 'ABCDE-12345');
  assert.equal(formatGuardianCode('abc'), 'ABC');
});
