// 084: akkaunt o'chirilganda tasdiqlovchi (approved_by) kabi ishoralar
// o'chirishni to'xtatmaydi — SET NULL
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test('084: akkaunt o\'chirish tashqi kalitlarda to\'xtamaydi', async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const A = id(1), B = id(2);
  const q = async (s) => (await db.query(s)).rows;

  await db.exec(`CREATE TABLE IF NOT EXISTS followers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), follower_id uuid, following_id uuid,
      created_at timestamptz DEFAULT now(), UNIQUE (follower_id, following_id));
    ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47 && Number(f.slice(0, 3)) < 84)) await db.exec(readMigration(f));
  // Ishlab chiqarishdagi holat: 032 dagi qoidasiz FK; yana bitta NOT NULL qoidasiz FK
  await db.exec(`ALTER TABLE group_habit_logs ADD CONSTRAINT group_habit_logs_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES profiles(id);
    CREATE TABLE t_strict (id serial PRIMARY KEY, owner uuid NOT NULL REFERENCES profiles(id));`);

  await db.exec(readMigration('084'));
  await db.exec(readMigration('084')); // idempotent

  const rule = await q(`SELECT confdeltype FROM pg_constraint WHERE conname = 'group_habit_logs_approved_by_fkey'`);
  ok('approved_by → ON DELETE SET NULL', rule.length === 1 && rule[0].confdeltype === 'n', JSON.stringify(rule));
  const strict = await q(`SELECT confdeltype FROM pg_constraint WHERE conrelid = 't_strict'::regclass AND contype = 'f'`);
  ok("NOT NULL ustun o'zgartirilmadi", strict[0].confdeltype === 'a', JSON.stringify(strict));

  await q(`INSERT INTO profiles (id, username, full_name) VALUES ('${A}','a','A'), ('${B}','b','B')`);
  const gcols = (await q(`SELECT column_name FROM information_schema.columns WHERE table_name = 'group_habit_logs' AND is_nullable = 'NO' AND column_default IS NULL`)).map((r) => r.column_name);
  await db.exec(`ALTER TABLE group_habit_logs DISABLE TRIGGER ALL`);
  const vals = { user_id: `'${B}'`, approved_by: `'${A}'`, group_id: 'gen_random_uuid()', group_habit_id: 'gen_random_uuid()', habit_id: 'gen_random_uuid()', log_date: 'current_date', completed: 'true' };
  const cols = Object.keys(vals).filter((c) => c === 'approved_by' || c === 'user_id' || gcols.includes(c));
  await db.exec(`ALTER TABLE group_habit_logs DROP CONSTRAINT IF EXISTS group_habit_logs_group_id_fkey`);
  for (const c of gcols) if (!vals[c]) throw new Error('noma\'lum majburiy ustun: ' + c);
  await q(`INSERT INTO group_habit_logs (${cols.join(',')}) VALUES (${cols.map((c) => vals[c]).join(',')})`);
  let e = '';
  try { await q(`DELETE FROM profiles WHERE id = '${A}'`); } catch (x) { e = String(x.message); }
  ok("tasdiqlagan admin profili o'chadi", e === '', e);
  ok('belgi qoladi, tasdiqlovchi — NULL', (await q(`SELECT approved_by FROM group_habit_logs`))[0]?.approved_by === null);

  done();
});
