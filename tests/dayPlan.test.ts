// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDayPlan, dayPresetOf, suggestBlock, durationMinutes, minutesBefore, shiftWeekday,
  routineNotificationSignature, type PlanBlock,
} from '../src/utils/dayPlan.ts';
import type { Habit, Routine, RoutineItem } from '../src/services/supabase.ts';

const item = (id: string, extra: Partial<RoutineItem> = {}): RoutineItem => ({
  id, routine_id: 'r', title: id, order_index: 0, is_completed_today: false, updated_at: '', habit_id: null, ...extra,
});
const routine = (id: string, start: string, end: string, extra: Partial<Routine> = {}): Routine => ({
  id, user_id: 'u', title: id, time_start: `${start}:00`, time_end: `${end}:00`, icon_name: 'Sun',
  days_of_week: [1, 2, 3, 4, 5, 6, 7], is_active: true, created_at: '', items: [], ...extra,
});
const habit = (id: string, extra: Partial<Habit> = {}): Habit => ({
  id, user_id: 'u', name: id, emoji: 'Sparkles', type: 'positive', is_active: true, created_at: '', ...extra,
});

const ROUTINES = [
  routine('tong', '06:30', '08:00', { items: [item('suv'), item('kitob', { habit_id: 'h-kitob', order_index: 1 })] }),
  routine('ish', '09:00', '13:00', { days_of_week: [1, 2, 3, 4, 5] }),
  routine('kech', '21:30', '23:00', { is_active: false }),
];
const HABITS = [
  habit('h-kitob', { scheduled_start: '07:00' }),
  habit('h-sport', { scheduled_start: '18:00:00', scheduled_end: '19:00:00' }),
  habit('h-namoz', { scheduled_start: '05:30', days_of_week: [5] }),
  habit('h-suv'),
];

test("jadval: bloklar va vaqtli odatlar vaqt bo'yicha; o'chirilgan blok va boshqa kun odati yo'q", () => {
  const p = buildDayPlan({ routines: ROUTINES, habits: HABITS, doneHabitIds: new Set(), nowHM: '10:00', weekday: 1 });
  assert.deepEqual(p.entries.map((e) => e.key), ['r:tong', 'r:ish', 'h:h-sport']);
  assert.equal(p.current?.key, 'r:ish');
  assert.equal(p.next?.key, 'h:h-sport');
  assert.equal(p.nowIndex, 2);
});

test("blokdagi odat alohida chiqmaydi; bajarilganligi odat logidan olinadi", () => {
  const p = buildDayPlan({ routines: ROUTINES, habits: HABITS, doneHabitIds: new Set(['h-kitob']), nowHM: '07:00', weekday: 6 });
  const tong = p.entries[0] as PlanBlock;
  assert.equal(tong.items[1].done, true);
  assert.equal(tong.items[1].habit?.id, 'h-kitob');
  assert.equal(tong.done, 1);
  assert.equal(tong.status, 'now');
  assert.ok(!p.entries.some((e) => e.key === 'r:ish'), 'shanba — ish bloki yo\'q');
});

test("hamma bandi bajarilgan blok — done; vaqti o'tgan — past", () => {
  const r = routine('tong', '06:30', '08:00', { items: [item('a', { is_completed_today: true })] });
  const p = buildDayPlan({ routines: [r, routine('ish', '09:00', '10:00')], habits: [], doneHabitIds: new Set(), nowHM: '12:00', weekday: 2 });
  assert.deepEqual(p.entries.map((e) => e.status), ['done', 'past']);
  assert.equal(p.current, null);
  assert.equal(p.next, null);
  assert.equal(p.nowIndex, 2);
});

test("tunni kesib o'tadigan blok va davomiylik", () => {
  const p = buildDayPlan({ routines: [routine('tun', '23:00', '06:00')], habits: [], doneHabitIds: new Set(), nowHM: '02:00', weekday: 3 });
  assert.equal(p.entries[0].status, 'now');
  assert.equal(durationMinutes('23:00', '06:00'), 420);
  assert.equal(durationMinutes('06:30', '08:00'), 90);
});

test('kunlar: tayyor variantlar', () => {
  assert.equal(dayPresetOf([1, 2, 3, 4, 5, 6, 7]), 'every');
  assert.equal(dayPresetOf([5, 4, 3, 2, 1]), 'weekdays');
  assert.equal(dayPresetOf([7, 6]), 'weekend');
  assert.equal(dayPresetOf([1, 3]), 'custom');
});

test('blok nomidan vaqt taklifi', () => {
  assert.equal(suggestBlock('Tonggi tartib')?.start, '06:30');
  assert.equal(suggestBlock('Ish vaqti')?.icon, 'Briefcase');
  assert.equal(suggestBlock('Kechki tartib')?.icon, 'Moon');
  assert.equal(suggestBlock('Suv ichish'), null, '"ichish" ichidagi "ish" — ish emas');
  assert.equal(suggestBlock('Kitob o\'qish')?.icon, 'BookOpen');
  assert.equal(suggestBlock('Утренняя рутина')?.icon, 'Sunrise');
  assert.equal(suggestBlock('Gym')?.icon, 'Dumbbell');
  assert.equal(suggestBlock(''), null);
});

test("eslatma: N daqiqa oldin va hafta kuni siljishi", () => {
  assert.deepEqual(minutesBefore('06:30', 10), { time: '06:20', dayShift: 0 });
  assert.deepEqual(minutesBefore('00:05', 10), { time: '23:55', dayShift: -1 });
  assert.equal(shiftWeekday(1, -1), 7);
  assert.equal(shiftWeekday(7, 1), 1);
  const a = routineNotificationSignature(ROUTINES, 'uz');
  assert.equal(a, routineNotificationSignature([...ROUTINES].reverse(), 'uz'));
  assert.notEqual(a, routineNotificationSignature(ROUTINES, 'ru'));
});

test("blok oralig'idagi odatlar va odat logidan bajarilganlik", async () => {
  const { habitsInWindow, withHabitCompletion } = await import('../src/utils/dayPlan.ts');
  assert.deepEqual(habitsInWindow(HABITS, '06:30', '08:00').map((h) => h.id), ['h-kitob']);
  assert.deepEqual(habitsInWindow(HABITS, '05:00', '19:00').map((h) => h.id), ['h-namoz', 'h-kitob', 'h-sport']);
  assert.deepEqual(habitsInWindow(HABITS, '23:00', '06:00').map((h) => h.id), ['h-namoz']);
  const r = withHabitCompletion(ROUTINES, new Set(['h-kitob']));
  assert.equal(r[0].items![1].is_completed_today, true);
  assert.equal(r[0].items![0].is_completed_today, false);
});
