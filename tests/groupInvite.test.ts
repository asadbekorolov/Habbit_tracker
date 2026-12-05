// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeGroupCode, groupInviteLink, parseGroupFromPath } from '../src/utils/groupInvite.ts';
import { parseIncomingUrl } from '../src/utils/incomingLink.ts';
import { rankMembers, periodStart } from '../src/utils/groupScore.ts';
import { PUBLIC_SITE_URL } from '../src/config/site.ts';

test('guruh kodi: normallashtirish', () => {
  assert.equal(normalizeGroupCode('ab12cd34'), 'AB12CD34');
  assert.equal(normalizeGroupCode(' ab-12 cd '), 'AB12CD');
  assert.equal(normalizeGroupCode('ABC'), null);
  assert.equal(normalizeGroupCode('A'.repeat(13)), null);
  assert.equal(normalizeGroupCode(42), null);
});

test('guruh taklif havolasi: /g/KOD va idrok://group/KOD', () => {
  assert.equal(groupInviteLink('AB12CD34'), `${PUBLIC_SITE_URL}/g/AB12CD34`);
  assert.equal(parseGroupFromPath('/g/ab12cd34/'), 'AB12CD34');
  assert.equal(parseGroupFromPath('/g/'), null);
  assert.equal(parseGroupFromPath('/groups/ab12cd34'), null);
  assert.deepEqual(parseIncomingUrl(`${PUBLIC_SITE_URL}/g/ab12cd34`), { kind: 'group', code: 'AB12CD34' });
  assert.deepEqual(parseIncomingUrl('idrok://group/ab12cd34'), { kind: 'group', code: 'AB12CD34' });
  assert.equal(parseIncomingUrl('idrok://group/x'), null);
  // to'plam havolalari o'zgarmadi
  assert.deepEqual(parseIncomingUrl(`${PUBLIC_SITE_URL}/p/abc1234`), { kind: 'pack', code: 'ABC1234', ref: null });
});

test('guruh reytingi: davr boshi', () => {
  assert.equal(periodStart('all', '2026-12-06'), null);
  assert.equal(periodStart('month', '2026-12-06'), '2026-12-01');
  assert.equal(periodStart('week', '2026-12-06'), '2026-11-30'); // yakshanba -> dushanba
  assert.equal(periodStart('week', '2026-11-30'), '2026-11-30');
});

test('guruh reytingi: 1 bajarilish = 1 ball, teng ballda bir xil o\'rin', () => {
  const logs = [
    { user_id: 'a', log_date: '2026-12-01' }, { user_id: 'a', log_date: '2026-12-02' },
    { user_id: 'b', log_date: '2026-12-02' }, { user_id: 'c', log_date: '2026-12-03' },
    { user_id: 'gone', log_date: '2026-12-03' }, { user_id: 'b', log_date: '2026-11-20' },
  ];
  assert.deepEqual(rankMembers(['a', 'b', 'c', 'd'], logs, '2026-12-01'), [
    { userId: 'a', points: 2, rank: 1 },
    { userId: 'b', points: 1, rank: 2 },
    { userId: 'c', points: 1, rank: 2 },
    { userId: 'd', points: 0, rank: 4 },
  ]);
  assert.deepEqual(rankMembers(['a', 'b'], logs, null).map((r) => r.points), [2, 2]);
});
