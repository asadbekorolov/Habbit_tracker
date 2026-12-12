// 088: health_logs — qiymat chegaralari, kelajak sanasi, faqat egasi,
// hisob bilan birga o'chish (jadval panelda qo'lda ochilgan holatni taqlid qiladi)
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test('088: sog\'liq ma\'lumotlari himoyasi', async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const A = id(1), B = id(2), GONE = id(9);

  await db.exec(`CREATE TABLE IF NOT EXISTS followers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), follower_id uuid, following_id uuid,
      created_at timestamptz DEFAULT now(), UNIQUE (follower_id, following_id));
    ALTER TABLE followers ENABLE ROW LEVEL SECURITY;
    ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();`);
  await db.exec(`INSERT INTO profiles (id, username, full_name) VALUES ('${A}','a','A'), ('${B}','b','B')`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47 && Number(f.slice(0, 3)) <= 87)) await db.exec(readMigration(f));

  // Jonli bazadagi holat: jadval panelda ochilgan — butun sonli ustunlar,
  // kaskadsiz tashqi kalit, "hammaga ochiq" siyosat, egasiz va chegaradan tashqari qatorlar
  await db.exec(`
    DROP TABLE IF EXISTS health_logs;
    CREATE TABLE health_logs (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
      log_date date NOT NULL,
      steps integer, sleep_hours integer, water_glasses integer, screen_time_hours numeric,
      created_at timestamptz DEFAULT now());
    CREATE UNIQUE INDEX health_logs_user_date_key ON health_logs (user_id, log_date);
    ALTER TABLE health_logs ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "allow all" ON health_logs FOR ALL USING (true) WITH CHECK (true);
    GRANT ALL ON health_logs TO anon, authenticated;
    INSERT INTO health_logs (user_id, log_date, steps, sleep_hours) VALUES
      ('${A}', '2026-01-05', 999999999, 7), (NULL, '2026-01-05', 10, 8), ('${B}', '2026-01-05', 4000, 6);`);

  await db.exec(readMigration('088'));
  await db.exec(readMigration('088')); // idempotent

  const { as, err, q } = roles(db);
  const today = (await q(`SELECT tashkent_today()::text AS d`))[0].d;

  ok('egasiz qator tozalandi', (await q(`SELECT count(*)::int AS n FROM health_logs WHERE user_id IS NULL`))[0].n === 0);
  ok('eski qatorlar saqlandi', (await q(`SELECT count(*)::int AS n FROM health_logs`))[0].n === 2);
  ok('user_id NOT NULL', /null value|not-null/i.test(await (async () => { try { await db.query(`INSERT INTO health_logs (user_id, log_date) VALUES (NULL, '2026-01-06')`); return ''; } catch (e) { return e.message; } })()));

  // Kasr qiymatlar va yangi ustunlar
  await as(A, `INSERT INTO health_logs (user_id, log_date, sleep_hours, water_glasses, calories, heart_rate) VALUES ('${A}', '${today}', 7.5, 0.25, 2100, 72)`);
  const row = (await as(A, `SELECT sleep_hours::float8 AS s, water_glasses::float8 AS w, calories, heart_rate FROM health_logs WHERE log_date = '${today}'`))[0];
  ok('7.5 soat va 0.25 L kasr bilan saqlanadi', row.s === 7.5 && row.w === 0.25, JSON.stringify(row));
  ok('kaloriya va puls ustunlari bor', row.calories === 2100 && row.heart_rate === 72);

  // Chegaralar: oraliqqa keltiriladi
  await as(A, `UPDATE health_logs SET steps = 5000000, sleep_hours = 100, screen_time_hours = -3, water_glasses = 999, calories = -5, heart_rate = 9999,
               nature_time_minutes = 5000, social_time_minutes = -1 WHERE log_date = '${today}'`);
  const c = (await as(A, `SELECT steps, sleep_hours::float8 AS s, screen_time_hours::float8 AS sc, water_glasses::float8 AS w, calories, heart_rate,
                                 nature_time_minutes AS n, social_time_minutes AS so FROM health_logs WHERE log_date = '${today}'`))[0];
  ok('chegaralar', c.steps === 200000 && c.s === 24 && c.sc === 0 && c.w === 20 && c.calories === 0 && c.heart_rate === null && c.n === 1440 && c.so === 0, JSON.stringify(c));
  // Eski chegaradan tashqari qator: boshqa ustun yangilansa ham to'xtamaydi, qiymat tuzatiladi
  await as(A, `UPDATE health_logs SET sleep_hours = 8 WHERE log_date = '2026-01-05'`);
  ok('eski noto\'g\'ri qator yangilanganda tuzatiladi', (await as(A, `SELECT steps FROM health_logs WHERE log_date = '2026-01-05'`))[0].steps === 200000);

  // Kelajak sanasi
  ok('kelajak sanasi rad etiladi', /health_date_future/.test(await err(A, `INSERT INTO health_logs (user_id, log_date, steps) VALUES ('${A}', (tashkent_today() + 1), 10)`)));
  ok('sanani kelajakka ko\'chirib bo\'lmaydi', /health_date_future/.test(await err(A, `UPDATE health_logs SET log_date = tashkent_today() + 2 WHERE log_date = '${today}'`)));

  // Faqat egasi
  ok('boshqaning qatorlari ko\'rinmaydi', (await as(A, `SELECT count(*)::int AS n FROM health_logs`))[0].n === 2 && (await as(B, `SELECT count(*)::int AS n FROM health_logs`))[0].n === 1);
  ok('boshqaning nomidan yozib bo\'lmaydi', /row-level security/.test(await err(B, `INSERT INTO health_logs (user_id, log_date, steps) VALUES ('${A}', '2026-01-07', 1)`)));
  ok('boshqaning qatorini o\'zgartirib bo\'lmaydi', (await as(B, `UPDATE health_logs SET steps = 1 WHERE user_id = '${A}' RETURNING id`)).length === 0);
  ok('faqat bitta siyosat qoldi', (await q(`SELECT count(*)::int AS n FROM pg_policies WHERE tablename = 'health_logs'`))[0].n === 1);
  await db.exec('SET ROLE anon');
  let anonErr = '';
  try { await db.query('SELECT * FROM health_logs'); } catch (e) { anonErr = e.message; } finally { await db.exec('RESET ROLE'); }
  ok('anon o\'qiy olmaydi', /permission denied/.test(anonErr), anonErr);

  // Hisob o'chirilganda — sog'liq ma'lumoti ham
  await q(`DELETE FROM profiles WHERE id = '${B}'`);
  ok('profil bilan birga o\'chadi', (await q(`SELECT count(*)::int AS n FROM health_logs WHERE user_id = '${B}'`))[0].n === 0);
  ok('profilsiz egaga yozib bo\'lmaydi', /foreign key/.test(await (async () => { try { await db.query(`INSERT INTO health_logs (user_id, log_date) VALUES ('${GONE}', '2026-01-06')`); return ''; } catch (e) { return e.message; } })()));

  done();
});
