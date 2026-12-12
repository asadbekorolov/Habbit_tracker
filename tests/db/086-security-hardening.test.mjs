// 086: AI chaqiruvlari chegarasi va qaytarish limiti; sarflangan tangalar
// bilan to'lovni bekor qilib bo'lmaydi
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test('086: AI, to\'lov, qidiruv, admin', async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const U = id(1);
  const q = async (s) => (await db.query(s)).rows;
  const e = async (s) => { try { await db.query(s); return ''; } catch (x) { return String(x.message); } };

  await db.exec(`CREATE TABLE IF NOT EXISTS followers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), follower_id uuid, following_id uuid,
      created_at timestamptz DEFAULT now(), UNIQUE (follower_id, following_id));
    ALTER TABLE followers ENABLE ROW LEVEL SECURITY;
    GRANT SELECT, INSERT, DELETE ON followers TO authenticated;
    CREATE TABLE IF NOT EXISTS achievements (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, title text NOT NULL,
      description text NOT NULL, icon text NOT NULL DEFAULT '', unlocked_at timestamptz NOT NULL DEFAULT now());
    ALTER TABLE achievements ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON achievements TO authenticated;
    CREATE POLICY "achievements_select_all" ON achievements FOR SELECT USING (true);
    ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47 && Number(f.slice(0, 3)) <= 86)) await db.exec(readMigration(f));
  await db.exec(readMigration('086')); // idempotent

  await q(`INSERT INTO profiles (id, username, full_name, coins) VALUES ('${U}', 'u', 'U', 1000)`);
  const coins = async () => (await q(`SELECT coins FROM profiles WHERE id = '${U}'`))[0].coins;

  await q(`SELECT spend_coins_for_ai('${U}')`);
  ok('birinchi chaqiruv: -200', (await coins()) === 800);
  ok('10 daqiqa ichida ikkinchisi — rate_limited', /rate_limited/.test(await e(`SELECT spend_coins_for_ai('${U}')`)));
  ok('rad etilganda tanga yechilmaydi', (await coins()) === 800);

  await q(`SELECT refund_coins_for_ai('${U}')`);
  ok('qaytarish: +200', (await coins()) === 1000);
  await q(`SELECT refund_coins_for_ai('${U}')`);
  ok('bitta chaqiruv ikki marta qaytarilmaydi', (await coins()) === 1000);

  // Kunlik qaytarish chegarasi (2) va kunlik chaqiruvlar (5)
  await q(`UPDATE ai_usage SET created_at = now() - interval '11 minutes'`);
  await q(`SELECT spend_coins_for_ai('${U}')`); await q(`SELECT refund_coins_for_ai('${U}')`);
  await q(`UPDATE ai_usage SET created_at = now() - interval '11 minutes'`);
  await q(`SELECT spend_coins_for_ai('${U}')`); await q(`SELECT refund_coins_for_ai('${U}')`);
  ok('uchinchi qaytarish kuniga — yo\'q', (await coins()) === 800, String(await coins()));
  ok('chegaradan keyin qaytarish NULL qaytaradi', (await q(`SELECT refund_coins_for_ai('${U}') AS r`))[0].r === null);
  // Server xatosi (Anthropic ishlamadi) — kunlik chegara qo'llanmaydi
  const srv = (await q(`SELECT refund_coins_for_ai('${U}', true) AS r`))[0].r;
  ok('server xatosida chegaradan tashqari qaytariladi', srv === 1000 && (await coins()) === 1000, String(srv));
  ok('qaytarilgan chaqiruv qayta qaytarilmaydi (NULL)', (await q(`SELECT refund_coins_for_ai('${U}', true) AS r`))[0].r === null);
  await q(`UPDATE ai_usage SET created_at = now() - interval '11 minutes'`);
  await q(`SELECT spend_coins_for_ai('${U}')`);
  await q(`UPDATE ai_usage SET created_at = now() - interval '11 minutes'`);
  await q(`SELECT spend_coins_for_ai('${U}')`);
  await q(`UPDATE ai_usage SET created_at = now() - interval '11 minutes'`);
  ok('kuniga 6-chaqiruv — rate_limited', /rate_limited/.test(await e(`SELECT spend_coins_for_ai('${U}')`)));

  // To'lovni bekor qilish
  await q(`UPDATE profiles SET coins = 100 WHERE id = '${U}'`);
  const pack = (await q(`SELECT id FROM coin_packs LIMIT 1`))[0]?.id;
  const [t1] = await q(`INSERT INTO payment_transactions (user_id, provider, pack_id, amount_uzs, coins) VALUES ('${U}', 'payme', '${pack}', 10000, 500) RETURNING id`);
  await q(`SELECT credit_payment('${t1.id}')`);
  ok('to\'lov: +500', (await coins()) === 600);
  await q(`UPDATE profiles SET coins = 50 WHERE id = '${U}'`);
  ok('tangalar sarflangan — coins_spent', /coins_spent/.test(await e(`SELECT * FROM cancel_payment('${t1.id}', 5)`)));
  ok('balans manfiy emas', (await coins()) === 50);
  await q(`UPDATE profiles SET coins = 700 WHERE id = '${U}'`);
  ok('tangalar bor — bekor qilinadi', (await e(`SELECT * FROM cancel_payment('${t1.id}', 5)`)) === '' && (await coins()) === 200);

  // Qidiruv
  const { as, err } = roles(db);
  const A = id(2), V = id(3), P = id(4), Bn = id(5);
  await db.exec(`INSERT INTO auth.users VALUES ('${A}','asadbekorolov0@gmail.com',now()), ('${V}','v@m.uz',now())`);
  await q(`INSERT INTO profiles (id, username, full_name) VALUES ('${A}','boss','Boss'), ('${V}','viewer','V'), ('${P}','yashirin_ali','Ali'), ('${Bn}','banned_bob','Bob')`);
  await q(`UPDATE profiles SET profile_private = true WHERE id = '${P}'`);
  await q(`UPDATE profiles SET is_banned = true WHERE id = '${Bn}'`);
  const find = async (who, s2) => (await as(who, `SELECT username FROM search_users('${s2}')`)).map((r) => r.username);
  ok('anon chaqira olmaydi', /permission denied|not_authenticated/.test(await (async () => { try { await db.exec('SET ROLE anon'); await db.query(`SELECT * FROM search_users('ab')`); return ''; } catch (x) { return x.message; } finally { await db.exec('RESET ROLE'); } })()));
  ok('_ belgi joker emas', (await find(V, '__')).length === 0);
  ok('yopiq profil qisman nom bilan topilmaydi', !(await find(V, 'yashirin')).includes('yashirin_ali'));
  ok('yopiq profil aniq username bilan topiladi', (await find(V, '@yashirin_ali')).includes('yashirin_ali'));
  ok('bloklangan chiqmaydi', !(await find(V, 'bob')).includes('banned_bob'));
  ok('1 belgi — bo\'sh', (await find(V, 'b')).length === 0);

  // Admin
  ok('oddiy foydalanuvchi bonus bera olmaydi', /admin/i.test(await err(V, `SELECT admin_grant_balance('${P}', 100, 0)`)));
  ok('o\'ziga bonus — yo\'q', /admin_self_grant/.test(await err(A, `SELECT admin_grant_balance('${A}', 100, 0)`)));
  ok('juda katta — yo\'q', /admin_grant_too_large/.test(await err(A, `SELECT admin_grant_balance('${P}', 50000, 0)`)));
  await as(A, `SELECT admin_grant_balance('${P}', 100, 5)`);
  ok('bonus jurnalga yozildi', (await q(`SELECT count(*)::int n FROM admin_audit_log WHERE action = 'grant_balance' AND target_id = '${P}'`))[0].n === 1);
  ok('jurnalni admin ko\'radi', (await as(A, `SELECT count(*)::int n FROM admin_audit_log`))[0].n >= 1);
  ok('jurnalni boshqa ko\'rmaydi', (await as(V, `SELECT count(*)::int n FROM admin_audit_log`))[0].n === 0);
  await q(`UPDATE profiles SET is_banned = false WHERE id = '${Bn}'`);
  ok('blok olib tashlash jurnalda', (await q(`SELECT count(*)::int n FROM admin_audit_log WHERE action = 'unban'`))[0].n === 1);
  const rErr = await err(A, `SELECT reset_all_data()`);
  ok('reset_all_data mijozga yopiq', /permission denied|does not exist/.test(rErr), rErr);

  // Yutuqlar: yopiq profilniki begonaga ko'rinmaydi
  await q(`INSERT INTO achievements (user_id, title, description) VALUES ('${P}', 't', 'd')`);
  ok('yopiq profil yutug\'i yashirin', (await as(V, `SELECT count(*)::int n FROM achievements WHERE user_id = '${P}'`))[0].n === 0);
  ok('o\'z yutug\'i ko\'rinadi', (await as(P, `SELECT count(*)::int n FROM achievements WHERE user_id = '${P}'`))[0].n === 1);

  // Bloklangan fikr yubora olmaydi
  await q(`UPDATE profiles SET is_banned = true WHERE id = '${Bn}'`);
  const fErr = await (async () => { try { await q(`INSERT INTO user_feedback (user_id, content) VALUES ('${Bn}', 'x')`); return ''; } catch (x) { return x.message; } })();
  ok('bloklangan — fikr yo\'q', /banned/.test(fErr), fErr);

  done();
});
