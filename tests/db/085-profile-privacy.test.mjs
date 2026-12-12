// 085: yopiq profil begonaga ko'rinmaydi (guruhdosh, ota-ona, o'ziga obuna
// bo'lganlar ko'radi); Telegram — yoshlarga yo'q; yosh profilni ocholmaydi;
// avatar_url — faqat o'z papkasi; fikr-mulohaza chegarasi
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test('085: profil maxfiyligi', async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const P = id(1), S = id(2), G = id(3), F = id(4), K = id(5), O = id(6);

  await db.exec(`CREATE TABLE IF NOT EXISTS followers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), follower_id uuid, following_id uuid,
      created_at timestamptz DEFAULT now(), UNIQUE (follower_id, following_id));
    ALTER TABLE followers ENABLE ROW LEVEL SECURITY;
    GRANT SELECT, INSERT, DELETE ON followers TO authenticated;
    CREATE POLICY "followers_write_own" ON followers FOR ALL TO authenticated USING (auth.uid() = follower_id) WITH CHECK (auth.uid() = follower_id);
    ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47 && Number(f.slice(0, 3)) < 85)) await db.exec(readMigration(f));
  await db.exec(readMigration('085'));
  await db.exec(readMigration('085')); // idempotent

  const { as, err, q } = roles(db);
  await q(`INSERT INTO profiles (id, username, full_name, profile_private, telegram_username) VALUES
    ('${P}','priv','Maxfiy Odam', true, 'priv_tg'), ('${S}','stranger','S', false, null), ('${G}','groupmate','G', false, null),
    ('${F}','fan','F', false, null), ('${K}','kid','K', false, 'kid_tg'), ('${O}','open','Ochiq', false, 'open_tg')`);
  await q(`INSERT INTO groups (id, name, admin_id) VALUES ('${id(50)}', 'g', '${G}')`).catch(async () => {
    await q(`INSERT INTO groups (id, name) VALUES ('${id(50)}', 'g')`);
  });
  await q(`INSERT INTO group_members (group_id, user_id) VALUES ('${id(50)}', '${P}'), ('${id(50)}', '${G}')`);
  await q(`INSERT INTO followers (follower_id, following_id) VALUES ('${P}', '${F}'), ('${S}', '${P}')`);

  const sees = async (viewer, target) => (await as(viewer, `SELECT count(*)::int n FROM profiles WHERE id = '${target}'`))[0].n === 1;
  ok("begona yopiq profilni ko'rmaydi", !(await sees(S, P)));
  ok("begona yopiq profilga obuna bo'lsa ham ko'rmaydi", !(await sees(S, P)));
  ok("guruhdosh ko'radi", await sees(G, P));
  ok("yopiq profil obuna bo'lgan odam ko'radi", await sees(F, P));
  ok("o'zi ko'radi", await sees(P, P));
  ok("ochiq profil hammaga ko'rinadi", await sees(S, O));
  const fl = await as(S, `SELECT count(*)::int n FROM followers WHERE follower_id = '${P}' OR following_id = '${P}'`);
  ok("begona yopiq profil obunalarini ko'rmaydi (o'z yozuvidan boshqa)", fl[0].n === 1, JSON.stringify(fl));
  ok("o'z obunachisini olib tashlay oladi", (await err(P, `DELETE FROM followers WHERE follower_id = '${S}' AND following_id = '${P}'`)) === ''
    && (await q(`SELECT count(*)::int n FROM followers WHERE follower_id = '${S}'`))[0].n === 0);

  // Telegram
  const tg = async (viewer, target) => (await as(viewer, `SELECT get_telegram_contact('${target}') r`))[0].r.username;
  ok('yopiq profil Telegram nomi yashirin', (await tg(S, P)) === null);
  ok('ochiq profil Telegram nomi ko\'rinadi', (await tg(S, O)) === 'open_tg');
  const by = new Date().getFullYear() - 13;
  await q(`UPDATE profiles SET birth_year = ${by} WHERE id = '${K}'`);
  const kid = (await q(`SELECT profile_private, telegram_private FROM profiles WHERE id = '${K}'`))[0];
  ok('16 yoshgacha: profil va Telegram yopiq', kid.profile_private === true && kid.telegram_private === true, JSON.stringify(kid));
  ok('yosh Telegram nomi hech kimga ko\'rinmaydi', (await tg(G, K)) === null);
  await as(K, `UPDATE profiles SET birth_year = NULL, birth_date = NULL, profile_private = false WHERE id = '${K}'`);
  const kid2 = (await q(`SELECT birth_year, profile_private FROM profiles WHERE id = '${K}'`))[0];
  ok("yosh tug'ilgan yilni o'chirib profilni ocholmaydi", kid2.birth_year === by && kid2.profile_private === true, JSON.stringify(kid2));

  // avatar_url
  ok('begona manzil — avatar_url_not_allowed', /avatar_url_not_allowed/.test(await err(O, `UPDATE profiles SET avatar_url = 'https://evil.example/p.gif?u=1' WHERE id = '${O}'`)));
  ok("boshqaning papkasi — rad", /avatar_url_not_allowed/.test(await err(O, `UPDATE profiles SET avatar_url = 'https://abc.supabase.co/storage/v1/object/public/avatars/${S}/1.jpg' WHERE id = '${O}'`)));
  ok("o'z papkasi — ruxsat", (await err(O, `UPDATE profiles SET avatar_url = 'https://abc.supabase.co/storage/v1/object/public/avatars/${O}/1712.jpg' WHERE id = '${O}'`)) === '');
  ok("Google rasmi — ruxsat", (await err(O, `UPDATE profiles SET avatar_url = 'https://lh3.googleusercontent.com/a/ACg8ocK-x_Y=s96-c' WHERE id = '${O}'`)) === '');
  ok("o'chirish (null) — ruxsat", (await err(O, `UPDATE profiles SET avatar_url = NULL WHERE id = '${O}'`)) === '');

  // Fikr-mulohaza chegarasi
  for (let i = 0; i < 10; i++) await as(O, `INSERT INTO user_feedback (user_id, content) VALUES ('${O}', 'fikr ${i}')`);
  ok("kuniga 11-fikr — feedback_rate_limited", /feedback_rate_limited/.test(await err(O, `INSERT INTO user_feedback (user_id, content) VALUES ('${O}', 'yana')`)));

  done();
});
