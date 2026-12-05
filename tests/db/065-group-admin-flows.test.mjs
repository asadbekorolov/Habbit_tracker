// 065: co-admin boshqa co-adminni chiqara olmaydi; Telegram havolasi RPC orqali.
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("065: guruh boshqaruvi — chiqarish va Telegram havolasi", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const OWNER = id(1), CO1 = id(2), CO2 = id(3), M = id(4), OUT = id(5);

  await db.exec(`INSERT INTO profiles (id, username) VALUES
      ('${OWNER}','own'), ('${CO1}','co1'), ('${CO2}','co2'), ('${M}','mem'), ('${OUT}','out');`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('065'));

  const { as, err, q } = roles(db);
  const g = (await as(OWNER, `SELECT * FROM create_group('G')`))[0];
  for (const u of [CO1, CO2, M]) await as(u, `SELECT * FROM join_group('${g.invite_code}')`);
  await db.exec(`UPDATE group_members SET role = 'admin' WHERE group_id = '${g.id}' AND user_id IN ('${CO1}','${CO2}')`);

  // Chiqarish
  ok("co-admin co-adminni chiqara olmaydi", (await err(CO1, `SELECT kick_member('${g.id}','${CO2}')`)).includes('only_owner_can_kick_admin'));
  ok("co-admin sardorni chiqara olmaydi", (await err(CO1, `SELECT kick_member('${g.id}','${OWNER}')`)).includes('cannot_kick_owner'));
  ok("oddiy a'zo chiqara olmaydi", (await err(M, `SELECT kick_member('${g.id}','${CO1}')`)).includes('not_group_admin'));
  ok("a'zo bo'lmaganni chiqarish — not_member", (await err(OWNER, `SELECT kick_member('${g.id}','${OUT}')`)).includes('not_member'));
  ok("co-admin oddiy a'zoni chiqaradi", (await err(CO1, `SELECT kick_member('${g.id}','${M}')`)) === '');
  ok("sardor co-adminni chiqaradi", (await err(OWNER, `SELECT kick_member('${g.id}','${CO2}')`)) === '');
  ok("a'zolar soni 2", (await q(`SELECT count(*)::int n FROM group_members WHERE group_id='${g.id}'`))[0].n === 2);

  // Telegram havolasi
  ok("co-admin havolani saqlaydi", (await err(CO1, `SELECT set_group_telegram_link('${g.id}', ' https://t.me/+AbC_12 ')`)) === '');
  ok("havola qirqib saqlandi", (await q(`SELECT telegram_link l FROM groups WHERE id='${g.id}'`))[0].l === 'https://t.me/+AbC_12');
  ok("@nom ham bo'ladi", (await err(OWNER, `SELECT set_group_telegram_link('${g.id}', '@idrok_group')`)) === '');
  ok("begona sayt — invalid_link", (await err(OWNER, `SELECT set_group_telegram_link('${g.id}', 'https://evil.example/x')`)).includes('invalid_link'));
  ok("javascript: — invalid_link", (await err(OWNER, `SELECT set_group_telegram_link('${g.id}', 'javascript:alert(1)')`)).includes('invalid_link'));
  ok("bo'sh — havola o'chadi", (await err(OWNER, `SELECT set_group_telegram_link('${g.id}', '  ')`)) === '' &&
    (await q(`SELECT telegram_link l FROM groups WHERE id='${g.id}'`))[0].l === null);
  await db.exec(`INSERT INTO group_members (group_id, user_id, role) VALUES ('${g.id}','${M}','member')`);
  ok("oddiy a'zo havolani o'zgartira olmaydi", (await err(M, `SELECT set_group_telegram_link('${g.id}', '@idrok_group')`)).includes('not_group_admin'));
  ok("groups ga to'g'ridan-to'g'ri UPDATE yopiq", (await err(OWNER, `UPDATE groups SET telegram_link = 'https://evil.example' WHERE id = '${g.id}'`)).includes('permission denied'));

  done();
});
