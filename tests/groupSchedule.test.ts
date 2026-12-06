// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isScheduledOn, makeIsOffDay, daysLabel, reviewableItems, fitSize, normalizeApprovalMode } from '../src/utils/groupSchedule.ts';
import { streakEndingOn } from '../src/utils/groupFeed.ts';

const UZ = ["Ya", "Du", "Se", "Ch", "Pa", "Ju", "Sh"];

test('jadval: rejadagi kun', () => {
  // 2026-12-07 — dushanba, 2026-12-06 — yakshanba
  assert.equal(isScheduledOn({ days_of_week: [1, 2, 3, 4, 5] }, '2026-12-07'), true);
  assert.equal(isScheduledOn({ days_of_week: [1, 2, 3, 4, 5] }, '2026-12-06'), false);
  assert.equal(isScheduledOn({ days_of_week: null }, '2026-12-06'), true);
});

test('jadval: dam kuni va seriya', () => {
  const off = makeIsOffDay([{ days_of_week: [1, 2, 3, 4, 5] }, { days_of_week: [5] }]);
  assert.equal(off('2026-12-06'), true);   // Ya
  assert.equal(off('2026-12-05'), true);   // Sh
  assert.equal(off('2026-12-04'), false);  // Ju
  assert.equal(makeIsOffDay([])('2026-12-06'), false);
  // Ju(4) + Du(7): dam kunlari seriyani uzmaydi
  const dates = new Set(['2026-12-03', '2026-12-04', '2026-12-07']);
  assert.equal(streakEndingOn(dates, '2026-12-07', off), 3);
  assert.equal(streakEndingOn(dates, '2026-12-07'), 1);
  assert.equal(streakEndingOn(dates, '2026-12-06', off), 0);
});

test('jadval: kunlar yorlig\'i', () => {
  assert.equal(daysLabel([1, 2, 3, 4, 5, 6, 7], UZ), null);
  assert.equal(daysLabel([1, 2, 3, 4, 5], UZ), 'Du–Ju');
  assert.equal(daysLabel([1, 3, 5], UZ), 'Du, Ch, Ju');
  assert.equal(daysLabel([6, 7], UZ), 'Sh, Ya');
});

test('tekshirish ro\'yxati: peer', () => {
  const habits = [{ id: 'h1', approval_mode: 'peer' }, { id: 'h2', approval_mode: 'admin' }];
  const pending = [
    { id: '1', user_id: 'me', group_habit_id: 'h1' },
    { id: '2', user_id: 'a', group_habit_id: 'h1' },
    { id: '3', user_id: 'a', group_habit_id: 'h2' },
  ];
  assert.deepEqual(reviewableItems(pending, habits, 'me', false).map((p) => p.id), ['2']);
  assert.equal(reviewableItems(pending, habits, 'me', true).length, 3);
  assert.equal(normalizeApprovalMode('x'), 'admin');
});

test('rasm o\'lchami', () => {
  assert.deepEqual(fitSize(4000, 3000, 1280), { w: 1280, h: 960 });
  assert.deepEqual(fitSize(800, 600, 1280), { w: 800, h: 600 });
  assert.deepEqual(fitSize(0, 10, 1280), { w: 0, h: 0 });
});
