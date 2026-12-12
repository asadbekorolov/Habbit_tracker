// 089: bildirishnomada faqat is_read o'zgaradi, takror va oqim chegarasi,
// 90 kunlik saqlash, push qurilmalari (sessiyasiz o'chirish, bloklash)
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test('089: bildirishnomalar himoyasi', async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const S = id(1), A = id(2), B = id(3);
  const G = 'groups/' + id(50);

  await db.exec(`INSERT INTO profiles (id, username, full_name) VALUES ('${S}','sardor','Sardor'), ('${A}','ali','Ali'), ('${B}','bek','Bek');`);
  await db.exec(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
    ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
    CREATE TABLE IF NOT EXISTS followers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), follower_id uuid, following_id uuid,
      created_at timestamptz DEFAULT now(), UNIQUE (follower_id, following_id));`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('089')); // idempotent

  const { as, err, q } = roles(db);
  const count = async (uid, type) => (await q(`SELECT count(*)::int AS n FROM notifications WHERE user_id='${uid}' AND type='${type}'`))[0].n;
  const put = (uid, type, body, link = G, extra = '') =>
    q(`INSERT INTO notifications (user_id, title, body, type, link${extra ? ', created_at' : ''}) VALUES ('${uid}', 'Klub', '${body}', '${type}', '${link}'${extra ? `, ${extra}` : ''})`);

  // --- 1. Faqat is_read ---
  await put(A, 'group_announcement', 'Salom');
  const nid = (await q(`SELECT id FROM notifications WHERE user_id='${A}' LIMIT 1`))[0].id;
  ok("o'qilgan deb belgilash mumkin", (await err(A, `UPDATE notifications SET is_read = true WHERE id='${nid}'`)) === '');
  ok("pushed_at ni o'zgartirib bo'lmaydi", /permission denied/.test(await err(A, `UPDATE notifications SET pushed_at = NULL WHERE id='${nid}'`)));
  ok("matn va turni o'zgartirib bo'lmaydi", /permission denied/.test(await err(A, `UPDATE notifications SET title = 'IDROK', body = 'soxta', type = 'group_x', created_at = now() WHERE id='${nid}'`)));
  ok("mijoz yoza olmaydi", /permission denied/.test(await err(A, `INSERT INTO notifications (user_id, title, body, type) VALUES ('${A}', 'x', 'y', 'group_x')`)));
  const priv = (await q(`SELECT has_table_privilege('authenticated', 'notifications', 'DELETE') AS d,
    has_table_privilege('authenticated', 'notifications', 'SELECT') AS s,
    has_column_privilege('authenticated', 'notifications', 'is_read', 'UPDATE') AS r,
    has_column_privilege('authenticated', 'notifications', 'pushed_at', 'UPDATE') AS p`))[0];
  ok("o'qish, o'chirish va is_read huquqi saqlangan; pushed_at yo'q", priv.d && priv.s && priv.r && !priv.p, JSON.stringify(priv));
  await q(`DELETE FROM notifications WHERE id='${nid}'`);
  await db.exec('SET ROLE anon');
  let anonErr = '';
  try { await db.query('SELECT * FROM notifications'); } catch (e) { anonErr = e.message; } finally { await db.exec('RESET ROLE'); }
  ok('anon o\'qiy olmaydi', /permission denied/.test(anonErr), anonErr);

  // --- 2. Takror ---
  await put(A, 'group_comment', 'Bek');
  await put(A, 'group_comment', 'Bek');
  ok('bir xil izoh xabari — bir marta', await count(A, 'group_comment') === 1);
  await put(A, 'group_comment', 'Sardor');
  ok('boshqa odamdan — alohida', await count(A, 'group_comment') === 2);
  await put(A, 'group_comment', 'Bek', 'groups/' + id(51));
  ok('boshqa guruhdan — alohida', await count(A, 'group_comment') === 3);
  // Qabul qiluvchi ro'yxatni tozalasa ham sikl qaytmaydi
  await q(`DELETE FROM notifications WHERE user_id='${A}' AND type='group_comment'`);
  await put(A, 'group_comment', 'Bek');
  ok('tozalagandan keyin ham takror yo\'q', await count(A, 'group_comment') === 0);
  await q(`UPDATE notification_dedupe SET sent_at = now() - interval '61 minutes' WHERE user_id='${A}' AND type='group_comment'`);
  await put(A, 'group_comment', 'Bek');
  ok('bir soatdan keyin — yana', await count(A, 'group_comment') === 1);
  await put(B, 'group_comment', 'Bek');
  ok('boshqa qabul qiluvchi — alohida', await count(B, 'group_comment') === 1);

  await put(S, 'group_join_request', 'Ali');
  await put(S, 'group_join_request', 'Ali');
  await q(`UPDATE notification_dedupe SET sent_at = now() - interval '2 hours' WHERE user_id='${S}'`);
  await put(S, 'group_join_request', 'Ali');
  ok("so'rov yuborib-qaytarib olish: kuniga bir marta", await count(S, 'group_join_request') === 1);

  // Chegarasiz turlar o'zgarmaydi
  await put(A, 'group_announcement', 'Bir');
  await put(A, 'group_announcement', 'Bir');
  ok("e'lon takrori bu yerda cheklanmaydi", await count(A, 'group_announcement') === 2);

  // --- Oqim: bir manbadan soatiga 20 ta ---
  for (let i = 0; i < 25; i++) await put(B, 'group_badge', 'b' + i);
  ok('bir manbadan soatiga 20 ta', await count(B, 'group_badge') === 20);
  await put(B, 'group_badge', 'x', 'groups/' + id(52));
  ok('boshqa guruh — alohida hisob', await count(B, 'group_badge') === 21);
  for (let i = 0; i < 25; i++) await put(B, 'referral', 'r' + i, '');
  ok('guruhdan tashqari turlar cheklanmaydi', await count(B, 'referral') === 25);

  // --- 3. Saqlash muddati ---
  await put(S, 'referral', 'eski', '', `now() - interval '100 days'`);
  await put(S, 'telegram_request', 'eski sorov', 'telegram_request:1', `now() - interval '100 days'`);
  await put(S, 'referral', 'chegarada', '', `now() - interval '80 days'`);
  await put(S, 'referral', 'yangi', '');
  const left = (await q(`SELECT body FROM notifications WHERE user_id='${S}' AND type IN ('referral','telegram_request') ORDER BY body`)).map((r) => r.body);
  ok('90 kundan eski o\'chadi, Telegram so\'rovi qoladi', JSON.stringify(left) === JSON.stringify(['chegarada', 'eski sorov', 'yangi']), JSON.stringify(left));
  ok('boshqaning eski yozuvlariga tegilmaydi', await count(B, 'referral') === 25);

  // --- 4. Push qurilmalari ---
  const T1 = 'tok_' + 'a'.repeat(40), T2 = 'tok_' + 'b'.repeat(40);
  await as(A, `SELECT register_push_device('${T1}', 'android', 'uz')`);
  await as(A, `SELECT register_push_device('${T2}', 'android', 'ru')`);
  await db.exec('SET ROLE anon');
  try { await db.query(`SELECT unregister_push_device('${T1}')`); } finally { await db.exec('RESET ROLE'); }
  ok('sessiyasiz: token bo\'yicha o\'chadi', (await q(`SELECT count(*)::int AS n FROM push_devices WHERE token='${T1}'`))[0].n === 0);
  ok('boshqa token qoladi', (await q(`SELECT count(*)::int AS n FROM push_devices WHERE user_id='${A}'`))[0].n === 1);
  await db.exec('SET ROLE anon');
  let regErr = '';
  try { await db.query(`SELECT register_push_device('${T1}', 'android', 'uz')`); } catch (e) { regErr = e.message; } finally { await db.exec('RESET ROLE'); }
  ok('anon ro\'yxatdan o\'tkaza olmaydi', regErr !== '', regErr);

  await q(`UPDATE profiles SET is_banned = true WHERE id='${A}'`);
  ok('bloklanganda qurilmalar o\'chadi', (await q(`SELECT count(*)::int AS n FROM push_devices WHERE user_id='${A}'`))[0].n === 0);
  ok('bloklangan qayta ro\'yxatdan o\'tmaydi', /banned/.test(await err(A, `SELECT register_push_device('${T2}', 'android', 'uz')`)));
  await q(`UPDATE profiles SET is_banned = false WHERE id='${A}'`);
  ok('blok olinganda yana mumkin', (await err(A, `SELECT register_push_device('${T2}', 'android', 'uz')`)) === '');

  // --- 5. Kuzatuvchi profili ---
  await q(`INSERT INTO followers (follower_id, following_id) VALUES ('${B}', '${S}')`);
  const f = await q(`SELECT link, body FROM notifications WHERE user_id='${S}' AND type='follow'`);
  ok('obuna xabari kuzatuvchi profiliga olib boradi', f.length === 1 && f[0].link === `profile:${B}` && f[0].body === 'Bek', JSON.stringify(f));

  // Hisob o'chirilsa — hisob jadvali ham
  await q(`DELETE FROM profiles WHERE id='${B}'`);
  ok('hisob bilan birga tozalanadi', (await q(`SELECT count(*)::int AS n FROM notification_dedupe WHERE user_id='${B}'`))[0].n === 0);

  done();
});
