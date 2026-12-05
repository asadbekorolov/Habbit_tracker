// 063: kun tartibi jadvallari — yaratish, faqat egasi, huquqlar
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrate, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("063: kun tartibi — saqlanadi, begonaga yopiq", async () => {
  const db = await createDb({ authUsers: true });
  const { ok, done } = checker();
  const A = id(1), B = id(2), HA = id(11), HB = id(12), RA = id(21), RB = id(22);

  await db.exec(`INSERT INTO profiles (id, username) VALUES ('${A}','ali'), ('${B}','bek');
    INSERT INTO habits (id, user_id, name, emoji, type) VALUES
      ('${HA}','${A}','Kitob','b','positive'), ('${HB}','${B}','Yugurish','r','positive');`);
  await migrate(db, ['063', '063']); // ikki marta: idempotent

  const { as, err, q } = roles(db);

  await as(A, `INSERT INTO routines (id, user_id, title, time_start, time_end, days_of_week) VALUES ('${RA}','${A}','Tong','06:30','08:00','{1,2,3,4,5}')`);
  ok("egasi tartib yaratadi", (await as(A, `SELECT count(*)::int n FROM routines`))[0].n === 1);
  await as(A, `INSERT INTO routine_items (routine_id, title, habit_id, order_index) VALUES ('${RA}','Suv',NULL,0), ('${RA}','Kitob','${HA}',1)`);
  ok("egasi bandlar qo'shadi (o'z odatiga bog'lab)", (await as(A, `SELECT count(*)::int n FROM routine_items`))[0].n === 2);

  ok("begona tartibni ko'rmaydi", (await as(B, `SELECT count(*)::int n FROM routines`))[0].n === 0);
  ok("begona bandlarni ko'rmaydi", (await as(B, `SELECT count(*)::int n FROM routine_items`))[0].n === 0);
  ok("boshqa nomidan tartib yaratib bo'lmaydi", (await err(B, `INSERT INTO routines (user_id, title, time_start, time_end) VALUES ('${A}','x','01:00','02:00')`)).includes('row-level security'));
  ok("begona tartibga band qo'shib bo'lmaydi", (await err(B, `INSERT INTO routine_items (routine_id, title) VALUES ('${RA}','x')`)).includes('row-level security'));
  await as(B, `INSERT INTO routines (id, user_id, title, time_start, time_end) VALUES ('${RB}','${B}','Kech','21:00','22:00')`);
  ok("bandni begona odatga bog'lab bo'lmaydi", (await err(B, `INSERT INTO routine_items (routine_id, title, habit_id) VALUES ('${RB}','x','${HA}')`)).includes('row-level security'));
  await as(B, `UPDATE routines SET title = 'buzildi' WHERE id = '${RA}'`);
  ok("begona o'zgartira olmaydi", (await q(`SELECT title FROM routines WHERE id = '${RA}'`))[0].title === 'Tong');
  ok("anon jadvalga kira olmaydi", (await q(`SELECT has_table_privilege('anon','public.routines','select') p`))[0].p === false);

  await as(A, `UPDATE routine_items SET is_completed_today = true, updated_at = now() WHERE title = 'Suv'`);
  ok("egasi bandni belgilaydi", (await q(`SELECT is_completed_today c FROM routine_items WHERE title = 'Suv'`))[0].c === true);
  await as(A, `DELETE FROM routines WHERE id = '${RA}'`);
  ok("tartib o'chsa — bandlari ham", (await q(`SELECT count(*)::int n FROM routine_items WHERE routine_id = '${RA}'`))[0].n === 0);
  done();
});
