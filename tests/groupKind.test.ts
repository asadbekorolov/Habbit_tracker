// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeGroupKind, observerIds, inactiveMembers, SCHOOL_TEMPLATES } from '../src/utils/groupKind.ts';
import { isMinorProfile } from '../src/utils/minor.ts';

test('guruh turi va kuzatuvchilar', () => {
  assert.equal(normalizeGroupKind('class'), 'class');
  assert.equal(normalizeGroupKind(undefined), 'friends');
  assert.equal(normalizeGroupKind('school'), 'friends');
  const members = [{ user_id: 'own', role: 'admin' }, { user_id: 'co', role: 'admin' }, { user_id: 'a', role: 'member' }, { user_id: 'b', role: null }];
  assert.deepEqual([...observerIds('class', members, 'own')].sort(), ['co', 'own']);
  assert.deepEqual([...observerIds('friends', members, 'own')], []);
  // Egasi role ustunisiz ham kuzatuvchi
  assert.deepEqual([...observerIds('class', [{ user_id: 'own', role: 'member' }], 'own')], ['own']);
});

test('faolsizlik', () => {
  const today = '2026-12-10';
  const members = [
    { id: 'a', since: '2026-11-01' }, // oxirgi 12-09 — faol
    { id: 'b', since: '2026-11-01' }, // oxirgi 12-07 — 3 kun
    { id: 'c', since: '2026-11-01' }, // hech qachon
    { id: 'd', since: '2026-12-09' }, // yangi — hisobga olinmaydi
    { id: 'e', since: '2026-12-05' }, // eski log qo'shilishdan oldin — qo'shilgandan beri 5 kun
  ];
  const logs = [
    { user_id: 'a', log_date: '2026-12-09' },
    { user_id: 'b', log_date: '2026-12-01' }, { user_id: 'b', log_date: '2026-12-07' },
    { user_id: 'e', log_date: '2026-11-20' },
    { user_id: 'x', log_date: '2026-12-01' },
  ];
  assert.deepEqual(inactiveMembers(members, logs, today, 3), [
    { id: 'c', lastDate: null, days: 39 },
    { id: 'e', lastDate: '2026-11-20', days: 5 },
    { id: 'b', lastDate: '2026-12-07', days: 3 },
  ]);
  assert.deepEqual(inactiveMembers(members, logs, today, 6).map((m) => m.id), ['c']);
});

test('16 yoshgacha', () => {
  const today = '2026-12-06';
  assert.equal(isMinorProfile({ birth_date: '2010-12-07' }, today), true);   // ertaga 16
  assert.equal(isMinorProfile({ birth_date: '2010-12-06' }, today), false);  // bugun 16
  assert.equal(isMinorProfile({ birth_date: '2003-01-01' }, today), false);
  assert.equal(isMinorProfile({ birth_year: 2011 }, today), true);
  assert.equal(isMinorProfile({ birth_year: 2010 }, today), false);
  assert.equal(isMinorProfile({}, today), false);
  assert.equal(isMinorProfile(null, today), false);
});

test('shablonlar', () => {
  const keys = new Set(SCHOOL_TEMPLATES.map((t) => t.key));
  assert.equal(keys.size, SCHOOL_TEMPLATES.length);
  for (const t of SCHOOL_TEMPLATES) {
    assert.ok(t.days.length >= 1 && t.days.every((d) => d >= 1 && d <= 7));
    assert.ok(t.target >= 1);
  }
});
