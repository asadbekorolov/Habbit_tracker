// 066: guruh nomini faqat sardor/co-admin RPC orqali o'zgartiradi.
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("066: guruh nomini o'zgartirish", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const OWNER = id(1), CO = id(2), M = id(3), OUT = id(4);

  await db.exec(`INSERT INTO profiles (id, username) VALUES
      ('${OWNER}','own'), ('${CO}','co'), ('${M}','mem'), ('${OUT}','out');`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));

  const { as, err, q } = roles(db);
  const g = (await as(OWNER, `SELECT * FROM create_group('Eski')`))[0];
  for (const u of [CO, M]) await as(u, `SELECT * FROM join_group('${g.invite_code}')`);
  await db.exec(`UPDATE group_members SET role = 'admin' WHERE group_id = '${g.id}' AND user_id = '${CO}'`);
  const name = async () => (await q(`SELECT name FROM groups WHERE id='${g.id}'`))[0].name;

  ok("sardor nomni o'zgartiradi (qirqiladi)", (await err(OWNER, `SELECT rename_group('${g.id}', '  Yangi nom  ')`)) === '' && (await name()) === 'Yangi nom');
  ok("co-admin ham o'zgartiradi", (await err(CO, `SELECT rename_group('${g.id}', 'Kitobxonlar')`)) === '' && (await name()) === 'Kitobxonlar');
  ok("oddiy a'zo — not_group_admin", (await err(M, `SELECT rename_group('${g.id}', 'X')`)).includes('not_group_admin'));
  ok("begona — not_group_admin", (await err(OUT, `SELECT rename_group('${g.id}', 'X')`)).includes('not_group_admin'));
  ok("bo'sh nom — invalid_name", (await err(OWNER, `SELECT rename_group('${g.id}', '   ')`)).includes('invalid_name'));
  ok("61 belgi — invalid_name", (await err(OWNER, `SELECT rename_group('${g.id}', '${'a'.repeat(61)}')`)).includes('invalid_name'));
  ok("yo'q guruh — group_not_found", (await err(OWNER, `SELECT rename_group('${id(99)}', 'X')`)).includes('group_not_found'));
  ok("nom o'zgarmay qoldi", (await name()) === 'Kitobxonlar');

  done();
});
