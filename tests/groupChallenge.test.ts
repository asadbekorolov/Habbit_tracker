// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  challengeStatus, daysLeft, challengeLength, scheduledDays, teamTotal, contributions,
  dailyStandings, visibleChallenges, canAddChallenge, challengeLogsFrom, type Challenge,
} from '../src/utils/groupChallenge.ts';
import { groupStreak, weekSummary, makeDayComplete } from '../src/utils/groupStreak.ts';

// 2026-12-07 — dushanba
const base: Challenge = {
  id: 'c1', group_id: 'g', title: 'Kitob', kind: 'daily', group_habit_id: 'h1', target: null,
  start_date: '2026-12-07', end_date: '2026-12-13',
  group_habits: { name: 'Kitob', days_of_week: [1, 2, 3, 4, 5] },
};

test('musobaqa: holat va kunlar', () => {
  assert.equal(challengeStatus(base, '2026-12-06'), 'upcoming');
  assert.equal(challengeStatus(base, '2026-12-07'), 'active');
  assert.equal(challengeStatus(base, '2026-12-13'), 'active');
  assert.equal(challengeStatus(base, '2026-12-14'), 'ended');
  assert.equal(challengeLength(base), 7);
  assert.equal(daysLeft(base, '2026-12-05'), 2);
  assert.equal(daysLeft(base, '2026-12-13'), 1);
  assert.equal(daysLeft(base, '2026-12-14'), 0);
  assert.deepEqual(scheduledDays(base, [1, 2, 3, 4, 5]).length, 5);
  assert.deepEqual(scheduledDays(base, null, '2026-12-08'), ['2026-12-07', '2026-12-08']);
});

const logs = [
  { user_id: 'a', log_date: '2026-12-07', group_habit_id: 'h1', reps: 20 },
  { user_id: 'a', log_date: '2026-12-08', group_habit_id: 'h1', reps: 30 },
  { user_id: 'a', log_date: '2026-12-12', group_habit_id: 'h1', reps: 10 }, // shanba — rejada yo'q
  { user_id: 'b', log_date: '2026-12-07', group_habit_id: 'h1', reps: null },
  { user_id: 'b', log_date: '2026-12-08', group_habit_id: 'h2', reps: 5 },  // boshqa odat
  { user_id: 'b', log_date: '2026-12-06', group_habit_id: 'h1', reps: 5 },  // muddatdan oldin
  { user_id: 'gone', log_date: '2026-12-07', group_habit_id: 'h1', reps: 40 },
];

test('musobaqa: umumiy maqsad', () => {
  const team: Challenge = { ...base, kind: 'team', target: 100 };
  assert.equal(teamTotal(team, logs), 20 + 30 + 10 + 1 + 40);
  assert.deepEqual(contributions(team, logs, ['b', 'a', 'c']), [
    { userId: 'a', amount: 60 },
    { userId: 'b', amount: 1 },
  ]);
  // Odatsiz — hamma odat hisoblanadi
  assert.equal(teamTotal({ ...team, group_habit_id: null }, logs), 106);
});

test('musobaqa: kunlik natija', () => {
  const s = dailyStandings(base, logs, ['b', 'a', 'c', 'd'], '2026-12-09');
  assert.deepEqual(s.map((r) => [r.userId, r.done, r.rank]), [['a', 2, 1], ['b', 1, 2], ['c', 0, 3], ['d', 0, 3]]);
  assert.equal(s[0].possible, 3);
  assert.equal(s[0].total, 5);
  // Odatsiz musobaqa — har kun rejada, istalgan odat
  const any = dailyStandings({ ...base, group_habit_id: null }, logs, ['a', 'b'], '2026-12-13');
  assert.deepEqual(any.map((r) => r.done), [3, 2]);
  assert.equal(any[0].total, 7);
});

test('musobaqa: ro\'yxat va limit', () => {
  const list: Challenge[] = [
    { ...base, id: 'old', start_date: '2026-11-01', end_date: '2026-11-20' },
    { ...base, id: 'recent', start_date: '2026-11-20', end_date: '2026-12-03' },
    { ...base, id: 'up', start_date: '2026-12-10', end_date: '2026-12-20' },
    { ...base, id: 'a2', start_date: '2026-12-01', end_date: '2026-12-30' },
    { ...base, id: 'a1', start_date: '2026-12-05', end_date: '2026-12-10' },
  ];
  assert.deepEqual(visibleChallenges(list, '2026-12-07').map((c) => c.id), ['a1', 'a2', 'up', 'recent']);
  assert.equal(canAddChallenge(list, '2026-12-07'), false);
  assert.equal(canAddChallenge(list.slice(0, 4), '2026-12-07'), true);
  assert.equal(challengeLogsFrom(list), '2026-11-01');
  assert.equal(challengeLogsFrom([]), null);
});

test('guruh seriyasi', () => {
  const members = [{ id: 'a', since: '2026-12-01' }, { id: 'b', since: '2026-12-01' }, { id: 'c', since: '2026-12-09' }];
  const L = (u: string, d: string) => ({ user_id: u, log_date: d });
  const sl = [
    L('a', '2026-12-04'), L('b', '2026-12-04'), // Ju — to'liq
    // 05, 06 — dam (Sh, Ya)
    L('a', '2026-12-07'), L('b', '2026-12-07'),
    L('a', '2026-12-08'), L('b', '2026-12-08'),
    L('a', '2026-12-09'), // c qo'shildi, b va c bajarmadi
  ];
  const weekend = (d: string) => d === '2026-12-05' || d === '2026-12-06';
  // 08 kuni: bugun to'liq → 07, 08 + dam kunlari o'tib 04 → 3
  assert.equal(groupStreak({ members, logs: sl, today: '2026-12-08', isOffDay: weekend }).current, 3);
  // 09 kuni: bugun hali to'liq emas → kechagacha 3, bugun 1/3
  const r = groupStreak({ members, logs: sl, today: '2026-12-09', isOffDay: weekend });
  assert.deepEqual(r, { current: 3, todayDone: 1, todayNeeded: 3, todayComplete: false });
  // Dam kunisiz — 05 uzadi
  assert.equal(groupStreak({ members, logs: sl, today: '2026-12-09' }).current, 2);
  // 10 kuni: 09 to'liq bo'lmadi → 0
  assert.equal(groupStreak({ members, logs: sl, today: '2026-12-10', isOffDay: weekend }).current, 0);
  assert.equal(groupStreak({ members: [], logs: sl, today: '2026-12-10' }).current, 0);
  assert.equal(makeDayComplete(members, sl)('2026-12-08'), true);
});

test('haftalik xulosa', () => {
  const members = [{ id: 'a', since: '2026-11-01' }, { id: 'b', since: '2026-11-01' }, { id: 'c', since: '2026-12-02' }];
  const L = (u: string, d: string) => ({ user_id: u, log_date: d });
  const sl = [
    // o'tgan hafta (11-23 … 11-29)
    L('a', '2026-11-24'), L('a', '2026-11-25'), L('b', '2026-11-24'),
    // hafta (11-30 … 12-06)
    L('a', '2026-11-30'), L('a', '2026-12-01'), L('a', '2026-12-02'), L('a', '2026-12-03'),
    L('b', '2026-11-30'), L('b', '2026-12-01'), L('b', '2026-12-02'),
    L('c', '2026-12-02'),
    L('x', '2026-12-02'), // chiqib ketgan
  ];
  const s = weekSummary({ members, logs: sl, weekStart: '2026-11-30' });
  assert.equal(s.weekEnd, '2026-12-06');
  assert.equal(s.total, 8);
  assert.equal(s.prevTotal, 3);
  assert.equal(s.activeCount, 3);
  assert.equal(s.memberCount, 3);
  assert.deepEqual(s.top, { userId: 'a', points: 4 });
  assert.deepEqual(s.improved, { userId: 'b', delta: 2 });
  // 11-30, 12-01 (c hali yo'q) va 12-02 (hamma) — to'liq
  assert.equal(s.perfectDays, 3);
  const empty = weekSummary({ members, logs: [], weekStart: '2026-11-30' });
  assert.equal(empty.top, null);
  assert.equal(empty.improved, null);
});
