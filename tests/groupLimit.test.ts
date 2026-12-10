// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { capacityLevel, capacityPct, normalizeCapacity, FREE_MEMBER_LIMIT, STAR_MEMBER_LIMIT } from '../src/utils/groupLimit.ts';

test("a'zolar limiti: daraja, foiz, normalizatsiya", () => {
  assert.deepEqual([0, 23, 24, 29, 30, 35].map((count) => capacityLevel({ count, limit: 30 })), ['ok', 'ok', 'near', 'near', 'full', 'full']);
  assert.equal(capacityLevel({ count: 1, limit: 0 }), 'full');
  assert.deepEqual([0, 15, 30, 45].map((count) => capacityPct({ count, limit: 30 })), [0, 50, 100, 100]);
  assert.deepEqual(normalizeCapacity({ count: 3, limit: 200, star: true }), { count: 3, limit: 200, star: true });
  assert.equal(normalizeCapacity(null), null);
  assert.equal(normalizeCapacity({ count: 1, limit: 0 }), null);
});

test("limitlar server migratsiyasi bilan bir xil", () => {
  const sql = readFileSync(new URL('../supabase/migrations/076_group_member_limit.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes(`THEN ${STAR_MEMBER_LIMIT} ELSE ${FREE_MEMBER_LIMIT} END`));
});
