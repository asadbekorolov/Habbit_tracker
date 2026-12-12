// 075: push qurilmalari va bildirishnoma → pg_net trigger.
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const TOK = (s) => `fcm-token-${s}-`.padEnd(40, 'x');

test("075: push qurilmalari", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const S = id(1), A = id(2), B = id(3);

  await db.exec(`INSERT INTO profiles (id, username) VALUES ('${S}','s'), ('${A}','a'), ('${B}','b');`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('075')); // idempotent

  const { as, err, q } = roles(db);

  // pg_net yo'q — trigger jim o'tadi
  const g = (await as(S, `SELECT * FROM create_group('Klub')`))[0];
  for (const u of [A, B]) await as(u, `SELECT * FROM join_group('${g.invite_code}')`);
  await as(S, `SELECT * FROM create_group_habit('${g.id}', 'Kitob', 'Book', 'positive', 1, '')`);
  await as(A, `SELECT register_push_device('${TOK('a1')}', 'android', 'ru')`);
  await as(S, `SELECT nudge_member('${g.id}', '${A}')`);
  ok("pg_net'siz ham bildirishnoma yoziladi", (await q(`SELECT 1 FROM notifications WHERE type = 'group_nudge'`)).length === 1);

  // pg_net o'rniga soxta funksiya — chaqiruvlar yoziladi
  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS net;
    CREATE TABLE net.calls (url text, body jsonb);
    CREATE FUNCTION net.http_post(url text, body jsonb, headers jsonb) RETURNS bigint
      LANGUAGE sql AS $$ INSERT INTO net.calls VALUES (url, body); SELECT 1::bigint $$;
  `);
  const calls = async () => q(`SELECT url, body->>'id' AS nid FROM net.calls`);

  // --- Ro'yxatdan o'tish ---
  ok("qisqa token — invalid_token", (await err(A, `SELECT register_push_device('abc')`)).includes('invalid_token'));
  ok("noto'g'ri platforma — invalid_token", (await err(A, `SELECT register_push_device('${TOK('z')}', 'web')`)).includes('invalid_token'));
  const mine = await as(A, `SELECT token, lang FROM push_devices`);
  ok("o'zi ko'radi, til saqlandi", mine.length === 1 && mine[0].lang === 'ru');
  ok("boshqa ko'rmaydi", (await as(B, `SELECT token FROM push_devices`)).length === 0);
  ok("to'g'ridan-to'g'ri yozib bo'lmaydi", (await err(B, `INSERT INTO push_devices (token, user_id) VALUES ('${TOK('h')}', '${A}')`)).length > 0);
  await as(B, `SELECT register_push_device('${TOK('a1')}', 'android', 'xx')`);
  const moved = await q(`SELECT user_id, lang FROM push_devices WHERE token = '${TOK('a1')}'`);
  ok("token yangi akkauntga o'tdi, til — uz", moved[0].user_id === B && moved[0].lang === 'uz');
  await as(A, `SELECT register_push_device('${TOK('a2')}')`);
  for (let i = 0; i < 11; i++) await as(S, `SELECT register_push_device('${TOK('s' + i)}')`);
  ok("10 tadan ortig'i o'chadi", (await q(`SELECT 1 FROM push_devices WHERE user_id = '${S}'`)).length === 10);

  // --- Trigger ---
  await db.exec(`DELETE FROM notifications; DELETE FROM group_nudges;`);
  await as(B, `SELECT nudge_member('${g.id}', '${A}')`);
  const n1 = (await q(`SELECT id FROM notifications WHERE user_id = '${A}' AND type = 'group_nudge'`))[0];
  const c1 = await calls();
  ok("RPC bildirishnomasi — push chaqirildi", c1.length === 1 && c1[0].nid === n1.id && c1[0].url.endsWith('/api/push'), JSON.stringify(c1));

  // 089: mijoz bildirishnoma yoza olmaydi (jadval huquqi olingan) — push ham yo'q
  ok("mijoz bildirishnoma yoza olmaydi", (await err(A, `INSERT INTO notifications (user_id, title, body, type) VALUES ('${S}', 'x', 'spam', 'group_nudge')`)) !== '');
  ok("mijozning o'z yozuvi — push yo'q", (await calls()).length === 1);
  await q(`INSERT INTO notifications (user_id, title, body, type) VALUES ('${A}', 'x', 'y', 'follow')`);
  ok("guruhdan tashqari tur — push yo'q", (await calls()).length === 1);
  await as(B, `SELECT unregister_push_device('${TOK('a1')}')`);
  await as(A, `SELECT unregister_push_device('${TOK('a2')}')`);
  await q(`INSERT INTO notifications (user_id, title, body, type) VALUES ('${A}', 'x', 'y', 'group_badge')`);
  ok("qurilmasi yo'q — push yo'q", (await calls()).length === 1);
  ok("o'chirildi", (await q(`SELECT 1 FROM push_devices WHERE user_id IN ('${A}', '${B}')`)).length === 0);

  // Ovozsiz guruh — 072 trigger'i tushiradi, push ham yo'q
  await as(A, `SELECT register_push_device('${TOK('a3')}')`);
  await as(A, `SELECT set_group_muted('${g.id}', true)`);
  await db.exec(`DELETE FROM group_nudges`);
  await as(B, `SELECT nudge_member('${g.id}', '${A}')`);
  ok("ovozsiz — push yo'q", (await calls()).length === 1);

  done();
});
