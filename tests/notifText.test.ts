// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localizeServerNotif } from '../src/utils/notifText.ts';

const t = (k: string) => `[${k}]{name}{tg}{n}`;

test("server o'zbekcha matnlari kalitga o'tadi", () => {
  const r1 = localizeServerNotif({ type: 'telegram_request', title: 'x', body: "@ali (Ali V.) siz bilan Telegramda aloqa o'rnatmoqchi" }, t);
  assert.equal(r1?.body, '[notif_tg_request]@ali (Ali V.){tg}{n}');
  const r2 = localizeServerNotif({ type: 'telegram_approved', title: 'x', body: "Vali endi @vali_tg orqali Telegramda bog'lanishga ruxsat berdi" }, t);
  assert.equal(r2?.body, '[notif_tg_approved]Vali@vali_tg{n}');
  const r3 = localizeServerNotif({ type: 'referral', title: 'x', body: "Do'stingiz 3 kun odat bajardi! +100 tanga" }, t);
  assert.equal(r3?.body, '[notif_ref_paid]{name}{tg}100');
  const r4 = localizeServerNotif({ type: 'referral', title: 'x', body: "Do'stingiz taklif kodingiz orqali qo'shildi! U 3 kun odat bajarsa sizga +100 tanga" }, t);
  assert.equal(r4?.body, '[notif_ref_joined]{name}{tg}100');
});
test('tanilmagan matn — null', () => {
  assert.equal(localizeServerNotif({ type: 'telegram_request', title: 'x', body: 'other' }, t), null);
  assert.equal(localizeServerNotif({ type: 'admin_broadcast', title: 'x', body: 'y' }, t), null);
});
