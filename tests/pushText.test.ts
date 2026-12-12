// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { PUSH_TEXT, pushText } from '../api/_lib/pushText.ts';
import { readServiceAccount, signJwt, classifyFcmError } from '../api/_lib/fcm.ts';
import { uz } from '../src/i18n/uz.ts';
import { ru } from '../src/i18n/ru.ts';
import { en } from '../src/i18n/en.ts';

test('push matnlari ilova tarjimalari bilan bir xil', () => {
  const dicts: Record<string, any> = { uz, ru, en };
  for (const l of ['uz', 'ru', 'en'] as const) {
    for (const [k, v] of Object.entries(PUSH_TEXT[l])) assert.equal(v, dicts[l][k], `${l}.${k}`);
  }
});

test('push matni: tur, til, nishon, uzun matn', () => {
  assert.deepEqual(pushText({ type: 'group_nudge', title: 'Klub', body: 'Ali' }, 'en'),
    { title: 'Klub', body: en.notif_group_nudge.replace('{name}', 'Ali') });
  assert.equal(pushText({ type: 'group_badge', title: 'K', body: 'total_100' }, 'ru').body,
    ru.notif_group_badge.replace('{name}', ru.groups_badge_total_100));
  assert.equal(pushText({ type: 'group_rejected', title: 'K', body: '📚 Kitob' }, 'xx').body,
    uz.notif_group_rejected.replace('{habit}', 'Kitob'));
  assert.equal(pushText({ type: 'group_join_approved', title: 'K', body: '' }, 'uz').body, uz.notif_group_join_approved);
  assert.equal(pushText({ type: 'group_other', title: '', body: 'x'.repeat(300) }, 'uz').body.length, 240);
  assert.equal(pushText({ type: 'group_other', title: '', body: '' }, 'uz').title, 'IDROK');
  // 081: obuna — sarlavha ham qabul qiluvchi tilida; eski tayyor matn o'zgarmaydi
  assert.deepEqual(pushText({ type: 'follow', title: '', body: 'Ali' }, 'ru'),
    { title: ru.notif_follow_title, body: ru.notif_follow.replace('{name}', 'Ali') });
  assert.deepEqual(pushText({ type: 'follow', title: 'Yangi kuzatuvchi!', body: 'Ali sizi kuzatishni boshladi' }, 'en'),
    { title: 'Yangi kuzatuvchi!', body: 'Ali sizi kuzatishni boshladi' });
  assert.equal(pushText({ type: 'contact_request', title: '', body: 'Sardor (@sardor)' }, 'en').title, en.notif_contact_title);
});

test('push matni: maxsus belgilar, emoji kesilishi, boshqaruv belgilari', () => {
  // "$&" va "$$" — String.replace uchun maxsus; foydalanuvchi matni o'zgarmasligi kerak
  assert.equal(pushText({ type: 'group_announcement', title: 'K', body: 'Narxi 100$$ va $& ham' }, 'uz').body,
    uz.notif_group_announcement.split('{text}').join('Narxi 100$$ va $& ham'));
  // 240-belgi emoji o'rtasiga tushsa — yarim juftlik qolmaydi
  const long = pushText({ type: 'group_other', title: '', body: 'x'.repeat(238) + '😀😀' }, 'uz').body;
  assert.ok(long.length <= 240 && long.endsWith('…'));
  assert.ok(!/[\uD800-\uDBFF]…$/.test(long));
  // Yo'nalishni o'zgartiruvchi va boshqaruv belgilari sarlavhaga o'tmaydi
  assert.equal(pushText({ type: 'group_other', title: 'Klub\u202E\n\u0007X', body: 'a\u0000b' }, 'uz').title, 'Klub X');
  assert.equal(pushText({ type: 'group_other', title: '\u202E', body: '' }, 'uz').title, 'IDROK');
});

test('FCM xato tasnifi', () => {
  const body = (status: string, errorCode?: string, message = '') => JSON.stringify({
    error: { code: 0, message, status, details: errorCode ? [{ '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError', errorCode }] : [] },
  }, null, 2);
  assert.equal(classifyFcmError(404, body('NOT_FOUND', 'UNREGISTERED')), 'gone');
  assert.equal(classifyFcmError(404, ''), 'gone');
  assert.equal(classifyFcmError(403, body('PERMISSION_DENIED', 'SENDER_ID_MISMATCH')), 'gone');
  assert.equal(classifyFcmError(400, body('INVALID_ARGUMENT', 'INVALID_ARGUMENT', 'The registration token is not a valid FCM registration token')), 'gone');
  // Xabarning o'zi noto'g'ri (masalan matn) — token o'chirilmaydi
  assert.equal(classifyFcmError(400, body('INVALID_ARGUMENT', 'INVALID_ARGUMENT', 'Invalid value at message.notification')), 'error');
  assert.equal(classifyFcmError(401, body('UNAUTHENTICATED')), 'auth');
  assert.equal(classifyFcmError(429, body('RESOURCE_EXHAUSTED', 'QUOTA_EXCEEDED')), 'retry');
  assert.equal(classifyFcmError(503, 'upstream'), 'retry');
  assert.equal(classifyFcmError(403, body('PERMISSION_DENIED')), 'error');
});

test('FCM: xizmat hisobi va JWT imzosi', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  assert.equal(readServiceAccount('{bad'), null);
  assert.equal(readServiceAccount(JSON.stringify({ project_id: 'p' })), null);
  const sa = readServiceAccount(JSON.stringify({ project_id: 'p', client_email: 'a@b', private_key: pem.replace(/\n/g, '\\n') }))!;
  assert.equal(sa.private_key, pem);
  const jwt = signJwt(sa, 1000);
  const [h, c, s] = jwt.split('.');
  const claims = JSON.parse(Buffer.from(c, 'base64url').toString());
  assert.equal(claims.iss, 'a@b');
  assert.equal(claims.exp, 4600);
  const v = createVerify('RSA-SHA256'); v.update(`${h}.${c}`);
  assert.ok(v.verify(publicKey, Buffer.from(s, 'base64url')));
});
