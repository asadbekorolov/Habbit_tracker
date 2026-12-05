import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeHealthValues, withoutManual } from '../src/utils/healthManual.ts';

const server = { steps: 8400, water_glasses: 1, sleep_hours: 7.5 };

test('sinxron: qo\'lda kiritilmagan ko\'rsatkichlar yangilanadi, qo\'lda kiritilgani tegilmaydi', () => {
  assert.deepEqual(withoutManual({ steps: 9000, sleep_hours: 6 }, new Set(['water_glasses'])), { steps: 9000, sleep_hours: 6 });
  assert.deepEqual(withoutManual({ steps: 9000, sleep_hours: 6 }, new Set(['sleep_hours'])), { steps: 9000 });
});

test('birlashtirish: qo\'lda kiritilgan mahalliy qiymat ustun, qolgani serverdan', () => {
  const local = { steps: 100, water_glasses: 1.5, sleep_hours: 7.5 };
  const { values, pending } = mergeHealthValues(server, local, new Set(['water_glasses']));
  assert.deepEqual(values, { steps: 8400, water_glasses: 1.5, sleep_hours: 7.5 });
  // Serverga yetib bormagan suv qayta yuboriladi
  assert.deepEqual(pending, { water_glasses: 1.5 });
});

test('birlashtirish: qo\'lda kiritish yo\'q yoki serverda bir xil — yuboriladigan narsa yo\'q', () => {
  assert.deepEqual(mergeHealthValues(server, { steps: 1 }, new Set()).pending, {});
  assert.deepEqual(mergeHealthValues(server, { water_glasses: 1 }, new Set(['water_glasses'])).pending, {});
  assert.deepEqual(mergeHealthValues(server, null, new Set(['water_glasses'])).values, server);
});
