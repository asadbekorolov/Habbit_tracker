// 083: iqtisod auditi — taklif mukofoti 3 faol kundan keyin, ishlamaydigan
// mahsulotlar qaytarildi, Oltin qalqon = 3 muzlatish, kunlik tanga byudjeti,
// reytingda arxiv odatlari yo'q, pullik avatar rangi.
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const hid = (n) => `10000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test('083: iqtisod auditi', async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const U = id(1), N = id(2), S = id(3), G = id(4), Q = id(5);

  await db.exec(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
    INSERT INTO profiles (id, username, full_name) VALUES ('${U}','u','U'), ('${S}','s','S'), ('${G}','g','G');
    CREATE TABLE IF NOT EXISTS followers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), follower_id uuid, following_id uuid,
      created_at timestamptz DEFAULT now(), UNIQUE (follower_id, following_id));`);
  const files = migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47);
  for (const f of files.filter((f) => Number(f.slice(0, 3)) < 83)) await db.exec(readMigration(f));

  const { as, err, q } = roles(db);
  const coins = async (u) => (await q(`SELECT coins FROM profiles WHERE id='${u}'`))[0].coins;

  // 083 dan oldin sotib olingan ishlamaydigan mahsulot
  await q(`INSERT INTO coin_purchases (user_id, item_id) VALUES ('${S}', 'streak_repair'), ('${S}', 'xp_booster')`);
  const s0 = await coins(S);
  await db.exec(readMigration('083'));
  await db.exec(readMigration('083')); // idempotent — ikkinchi marta qaytarilmaydi
  ok("streak_repair (250) va xp_booster (100) qaytarildi — bir marta", (await coins(S)) === s0 + 350, String(await coins(S)));
  ok('sotuvdan olindi', /unknown_item/.test(await err(S, `SELECT purchase_shop_item('streak_repair')`)));

  const D = (await q(`SELECT tashkent_today()::text d`))[0].d;

  // --- 1. Taklif ---
  await q(`INSERT INTO profiles (id, username, full_name) VALUES ('${N}','n','N')`);
  const codeU = (await as(U, `SELECT get_my_referral_info() i`))[0].i.code;
  const u0 = await coins(U);
  await as(N, `SELECT apply_referral_code('${codeU}')`);
  ok("taklif qilgan darhol tanga olmaydi", (await coins(U)) === u0);
  ok("taklif qilingan +50 darhol", (await coins(N)) === 50, String(await coins(N)));
  const info = (await as(U, `SELECT get_my_referral_info() i`))[0].i;
  ok('kutilayotgan +100 ko\'rinadi', info.pending_coins === 100 && info.earned_coins === 0, JSON.stringify(info));
  await q(`INSERT INTO habits (id, user_id, name, type) VALUES ('${hid(1)}', '${N}', 'a', 'positive')`);
  await q(`INSERT INTO habit_logs (habit_id, user_id, log_date, completed) VALUES
    ('${hid(1)}', '${N}', '${D}'::date - 5, true)`);
  await as(N, `SELECT toggle_habit_atomic('${hid(1)}', '${D}', 'done')`);
  ok('2 faol kun — hali to\'lanmaydi', (await coins(U)) === u0);
  await q(`INSERT INTO habit_logs (habit_id, user_id, log_date, completed) VALUES ('${hid(1)}', '${N}', '${D}'::date - 3, true)`);
  await as(N, `SELECT toggle_habit_atomic('${hid(1)}', '${D}', 'neutral')`);
  await as(N, `SELECT toggle_habit_atomic('${hid(1)}', '${D}', 'done')`);
  ok('3 faol kun — taklif qilganga +100', (await coins(U)) === u0 + 100, String((await coins(U)) - u0));
  await as(N, `SELECT toggle_habit_atomic('${hid(1)}', '${D}', 'neutral')`);
  await as(N, `SELECT toggle_habit_atomic('${hid(1)}', '${D}', 'done')`);
  ok('qayta to\'lanmaydi', (await coins(U)) === u0 + 100);
  const notif = await q(`SELECT body FROM notifications WHERE user_id='${U}' AND type='referral' ORDER BY created_at`);
  ok('ikki bildirishnoma (qo\'shildi, to\'landi)', notif.length === 2 && /3 kun/.test(notif[1]?.body || ''), JSON.stringify(notif));
  // Akkaunt o'chsa yozuv qoladi (kunlik chegara aylanib o'tilmasin)
  await q(`INSERT INTO profiles (id, username, full_name) VALUES ('${Q}','q','Q')`);
  await as(Q, `SELECT apply_referral_code('${codeU}')`);
  await q(`DELETE FROM notifications WHERE user_id='${Q}'`);
  await q(`DELETE FROM profiles WHERE id='${Q}'`);
  ok("o'chirilgan akkaunt yozuvi qoladi", (await q(`SELECT count(*)::int n FROM referral_rewards WHERE referrer_id='${U}'`))[0].n === 2);

  // --- 2. Oltin qalqon = 3 muzlatish ---
  await q(`INSERT INTO coin_purchases (user_id, item_id) VALUES ('${G}', 'shield_gold_3d')`);
  await q(`INSERT INTO streak_freezes (user_id, freeze_date) SELECT '${G}', d::date FROM generate_series(date_trunc('month', '${D}'::date), date_trunc('month', '${D}'::date) + interval '4 days', interval '1 day') d WHERE d::date < '${D}'::date - 1`);
  const used = (await q(`SELECT count(*)::int n FROM streak_freezes WHERE user_id='${G}'`))[0].n;
  const fr = await err(G, `SELECT use_streak_freeze('${D}')`);
  ok(`Oltin qalqon bilan limit 5 (ishlatilgan ${used})`, used < 5 ? fr === '' : /no_freezes_left/.test(fr), fr);

  // --- 3. Kunlik tanga byudjeti ---
  const vals = Array.from({ length: 10 }, (_, i) => `('${hid(100 + i)}', '${S}', 'n${i}', 'negative')`).join(',');
  await q(`INSERT INTO habits (id, user_id, name, type) VALUES ${vals}`);
  for (let i = 0; i < 10; i++) await as(S, `SELECT toggle_habit_atomic('${hid(100 + i)}', '${D}', 'done')`);
  const led = (await q(`SELECT sum(coins_awarded)::int c, sum(xp_awarded)::int x FROM reward_ledger WHERE user_id='${S}' AND active`))[0];
  ok('odatlardan kuniga ko\'pi bilan 60 tanga, XP to\'liq', led.c === 60 && led.x === 150, JSON.stringify(led));

  // --- 4. Reyting: arxiv odatlari sanalmaydi ---
  const doneOf = async (u) => (await q(`SELECT completed_count FROM _leaderboard_rows('daily') WHERE id='${u}'`))[0]?.completed_count;
  const before = await doneOf(S);
  await as(S, `UPDATE habits SET is_active = false WHERE id IN ('${hid(100)}', '${hid(101)}')`);
  ok('arxivga qo\'yilgan odat belgilari reytingdan chiqdi', (await doneOf(S)) === before - 2, `${before} -> ${await doneOf(S)}`);

  // --- 5. Pullik avatar rangi ---
  const SUNSET = 'linear-gradient(135deg, #FB923C 0%, #EC4899 50%, #A855F7 100%)';
  ok('sotib olinmagan rang — avatar_color_locked', /avatar_color_locked/.test(await err(G, `UPDATE profiles SET avatar_color='${SUNSET}' WHERE id='${G}'`)));
  await q(`INSERT INTO coin_purchases (user_id, item_id) VALUES ('${G}', 'avatar_color_sunset')`);
  ok('sotib olingandan keyin — ruxsat', (await err(G, `UPDATE profiles SET avatar_color='${SUNSET}' WHERE id='${G}'`)) === '');
  ok('bepul rang — ruxsat', (await err(U, `UPDATE profiles SET avatar_color='linear-gradient(135deg, #4ADE80 0%, #22C55E 100%)' WHERE id='${U}'`)) === '');

  // --- 6. Guruh haftalik sovrini: funksiya to'g'ri yuklanadi ---
  ok("settle_group_week a'zo bo'lmaganga — xato", /a'zosi emassiz/.test(await err(U, `SELECT * FROM settle_group_week('${id(999)}')`)));

  done();
});
