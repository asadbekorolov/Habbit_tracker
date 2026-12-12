// 081: obuna/aloqa xabari serverda, e'lon chegarasi, musobaqa yakuni 09:00 dan keyin.
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("081: bildirishnoma tuzatishlari", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const S = id(1), A = id(2), B = id(3);

  await db.exec(`INSERT INTO profiles (id, username, full_name) VALUES ('${S}','sardor','Sardor'), ('${A}','ali','Ali Valiyev'), ('${B}','bek','Bek');`);
  await db.exec(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
    ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
    CREATE TABLE IF NOT EXISTS followers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), follower_id uuid, following_id uuid,
      created_at timestamptz DEFAULT now(), UNIQUE (follower_id, following_id));`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('081')); // idempotent

  const { as, err, q } = roles(db);
  const notifs = (uid, type) => q(`SELECT * FROM notifications WHERE user_id='${uid}' AND type='${type}' ORDER BY created_at`);

  // --- 1. Obuna: server yozadi, faqat ism, kuniga bir marta ---
  await q(`INSERT INTO followers (follower_id, following_id) VALUES ('${A}', '${B}')`);
  let f = await notifs(B, 'follow');
  ok("obuna xabari yozildi: title bo'sh, body — ism", f.length === 1 && f[0].title === '' && f[0].body === 'Ali Valiyev' && f[0].link === 'profile', JSON.stringify(f));
  await q(`DELETE FROM followers WHERE follower_id='${A}'`);
  await q(`INSERT INTO followers (follower_id, following_id) VALUES ('${A}', '${B}')`);
  ok("bekor qilib qayta obuna — 24 soatda ikkinchi xabar yo'q", (await notifs(B, 'follow')).length === 1);
  await q(`UPDATE social_notice_log SET sent_at = now() - interval '2 days'`);
  await q(`DELETE FROM followers WHERE follower_id='${A}'`);
  await q(`INSERT INTO followers (follower_id, following_id) VALUES ('${A}', '${B}')`);
  ok("bir kundan keyin — yana xabar", (await notifs(B, 'follow')).length === 2);

  ok("mijoz obuna xabarini yoza olmaydi", (await err(A, `INSERT INTO notifications (user_id, title, body, type) VALUES ('${B}', 'x', 'soxta', 'follow')`)) !== '');
  ok("mijoz aloqa so'rovini ham yoza olmaydi", (await err(A, `INSERT INTO notifications (user_id, title, body, type) VALUES ('${B}', 'x', 'y', 'contact_request')`)) !== '');

  // --- Aloqa so'rovi RPC ---
  const r1 = (await as(S, `SELECT send_contact_request('${B}') r`))[0].r;
  const r2 = (await as(S, `SELECT send_contact_request('${B}') r`))[0].r;
  const c = (await notifs(B, 'contact_request')).filter((n) => n.title === '');
  ok("aloqa so'rovi: sent, keyin already_sent", r1.status === 'sent' && r2.status === 'already_sent', JSON.stringify([r1, r2]));
  ok("aloqa so'rovi body — ism (@username)", c.length === 1 && c[0].body === 'Sardor (@sardor)', JSON.stringify(c));
  ok("o'ziga — invalid_target", (await err(S, `SELECT send_contact_request('${S}')`)).includes('invalid_target'));

  // --- 2. E'lon chegarasi ---
  const g = (await as(S, `SELECT * FROM create_group('Klub')`))[0];
  await as(A, `SELECT * FROM join_group('${g.invite_code}')`);
  await as(S, `SELECT * FROM set_group_announcement('${g.id}', 'Birinchi')`);
  await as(S, `SELECT * FROM set_group_announcement('${g.id}', '')`);
  await as(S, `SELECT * FROM set_group_announcement('${g.id}', 'Qayta')`);
  ok("tozalab qayta yozish — ikkinchi xabar yo'q", (await notifs(A, 'group_announcement')).length === 1);
  await q(`UPDATE groups SET announcement_notified_at = now() - interval '11 minutes' WHERE id='${g.id}'`);
  await as(S, `SELECT * FROM set_group_announcement('${g.id}', 'Yangi')`);
  ok("10 daqiqadan keyin — yangi xabar", (await notifs(A, 'group_announcement')).length === 2);

  // --- 3. Musobaqa yakuni ---
  const gh = (await as(S, `SELECT * FROM create_group_habit('${g.id}', 'Kitob', 'Book', 'positive', 1, '', 'auto')`))[0];
  const ch1 = (await as(S, `SELECT * FROM create_group_challenge('${g.id}', 'Eski', 'daily', '${gh.id}', null, tashkent_today(), tashkent_today() + 6)`))[0];
  const ch2 = (await as(S, `SELECT * FROM create_group_challenge('${g.id}', 'Kecha', 'daily', '${gh.id}', null, tashkent_today(), tashkent_today() + 6)`))[0];
  await q(`UPDATE group_challenges SET start_date = tashkent_today() - 10, end_date = tashkent_today() - 2 WHERE id='${ch1.id}'`);
  await q(`UPDATE group_challenges SET start_date = tashkent_today() - 10, end_date = tashkent_today() - 1 WHERE id='${ch2.id}'`);
  await as(A, `SELECT settle_group_challenges('${g.id}')`);
  const after9 = (await q(`SELECT (now() AT TIME ZONE 'Asia/Tashkent')::time >= time '09:00' v`))[0].v;
  const fin = await q(`SELECT title, finished_at IS NOT NULL AS f FROM group_challenges WHERE group_id='${g.id}'`);
  const isF = (t) => fin.find((x) => x.title === t).f;
  ok("ikki kun oldin tugagan — yopildi", isF('Eski') === true);
  ok(`kecha tugagan — ${after9 ? "09:00 dan keyin yopiladi" : "09:00 gacha ochiq"}`, isF('Kecha') === after9, JSON.stringify(fin));

  done();
});
