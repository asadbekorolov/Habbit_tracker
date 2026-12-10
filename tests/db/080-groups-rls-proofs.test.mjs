// 080: isbot fayli mavjudligi va yangi RLS siyosatlari (natija o'zgarmagan).
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("080: isbot fayli va RLS", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const S = id(1), A = id(2), X = id(3);

  await db.exec(`INSERT INTO profiles (id, username, full_name) VALUES ('${S}','s','Sardor'), ('${A}','a','Ali'), ('${X}','x','Begona');`);
  await db.exec(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('080')); // idempotent

  const { as, err, q } = roles(db);
  const today = (await q(`SELECT tashkent_today()::text d`))[0].d;

  const g = (await as(S, `SELECT * FROM create_group('Klub')`))[0];
  await as(A, `SELECT * FROM join_group('${g.invite_code}')`);
  const h = (await as(S, `SELECT * FROM create_group_habit('${g.id}', 'Kitob', 'Book', 'positive', 1, '', 'auto')`))[0];

  // --- RLS: a'zo ko'radi, begona yo'q ---
  const l = (await as(A, `SELECT * FROM log_group_habit('${h.id}', '${g.id}', '${today}', true, 1, '')`))[0];
  for (const [tbl, col] of [['groups', 'id'], ['group_members', 'group_id'], ['group_habits', 'group_id'], ['group_habit_logs', 'group_id']]) {
    const mine = (await as(A, `SELECT 1 FROM ${tbl} WHERE ${col} = '${g.id}'`)).length;
    const other = (await as(X, `SELECT 1 FROM ${tbl} WHERE ${col} = '${g.id}'`)).length;
    ok(`${tbl}: a'zo ko'radi, begona yo'q`, mine > 0 && other === 0, `${mine}/${other}`);
  }
  const c = (await as(S, `SELECT * FROM add_group_comment('${l.id}', 'Zo''r')`))[0];
  await q(`UPDATE group_log_comments SET hidden = true WHERE id = '${c.id}'`);
  ok("yashirilgan izohni sardor (muallif) ko'radi", (await as(S, `SELECT 1 FROM group_log_comments`)).length === 1);
  ok("yashirilgan izohni oddiy a'zo ko'rmaydi", (await as(A, `SELECT 1 FROM group_log_comments`)).length === 0);
  ok("begona izohni ko'rmaydi", (await as(X, `SELECT 1 FROM group_log_comments`)).length === 0);

  // --- Isbot fayli: ombor yo'q muhitda tekshiruv o'tkaziladi ---
  const path = `${g.id}/${A}/a.jpg`;
  ok("ombor sxemasi yo'q — o'tadi", (await err(A, `SELECT * FROM log_group_habit('${h.id}', '${g.id}', '${today}', true, 1, '', '${path}')`)) === '');

  // --- Ombor bor: fayl bo'lishi shart ---
  await db.exec(`CREATE SCHEMA IF NOT EXISTS storage;
    CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text);`);
  const p2 = `${g.id}/${A}/b.jpg`;
  ok("fayl yo'q — proof_missing", (await err(A, `SELECT * FROM log_group_habit('${h.id}', '${g.id}', '${today}', true, 1, '', '${p2}')`)).includes('proof_missing'));
  await db.exec(`INSERT INTO storage.objects (bucket_id, name) VALUES ('group-proofs', '${p2}')`);
  ok("fayl bor — o'tadi", (await err(A, `SELECT * FROM log_group_habit('${h.id}', '${g.id}', '${today}', true, 1, '', '${p2}')`)) === '');
  ok("o'sha yo'l qayta — tekshirilmaydi (o'zgarmagan)", (await err(A, `SELECT * FROM log_group_habit('${h.id}', '${g.id}', '${today}', true, 2, '', '${p2}')`)) === '');
  ok("ovoz fayli yo'q — voice_missing", (await err(A, `SELECT * FROM log_group_habit('${h.id}', '${g.id}', '${today}', true, 1, '', '${p2}', NULL, NULL, '${g.id}/${A}/v.webm', 5)`)).includes('voice_missing'));

  done();
});
