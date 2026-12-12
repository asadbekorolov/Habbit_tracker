// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isRegistrationComplete } from '../src/utils/registration.ts';

const email = { app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {} };
const google = { app_metadata: { provider: 'google', providers: ['google'] }, user_metadata: {} };

test("email bilan '_7' nomli foydalanuvchi bloklanmaydi", () => {
  assert.equal(isRegistrationComplete(email, { username: 'ali_7' }), true);
});
test('Google: avtomatik nom va belgi yo\'q — tugallanmagan', () => {
  assert.equal(isRegistrationComplete(google, { username: 'ali_123' }), false);
  assert.equal(isRegistrationComplete(google, { username: 'ali' }), true);
});
test('belgi ustun turadi; profil yo\'q — tugallanmagan', () => {
  assert.equal(isRegistrationComplete({ ...google, user_metadata: { registration_completed: true } }, { username: 'ali_123' }), true);
  assert.equal(isRegistrationComplete({ ...email, user_metadata: { registration_completed: false } }, { username: 'ali' }), false);
  assert.equal(isRegistrationComplete(email, null), false);
});
