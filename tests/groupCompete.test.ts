// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { teamStandings, weeklyTrend, trendDelta, badgeViews, groupAgeDays, isBadgeKey } from '../src/utils/groupCompete.ts';

const L = (user_id: string, log_date: string) => ({ user_id, log_date });

// 2026-12-07 — dushanba
const habits = [{ id: 'read' }, { id: 'gym', days_of_week: [1, 3, 5] }];

test('jamoalar: o\'rtacha foiz, son emas', () => {
  const members = [
    { id: 'a', since: '2026-01-01' }, { id: 'b', since: '2026-01-01' }, { id: 'c', since: '2026-01-01' },
    { id: 'd', since: '2026-12-09' }, // 9-dan
  ];
  // 7–9 dekabr: Du 2, Se 1, Ch 2 = 5 imkoniyat
  const logs = [
    L('a', '2026-12-07'), L('a', '2026-12-07'), L('a', '2026-12-08'), L('a', '2026-12-09'), L('a', '2026-12-09'), // 5/5
    L('a', '2026-12-08'), L('a', '2026-12-08'), // ortiqcha — 1 tadan oshmaydi
    L('b', '2026-12-07'),                                                                                         // 1/5
    L('c', '2026-12-07'), L('c', '2026-12-08'), L('c', '2026-12-09'),                                             // 3/5
    L('d', '2026-12-09'), L('d', '2026-12-09'),                                                                   // 2/2
    L('c', '2026-12-01'),                                                                                         // davrdan tashqari
  ];
  const teams = [
    { id: 'big', name: 'Katta', memberIds: ['a', 'b', 'c'] },   // (100 + 20 + 60) / 3 = 60
    { id: 'small', name: 'Kichik', memberIds: ['d'] },          // 100
    { id: 'empty', name: 'Bo\'sh', memberIds: ['zz'] },
    { id: 'tie', name: 'Teng', memberIds: ['d'] },
  ];
  const r = teamStandings(teams, members, habits, logs, '2026-12-07', '2026-12-09');
  assert.deepEqual(r.map((x) => [x.id, x.pct, x.rank, x.size]), [
    ['small', 100, 1, 1], ['tie', 100, 1, 1], ['big', 60, 3, 3], ['empty', null, null, 0],
  ]);
});

test('tendensiya va farq', () => {
  const members = [{ id: 'a', since: '2026-11-01' }];
  const logs: ReturnType<typeof L>[] = [];
  // 23–29 noyabr: har kuni kitob (sport yo'q) → 7 / (7 + 3) = 70%
  for (let d = 23; d <= 29; d++) logs.push(L('a', `2026-11-${d}`));
  // 30 noyabr – 6 dekabr: hammasi → 100%
  for (const d of ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']) logs.push(L('a', d), L('a', d));
  // Joriy hafta (7–8): 1 ta
  logs.push(L('a', '2026-12-07'));
  const w = weeklyTrend(members, habits, logs, '2026-12-08', 3);
  assert.deepEqual(w.map((x) => [x.weekStart, x.pct, x.partial]), [
    ['2026-11-23', 70, false], ['2026-11-30', 100, false], ['2026-12-07', Math.round(1 / 3 * 100), true],
  ]);
  assert.equal(trendDelta(w), 30);
  assert.equal(trendDelta(w.slice(1)), null);
  // Odat keyin qo'shilgan — oldingi kunlar hisobga olinmaydi
  const late = weeklyTrend(members, [{ id: 'x', from: '2026-12-07' }], [L('a', '2026-12-07')], '2026-12-07', 2);
  assert.deepEqual(late.map((x) => x.pct), [null, 100]);
});

test('nishonlar ko\'rinishi', () => {
  assert.equal(isBadgeKey('total_1000'), true);
  assert.equal(isBadgeKey('total_5'), false);
  assert.equal(groupAgeDays('2026-12-01', '2026-12-06'), 5);
  const rows = [
    { badge: 'together_30', earned_at: '2026-11-01T10:00:00Z' },
    { badge: 'perfect_week', period: '2026-11-16', earned_at: '2026-11-24T10:00:00Z' },
    { badge: 'perfect_week', period: '2026-11-30', earned_at: '2026-12-07T10:00:00Z' },
  ];
  const v = badgeViews(rows, 64, 250, 5);
  assert.deepEqual(v.map((b) => [b.key, b.earned, b.count]), [
    ['together_30', true, 1], ['together_100', false, 0], ['total_100', false, 0], ['perfect_week', true, 2],
  ]);
  assert.deepEqual(v[1].progress, { value: 64, target: 100 });
  assert.deepEqual(v[2].progress, { value: 100, target: 100 }); // server hali bermagan — to'la
  assert.equal(v[3].last, '2026-11-30');
  // Bitta a'zo — "birga" sanalmaydi
  assert.deepEqual(badgeViews([], 400, 0, 1)[0].progress, { value: 0, target: 30 });
});
