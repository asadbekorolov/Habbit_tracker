// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { friendlyError, isRawError } from '../src/utils/friendlyError.ts';

test("xom xatolar yashiriladi, tarjima qilinganlari qoladi", () => {
  const orig = console.error; console.error = () => {};
  try {
    assert.equal(friendlyError({ message: 'new row violates row-level security policy', code: '42501' }, 'X'), 'X');
    assert.equal(friendlyError(new TypeError('Failed to fetch'), 'X'), 'X');
    assert.equal(friendlyError(new Error('Guruh topilmadi'), 'X'), 'Guruh topilmadi');
    assert.equal(friendlyError(null, 'X'), 'X');
    assert.equal(isRawError(new Error('JWT expired')), true);
  } finally { console.error = orig; }
});
