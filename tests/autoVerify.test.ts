// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeAutoCheck, validAutoCheck, autoCheckForm, metricThreshold, metricReached,
  timerRemainingMs, formatClock, splitMinutes, trustPercent, goodNeeded, normalizeVerifySource,
} from '../src/utils/autoVerify.ts';

test('tekshiruv turi va chegaralar (071 bilan bir xil)', () => {
  assert.equal(normalizeAutoCheck('timer'), 'timer');
  assert.equal(normalizeAutoCheck('gps'), 'none');
  assert.equal(normalizeAutoCheck(undefined), 'none');
  assert.equal(validAutoCheck('none', 'negative', 0), true);
  assert.equal(validAutoCheck('timer', 'positive', 240), true);
  assert.equal(validAutoCheck('timer', 'positive', 241), false);
  assert.equal(validAutoCheck('timer', 'negative', 20), false);
  assert.equal(validAutoCheck('steps', 'positive', 99), false);
  assert.equal(validAutoCheck('steps', 'positive', 100000), true);
  assert.equal(validAutoCheck('sleep', 'positive', 15), false);
});

test('forma: tekshiruv tanlanganda o\'lchov', () => {
  assert.deepEqual(autoCheckForm('timer', 1), { metric: 'time', target: 1, unit: '' });
  assert.deepEqual(autoCheckForm('timer', 500), { metric: 'time', target: 20, unit: '' });
  assert.deepEqual(autoCheckForm('steps', 1), { metric: 'count', target: 8000, unit: 'qadam' });
  assert.deepEqual(autoCheckForm('steps', 12000), { metric: 'count', target: 12000, unit: 'qadam' });
  assert.deepEqual(autoCheckForm('sleep', 8000), { metric: 'count', target: 7, unit: 'soat' });
});

test('Health Connect chegarasi', () => {
  assert.equal(metricThreshold('steps', 8000), 8000);
  assert.equal(metricThreshold('sleep', 7), 420);
  assert.equal(metricThreshold('timer', 20), null);
  assert.equal(metricReached('steps', 8000, 8000), true);
  assert.equal(metricReached('steps', 8000, 7999), false);
  assert.equal(metricReached('sleep', 7, 425), true);
  assert.equal(metricReached('sleep', 7, null), false);
  assert.equal(metricReached('none', 1, 5), false);
});

test('taymer va soat', () => {
  const start = '2026-12-06T10:00:00.000Z';
  const t0 = Date.parse(start);
  assert.equal(timerRemainingMs(start, 20, t0), 20 * 60_000);
  assert.equal(timerRemainingMs(start, 20, t0 + 19 * 60_000), 60_000);
  assert.equal(timerRemainingMs(start, 20, t0 + 25 * 60_000), 0);
  assert.equal(timerRemainingMs('yaroqsiz', 5, t0), 5 * 60_000);
  assert.equal(formatClock(65_000), '01:05');
  assert.equal(formatClock(64_001), '01:05'); // yuqoriga yaxlitlanadi
  assert.equal(formatClock(0), '00:00');
  assert.equal(formatClock(3_725_000), '1:02:05');
  assert.deepEqual(splitMinutes(425), { h: 7, m: 5 });
});

test('ishonch bali', () => {
  assert.equal(trustPercent(0, 0), null);
  assert.equal(trustPercent(9, 1), 90);
  assert.equal(trustPercent(2, 1), 67);
  assert.equal(goodNeeded(4, 0), 6);
  assert.equal(goodNeeded(12, 0), 0);
  assert.equal(goodNeeded(12, 2), 6); // 9*2 - 12
  assert.equal(normalizeVerifySource('spot'), 'spot');
  assert.equal(normalizeVerifySource('x'), null);
});
