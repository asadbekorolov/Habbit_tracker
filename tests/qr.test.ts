// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qrMatrix, rsRemainder, dataCodewords } from '../src/utils/qr.ts';

test('qr: Reed-Solomon (HELLO WORLD, 1-M)', () => {
  // ISO namunasi (thonky.com QR qo'llanmasi): 16 ma'lumot bayti -> 10 tuzatish bayti
  const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  // Generator 10-darajali ko'phad (x - a^0)...(x - a^9) — rsRemainder ichida qurilmaydi,
  // shuning uchun qrMatrix'dagi bilan bir xil usulda tekshiramiz:
  const divisor = (() => {
    const mul = (x: number, y: number) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z & 0xff; };
    const r = new Array(10).fill(0); r[9] = 1; let root = 1;
    for (let i = 0; i < 10; i++) { for (let j = 0; j < 10; j++) { r[j] = mul(r[j], root); if (j + 1 < 10) r[j] ^= r[j + 1]; } root = mul(root, 2); }
    return r;
  })();
  assert.deepEqual(rsRemainder(data, divisor), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
});

test('qr: sig\'im va versiya', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(dataCodewords), [16, 28, 44, 64, 86, 108, 124, 154, 182, 216]);
  assert.equal(qrMatrix('a').length, 21);
  assert.equal(qrMatrix('https://idrok.app/g/AB12CD34').length, 29); // 28 bayt -> v3
  assert.throws(() => qrMatrix('x'.repeat(300)), /qr_too_long/);
});

test('qr: qidiruv naqshlari va format bitlari', () => {
  const m = qrMatrix('https://idrok.app/g/AB12CD34');
  const size = m.length;
  // Chap-yuqori qidiruv naqshi: tashqi ramka qora, ichki ramka oq, markaz qora
  for (let i = 0; i < 7; i++) {
    assert.equal(m[0][i], true); assert.equal(m[6][i], true); assert.equal(m[i][0], true); assert.equal(m[i][6], true);
  }
  assert.equal(m[1][1], false); assert.equal(m[3][3], true); assert.equal(m[7][7], false);
  // Qorong'i katak
  assert.equal(m[size - 8][8], true);
  // Format bitlari: ikki nusxa bir xil va BCH to'g'ri, daraja M (00)
  const read1: boolean[] = [];
  for (let i = 0; i <= 5; i++) read1.push(m[i][8]);
  read1.push(m[7][8], m[8][8], m[8][7]);
  for (let i = 9; i < 15; i++) read1.push(m[8][14 - i]);
  const read2: boolean[] = [];
  for (let i = 0; i < 8; i++) read2.push(m[8][size - 1 - i]);
  for (let i = 8; i < 15; i++) read2.push(m[size - 15 + i][8]);
  assert.deepEqual(read1, read2);
  const bits = read1.reduce((acc, b, i) => acc | ((b ? 1 : 0) << i), 0) ^ 0x5412;
  const d = bits >>> 10;
  let rem = d;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  assert.equal(bits & 0x3ff, rem & 0x3ff);
  assert.equal(d >>> 3, 0); // M
  // Vaqt chizig'i
  for (let i = 8; i < size - 8; i++) assert.equal(m[6][i], i % 2 === 0);
});
