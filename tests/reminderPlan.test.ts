// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  capWeekday, dailyReminderKind, habitReminderIds, parseTime, planHabitReminders,
  readNotifPrefs, reminderSignature, stableId,
} from '../src/utils/reminderPlan.ts';

test('eslatma sozlamalari: standart va buzilgan qiymat', () => {
  assert.deepEqual(readNotifPrefs(null), { enabled: true, time: '21:00' });
  assert.deepEqual(readNotifPrefs('{bad'), { enabled: true, time: '21:00' });
  assert.deepEqual(readNotifPrefs('{"enabled":false,"time":"07:30"}'), { enabled: false, time: '07:30' });
  assert.deepEqual(readNotifPrefs('{"enabled":true,"time":"9:5"}'), { enabled: true, time: '21:00' });
  assert.deepEqual(parseTime('00:00'), { hour: 0, minute: 0 });
  assert.equal(parseTime('24:00'), null);
});

test('id: barqaror, musbat, Android int oralig\'ida, odat ichida takrorlanmaydi', () => {
  const ids = habitReminderIds('3f2c1a90-1111-4222-8333-abcdefabcdef');
  assert.equal(ids.length, 8);
  assert.equal(new Set(ids).size, 8);
  assert.ok(ids.every((i) => Number.isInteger(i) && i >= 0 && i < 2147483647));
  assert.equal(ids[0], stableId('3f2c1a90-1111-4222-8333-abcdefabcdef'));
  assert.deepEqual([1, 2, 6, 7].map(capWeekday), [2, 3, 7, 1]);
});

test('reja: har kuni — bitta; hafta kunlari — kuniga bittadan; begona va o\'chirilgan odat kirmaydi', () => {
  const habits = [
    { id: 'a', name: 'Kitob', days_of_week: null },
    { id: 'b', name: 'Sport', days_of_week: [5, 1, 3, 3] },
    { id: 'c', name: 'Yoga', days_of_week: [1, 2, 3, 4, 5, 6, 7] },
    { id: 'd', name: 'Arxiv', days_of_week: [], is_active: false },
  ];
  const plan = planHabitReminders([
    { habitId: 'a', time: '07:30' }, { habitId: 'b', time: '18:00' }, { habitId: 'c', time: '06:00' },
    { habitId: 'd', time: '09:00' }, { habitId: 'boshqa-hisob', time: '10:00' }, { habitId: 'a2', time: 'xx' },
  ], habits);
  const of = (id: string) => plan.filter((p) => p.habitId === id);
  assert.deepEqual(of('a').map((p) => [p.weekday, p.hour, p.minute]), [[undefined, 7, 30]]);
  assert.deepEqual(of('b').map((p) => p.weekday).sort(), [1, 3, 5]);
  assert.equal(of('c').length, 1);
  assert.equal(of('c')[0].weekday, undefined);
  assert.equal(of('d').length, 0);
  assert.equal(plan.length, 5);
  assert.equal(new Set(plan.map((p) => p.id)).size, 5);
  // Har bir rejadagi id shu odatning bekor qilinadigan id'lari ichida
  for (const p of plan) assert.ok(habitReminderIds(p.habitId).includes(p.id));
});

test('imzo: nom, vaqt, til yoki aniqlik o\'zgarsa — o\'zgaradi', () => {
  const habits = [{ id: 'a', name: 'Kitob' }];
  const base = { lang: 'uz', exact: false, daily: '21:00', plan: planHabitReminders([{ habitId: 'a', time: '07:30' }], habits) };
  const sig = reminderSignature(base);
  assert.equal(reminderSignature({ ...base }), sig);
  assert.notEqual(reminderSignature({ ...base, lang: 'ru' }), sig);
  assert.notEqual(reminderSignature({ ...base, exact: true }), sig);
  assert.notEqual(reminderSignature({ ...base, daily: null }), sig);
  assert.notEqual(reminderSignature({ ...base, plan: planHabitReminders([{ habitId: 'a', time: '07:30' }], [{ id: 'a', name: 'Kitob o\'qish' }]) }), sig);
});

test('kunlik eslatma matni vaqtga mos', () => {
  assert.equal(dailyReminderKind(5), 'morning');
  assert.equal(dailyReminderKind(11), 'morning');
  assert.equal(dailyReminderKind(12), 'afternoon');
  assert.equal(dailyReminderKind(18), 'evening');
  assert.equal(dailyReminderKind(2), 'evening');
});
