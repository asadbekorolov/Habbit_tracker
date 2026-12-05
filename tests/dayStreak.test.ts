// Ishga tushirish: npm test
// Kunlik seriya (umumiy olov) — computeDayStreak.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeDayStreak, isStreakMilestone } from '../src/utils/streaks.ts';

const T = '2026-12-05'; // shanba

test('bugun bajarilgan: bugundan sanaladi, hafta qatori', () => {
  const s = computeDayStreak({ activeDates: ['2026-12-03', '2026-12-04', T], today: T });
  assert.equal(s.current, 3);
  assert.equal(s.doneToday, true);
  assert.equal(s.needsYesterday, false);
  assert.deepEqual(s.week.map((d) => d.mark), ['missed', 'missed', 'missed', 'missed', 'done', 'done', 'done']);
  assert.equal(s.week[6].date, T);
});

test('bugun hali bajarilmagan: zanjir uzilmaydi, kechadan sanaladi', () => {
  const s = computeDayStreak({ activeDates: ['2026-12-02', '2026-12-03', '2026-12-04'], today: T });
  assert.equal(s.current, 3);
  assert.equal(s.doneToday, false);
  assert.equal(s.week[6].mark, 'today');
});

test('bitta o\'tkazib yuborilgan kun zanjirni uzadi', () => {
  const s = computeDayStreak({ activeDates: ['2026-12-01', '2026-12-02', '2026-12-04', T], today: T });
  assert.equal(s.current, 2);
});

test('muzlatilgan kun sanaladi, dam olish kuni o\'tkaziladi', () => {
  const rest = new Set(['2026-11-30']);
  const s = computeDayStreak({
    activeDates: ['2026-11-28', '2026-11-29', '2026-12-01', '2026-12-02', '2026-12-04'],
    freezeDates: ['2026-12-03'],
    isRestDay: (d) => rest.has(d),
    today: T,
  });
  // 04, 03(muz), 02, 01, 30(dam — sanalmaydi), 29, 28
  assert.equal(s.current, 6);
  assert.equal(s.week.find((d) => d.date === '2026-12-03')?.mark, 'freeze');
  assert.equal(s.week.find((d) => d.date === '2026-11-30')?.mark, 'rest');
});

test('kecha ochiq va belgilanmagan: seriya saqlanadi, lekin kechani belgilash kerak', () => {
  const dates = ['2026-12-01', '2026-12-02', '2026-12-03'];
  const open = computeDayStreak({ activeDates: dates, today: T, yesterdayOpen: true });
  assert.equal(open.current, 3);
  assert.equal(open.needsYesterday, true);

  const closed = computeDayStreak({ activeDates: dates, today: T, yesterdayOpen: false });
  assert.equal(closed.current, 0);
  assert.equal(closed.needsYesterday, false);

  // Bugun bajarilgan, kecha ochiq: bugun + kechadan oldingilar
  const todayDone = computeDayStreak({ activeDates: [...dates, T], today: T, yesterdayOpen: true });
  assert.equal(todayDone.current, 4);
  assert.equal(todayDone.needsYesterday, true);
});

test('kechadan oldin hech narsa yo\'q — ogohlantirish yo\'q', () => {
  const s = computeDayStreak({ activeDates: [T], today: T, yesterdayOpen: true });
  assert.equal(s.current, 1);
  assert.equal(s.needsYesterday, false);
  assert.equal(computeDayStreak({ activeDates: [], today: T, yesterdayOpen: true }).current, 0);
});

test('oy va yil chegarasidan o\'tadi', () => {
  const s = computeDayStreak({ activeDates: ['2026-12-30', '2026-12-31', '2027-01-01'], today: '2027-01-01' });
  assert.equal(s.current, 3);
});

test('marralar', () => {
  assert.deepEqual([1, 2, 3, 7, 14, 21, 30, 45, 60, 100, 150].filter(isStreakMilestone), [3, 7, 14, 21, 30, 60, 100, 150]);
});
