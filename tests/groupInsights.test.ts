// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isDoneLog, dayList, memberHeatmap, heatmapPct, habitHealth, periodRange, buildReport, reportSheets,
} from '../src/utils/groupInsights.ts';
import { buildXlsx, crc32, colName, zipStore, safeFileName } from '../src/utils/xlsx.ts';

const L = (user_id: string, group_habit_id: string, log_date: string, approval_status: string | null = 'approved', completed = true) =>
  ({ user_id, group_habit_id, log_date, approval_status, completed });

test('bajarilgan log va kunlar', () => {
  assert.equal(isDoneLog(L('a', 'h', '2026-12-01', 'approved')), true);
  assert.equal(isDoneLog(L('a', 'h', '2026-12-01', 'auto')), true);
  assert.equal(isDoneLog(L('a', 'h', '2026-12-01', null)), true);
  assert.equal(isDoneLog(L('a', 'h', '2026-12-01', 'pending')), false);
  assert.equal(isDoneLog(L('a', 'h', '2026-12-01', 'approved', false)), false);
  assert.deepEqual(dayList('2026-11-29', '2026-12-02'), ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
  assert.deepEqual(dayList('2026-12-02', '2026-12-01'), []);
});

// 2026-12-07 — dushanba
const habits = [
  { id: 'read', name: 'Kitob' },                                   // har kuni
  { id: 'gym', name: 'Sport', days_of_week: [1, 3, 5] },           // Du, Ch, Ju
  { id: 'new', name: 'Yangi', from: '2026-12-10' },                // 10-dan boshlab
];

test('issiqlik xaritasi', () => {
  const logs = [
    L('a', 'read', '2026-12-07'), L('a', 'gym', '2026-12-07'),   // to'liq
    L('a', 'read', '2026-12-08'),                                 // Se: faqat kitob rejada — to'liq
    L('a', 'gym', '2026-12-09', 'pending'),                       // kutilmoqda — hisoblanmaydi
    L('a', 'read', '2026-12-09'),                                 // qisman (1/2)
    L('b', 'read', '2026-12-10'),                                 // boshqa a'zo
  ];
  const cells = memberHeatmap({ id: 'a', since: '2026-12-07' }, habits, logs, dayList('2026-12-06', '2026-12-10'));
  assert.deepEqual(cells.map((c) => c.level), ['before', 'full', 'full', 'partial', 'none']);
  assert.deepEqual(cells.map((c) => c.scheduled), [0, 2, 1, 2, 2]);
  assert.equal(heatmapPct(cells), Math.round((2 + 1 + 1) / 7 * 100));
  const off = memberHeatmap({ id: 'a', since: '2026-01-01' }, [{ id: 'gym', name: 'S', days_of_week: [1] }], [], ['2026-12-08']);
  assert.equal(off[0].level, 'off');
  assert.equal(heatmapPct(off), null);
});

test('odatlar holati: past va tushayotgan', () => {
  const today = '2026-12-14';
  const members = [{ id: 'a', since: '2026-01-01' }, { id: 'b', since: '2026-01-01' }];
  const logs: ReturnType<typeof L>[] = [];
  // "read": oldingi 7 kun — hamma bajargan, oxirgi 7 kun — faqat a 2 marta
  for (let i = 7; i < 14; i++) for (const u of ['a', 'b']) logs.push(L(u, 'read', `2026-12-${String(14 - i).padStart(2, '0')}`));
  logs.push(L('a', 'read', '2026-12-13'), L('a', 'read', '2026-12-14'));
  // "water": oxirgi 7 kun — 13 ta bajarilgan
  for (let d = 8; d <= 14; d++) for (const u of ['a', 'b']) if (!(u === 'b' && d === 8)) logs.push(L(u, 'water', `2026-12-${String(d).padStart(2, '0')}`));
  const res = habitHealth([{ id: 'read', name: 'Kitob' }, { id: 'water', name: 'Suv' }, { id: 'none', name: 'Yo\'q', days_of_week: [] as number[], from: '2027-01-01' }],
    logs, members, today, 7);
  const read = res.find((h) => h.id === 'read')!;
  const water = res.find((h) => h.id === 'water')!;
  assert.equal(read.pct, Math.round(2 / 14 * 100));
  assert.equal(read.prevPct, 100);
  assert.equal(read.fading, true);
  assert.equal(water.pct, Math.round(13 / 14 * 100));
  assert.equal(water.fading, false);
  assert.equal(res[0].id, 'read'); // eng pasti birinchi
  assert.equal(res[res.length - 1].pct, null); // hali boshlanmagan — oxirida
});

test('davrlar', () => {
  assert.deepEqual(periodRange('this_week', '2026-12-10'), { from: '2026-12-07', to: '2026-12-10' });
  assert.deepEqual(periodRange('last_week', '2026-12-10'), { from: '2026-11-30', to: '2026-12-06' });
  assert.deepEqual(periodRange('this_month', '2026-12-10'), { from: '2026-12-01', to: '2026-12-10' });
  assert.deepEqual(periodRange('last_month', '2026-12-10'), { from: '2026-11-01', to: '2026-11-30' });
  assert.deepEqual(periodRange('last_month', '2027-01-05'), { from: '2026-12-01', to: '2026-12-31' });
});

test('hisobot', () => {
  const members = [{ id: 'a', since: '2026-12-01', name: 'Ali' }, { id: 'b', since: '2026-12-09', name: 'Bek' }, { id: 'c', since: '2026-12-01', name: 'Cho\'lpon' }];
  const hs = [{ id: 'read', name: 'Kitob' }, { id: 'gym', name: 'Sport', days_of_week: [1, 3, 5] }];
  const logs = [
    L('a', 'read', '2026-12-07'), L('a', 'gym', '2026-12-07'), L('a', 'read', '2026-12-08'),
    L('a', 'read', '2026-12-09', 'pending'), L('a', 'gym', '2026-12-09', 'rejected'),
    L('b', 'read', '2026-12-09'), L('b', 'gym', '2026-12-09'), L('b', 'read', '2026-12-10'),
    L('b', 'read', '2026-12-05'), // qo'shilishdan oldin — hisobga olinmaydi
  ];
  const r = buildReport(members, hs, logs, '2026-12-07', '2026-12-10');
  // a: kitob 4 + sport (Du, Ch) 2 = 6 imkoniyat
  const a = r.rows.find((x) => x.id === 'a')!;
  assert.deepEqual([a.done, a.possible, a.pending, a.rejected, a.activeDays], [3, 6, 1, 1, 2]);
  const b = r.rows.find((x) => x.id === 'b')!;
  assert.deepEqual([b.done, b.possible, b.pct], [3, 3, 100]); // 9-10: kitob 2 + sport (Ch) 1
  assert.deepEqual(r.rows.map((x) => x.id), ['b', 'a', 'c']);
  assert.equal(r.rows[2].pct, 0);
  assert.deepEqual(r.habitRows.map((h) => [h.id, h.done, h.possible]), [['read', 4, 4 + 2 + 4], ['gym', 2, 2 + 1 + 2]]);

  const labels = { members: "A'zolar", habits: 'Odatlar', n: '№', member: "A'zo", habit: 'Odat', done: 'Bajarildi', possible: 'Rejada', pct: '%',
    pending: 'Kutilmoqda', rejected: 'Rad etildi', activeDays: 'Faol kunlar', group: 'Guruh', period: 'Davr' };
  const sheets = reportSheets(r, labels, '9-B', '2026-12-07', '2026-12-10');
  assert.equal(sheets.length, 2);
  assert.deepEqual(sheets[0].rows[0], ['№', "A'zo", 'Bajarildi', 'Rejada', '%', 'Kutilmoqda', 'Rad etildi', 'Faol kunlar']);
  assert.deepEqual(sheets[0].rows[1], [1, 'Bek', 3, 3, 100, 0, 0, 2]);
});

test('xlsx: zip va ustun nomlari', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  assert.deepEqual([0, 25, 26, 27, 701, 702].map(colName), ['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  const z = zipStore([{ name: 'a.txt', data: new TextEncoder().encode('salom') }]);
  const dv = new DataView(z.buffer);
  assert.equal(dv.getUint32(0, true), 0x04034b50);
  assert.equal(dv.getUint32(z.length - 22, true), 0x06054b50);
  const x = buildXlsx([{ name: 'A/B: sinov', rows: [['Ism', 'Son'], ['<Ali & "Vali">', 5]] }, { name: 'a/b: sinov', rows: [] }]);
  const text = new TextDecoder().decode(x);
  assert.ok(text.includes('&lt;Ali &amp; &quot;Vali&quot;&gt;'));
  assert.ok(text.includes('<v>5</v>'));
  assert.ok(text.includes('name="A B  sinov"') && text.includes('name="a b  sinov 2"'));
  assert.equal(safeFileName('9-B: hisobot / dekabr'), '9-B_hisobot_dekabr');
});
