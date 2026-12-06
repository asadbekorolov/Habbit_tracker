// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFeed, waitingMembers, streakEndingOn, isStreakMilestone, indexReactions, toggleReactionLocal,
  visibleRanking, normalizeRatingMode, type FeedLog,
} from '../src/utils/groupFeed.ts';

const T = '2026-12-06', Y = '2026-12-05';

test('lenta: faqat tasdiqlangan va hozirgi a\'zolar, yangisi birinchi', () => {
  const logs: FeedLog[] = [
    { id: '1', user_id: 'a', log_date: T, approval_status: 'auto', created_at: `${T}T05:00:00Z` },
    { id: '2', user_id: 'b', log_date: T, approval_status: 'pending', created_at: `${T}T06:00:00Z` },
    { id: '3', user_id: 'b', log_date: Y, approval_status: 'approved', created_at: `${Y}T06:00:00Z`, approved_at: `${T}T07:00:00Z` },
    { id: '4', user_id: 'gone', log_date: T, approval_status: 'approved', created_at: `${T}T08:00:00Z` },
    { id: '5', user_id: 'a', log_date: Y, approval_status: 'rejected', created_at: `${Y}T08:00:00Z` },
    { id: '6', user_id: 'a', log_date: Y, approval_status: null, created_at: `${Y}T04:00:00Z`, group_habits: { name: 'Suv', emoji: 'Droplet' } },
  ];
  const ev = buildFeed({ logs, scoreLogs: [], memberIds: ['a', 'b'], days: [T] });
  assert.deepEqual(ev.map((e) => e.key), ['d:3', 'd:1', 'd:6']);
  const last = ev[2];
  assert.ok(last.kind === 'done' && last.habitName === 'Suv' && last.habitEmoji === 'Droplet');
});

test('lenta: seriya bosqichi o\'sha kungi bajarilishdan keyin', () => {
  const scoreLogs = [T, Y, '2026-12-04'].map((d) => ({ user_id: 'a', log_date: d }));
  const logs: FeedLog[] = [{ id: '1', user_id: 'a', log_date: T, approval_status: 'auto', created_at: `${T}T05:00:00Z` }];
  const ev = buildFeed({ logs, scoreLogs, memberIds: ['a'], days: [T, Y] });
  assert.deepEqual(ev.map((e) => e.key), ['s:a:2026-12-06', 'd:1']);
  assert.ok(ev[0].kind === 'streak' && ev[0].streak === 3);
});

test('seriya: hisoblash va bosqichlar', () => {
  const s = new Set([T, Y, '2026-12-03']);
  assert.equal(streakEndingOn(s, T), 2);
  assert.equal(streakEndingOn(s, '2026-12-04'), 0);
  assert.deepEqual([1, 3, 7, 8, 30, 100, 150, 175].map(isStreakMilestone), [false, true, true, false, true, true, true, false]);
});

test('turtki: bugun belgilamaganlar, o\'zimsiz', () => {
  const logs: FeedLog[] = [
    { id: '1', user_id: 'a', log_date: T, approval_status: 'pending' },
    { id: '2', user_id: 'b', log_date: T, approval_status: 'rejected' },
    { id: '3', user_id: 'c', log_date: Y, approval_status: 'approved' },
  ];
  assert.deepEqual(waitingMembers(['me', 'a', 'b', 'c'], logs, T, 'me'), ['b', 'c']);
});

test('reaksiyalar: indeks va optimistik almashtirish', () => {
  const idx = indexReactions([
    { log_id: 'l1', user_id: 'a', kind: 'fire' },
    { log_id: 'l1', user_id: 'b', kind: 'fire' },
    { log_id: 'l1', user_id: 'a', kind: 'heart' },
  ]);
  assert.deepEqual(idx, { l1: { fire: ['a', 'b'] } });
  const off = toggleReactionLocal(idx, 'l1', 'fire', 'a');
  assert.deepEqual(off.l1.fire, ['b']);
  assert.deepEqual(idx.l1.fire, ['a', 'b'], 'asl indeks o\'zgarmaydi');
  assert.deepEqual(toggleReactionLocal(off, 'l2', 'clap', 'a').l2, { clap: ['a'] });
});

test('reyting ko\'rinishi', () => {
  const rows = [1, 2, 2, 4, 5].map((rank, i) => ({ userId: `u${i}`, rank }));
  assert.equal(visibleRanking(rows, 'full', 'u4', false).length, 5);
  assert.deepEqual(visibleRanking(rows, 'top3', 'u4', false).map((r) => r.userId), ['u0', 'u1', 'u2', 'u4']);
  assert.deepEqual(visibleRanking(rows, 'self', 'u3', false).map((r) => r.userId), ['u3']);
  assert.equal(visibleRanking(rows, 'self', 'u3', true).length, 5, 'sardor hammasini ko\'radi');
  assert.equal(normalizeRatingMode('x'), 'full');
  assert.equal(normalizeRatingMode('top3'), 'top3');
});
