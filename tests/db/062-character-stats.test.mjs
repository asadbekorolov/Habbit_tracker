// 062: personaj kuchlari (odatlardan), kiyim bonuslari, soatlik skillar
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrate, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test('062: kuchlar, skillar va himoyalar', async () => {
  const db = await createDb();
  const { ok, done } = checker();
  const A = id(1), B = id(2), BAN = id(3);
  const H_RUN = id(11), H_GYM = id(12), H_READ = id(13), H_SLEEP = id(14), H_NEG = id(15);

  await migrate(db, ['047', '060']);
  await db.exec(`INSERT INTO profiles (id, username, display_name, coins, current_level) VALUES
      ('${A}','ali','Ali',430,4), ('${B}','bek','Bek',10,1), ('${BAN}','ban','Ban',500,1);
    UPDATE profiles SET is_banned = true WHERE id = '${BAN}';
    INSERT INTO habits (id, user_id, name, type) VALUES
      ('${H_RUN}','${A}','Ertalab yugurish','positive'), ('${H_GYM}','${A}','Sport zal','positive'),
      ('${H_READ}','${A}','Kitob o''qish','positive'), ('${H_SLEEP}','${A}','Erta uxlash','positive'),
      ('${H_NEG}','${A}','Chekmaslik','negative');`);
  // 9 ta yugurish, 4 ta sport, 1 ta o'qish (bugundan orqaga); 40 kun oldingi — hisobga olinmaydi
  await db.exec(`
    INSERT INTO habit_logs (habit_id, user_id, log_date, completed)
      SELECT '${H_RUN}', '${A}', (now() AT TIME ZONE 'Asia/Tashkent')::date - g, true FROM generate_series(0, 8) g;
    INSERT INTO habit_logs (habit_id, user_id, log_date, completed)
      SELECT '${H_GYM}', '${A}', (now() AT TIME ZONE 'Asia/Tashkent')::date - g, true FROM generate_series(0, 3) g;
    INSERT INTO habit_logs (habit_id, user_id, log_date, completed) VALUES
      ('${H_READ}', '${A}', (now() AT TIME ZONE 'Asia/Tashkent')::date, true),
      ('${H_READ}', '${A}', (now() AT TIME ZONE 'Asia/Tashkent')::date - 1, false),
      ('${H_SLEEP}', '${A}', (now() AT TIME ZONE 'Asia/Tashkent')::date - 40, true);`);
  await migrate(db, ['062', '062']); // ikki marta: idempotent

  const { as, err, q } = roles(db);

  // Odat turi
  const kinds = (await q(`SELECT _habit_stat_kind('Ertalab yugurish','positive') a, _habit_stat_kind('Sport zal','positive') b,
      _habit_stat_kind('Kitob o''qish','positive') c, _habit_stat_kind('Erta uxlash','positive') d, _habit_stat_kind('Chekmaslik','negative') e,
      _habit_stat_kind('Erta turish','positive') f, _habit_stat_kind('Suv ichish','positive') g`))[0];
  ok("odat turlari", JSON.stringify(kinds) === JSON.stringify({ a: 'speed', b: 'strength', c: 'will', d: 'stamina', e: 'will', f: 'speed', g: 'stamina' }), JSON.stringify(kinds));

  // Asosiy kuch: 10 + floor(4/2)=2 + floor(4*sqrt(n))
  const s = (await as(A, `SELECT get_character_stats() s`))[0].s;
  ok("tezlik: 9 yugurish -> 10+2+12 = 24", s.base.speed === 24, JSON.stringify(s.base));
  ok("kuch: 4 sport -> 10+2+8 = 20", s.base.strength === 20);
  ok("iroda: 1 o'qish -> 10+2+4 = 16 (bajarilmagan hisoblanmaydi)", s.base.will === 16);
  ok("chidamlilik: 40 kun oldingi hisoblanmaydi -> 12", s.base.stamina === 12);
  ok("jami kuch = yig'indi", s.power === 24 + 20 + 16 + 12 && s.level === 4, String(s.power));

  // Kiyim bonusi (faqat kiyilgani)
  await as(A, `SELECT purchase_wearable('shoes_neon')`);
  const s2 = (await as(A, `SELECT get_character_stats() s`))[0].s;
  ok("neon krossovka +3 tezlik", s2.equipment.speed === 3 && s2.total.speed === 27, JSON.stringify(s2.equipment));
  await as(A, `SELECT equip_wearable('shoes', NULL)`);
  ok("yechilsa bonus yo'q", (await as(A, `SELECT get_character_stats() s`))[0].s.total.speed === 24);

  // Skill sotib olish (A: 430 - 350 = 80 tanga qolgan)
  const r1 = (await as(A, `SELECT purchase_skill('skill_strength_pro') r`))[0].r;
  ok("Kuch +10, 1 soat, 80 tanga", r1.coins === 0 && r1.stats.total.strength === 30 && r1.stats.skill_bonus.strength === 10, JSON.stringify(r1).slice(0, 200));
  const hours = (await q(`SELECT round(extract(epoch FROM expires_at - started_at) / 3600)::int h FROM user_skills WHERE user_id = '${A}'`))[0].h;
  ok("muddat 1 soat", hours === 1);
  ok("tanga yetmasa", (await err(A, `SELECT purchase_skill('skill_speed_1h')`)).includes('insufficient_coins'));
  await db.exec(`UPDATE profiles SET coins = 500 WHERE id = '${A}'`);
  ok("bitta kuchga 15 dan ortiq bonus yo'q", (await err(A, `SELECT purchase_skill('skill_strength_pro')`)).includes('skill_cap'));
  const r2 = (await as(A, `SELECT purchase_skill('skill_strength_1h') r`))[0].r;
  ok("+5 qo'shiladi (jami 15)", r2.stats.skill_bonus.strength === 15);
  ok("noma'lum skill", (await err(A, `SELECT purchase_skill('frame_gold')`)).includes('unknown_item'));
  ok("bloklangan foydalanuvchi", (await err(BAN, `SELECT purchase_skill('skill_will_1h')`)).includes('banned'));

  // Muddati o'tgan skill hisoblanmaydi
  await db.exec(`UPDATE user_skills SET expires_at = now() - interval '1 minute' WHERE user_id = '${A}' AND skill_id = 'skill_strength_pro'`);
  const s3 = (await as(A, `SELECT get_character_stats() s`))[0].s;
  ok("muddati o'tgani tushib qoladi", s3.skill_bonus.strength === 5 && s3.skills.length === 1, JSON.stringify(s3.skills));

  // Himoyalar
  ok("B A'ning skillarini ko'rmaydi", (await as(B, `SELECT count(*)::int n FROM user_skills`))[0].n === 0);
  ok("user_skills ga yozib bo'lmaydi", (await err(B, `INSERT INTO user_skills (user_id, skill_id, stat, bonus, price_paid, expires_at) VALUES ('${B}','skill_will_pro','will',10,0, now() + interval '9 hours')`)).includes('permission denied'));
  ok("muddatni uzaytirib bo'lmaydi", (await err(A, `UPDATE user_skills SET expires_at = now() + interval '9 days'`)).includes('permission denied'));
  ok("katalog narxini o'zgartirib bo'lmaydi", (await err(A, `UPDATE skill_items SET price = 1`)).includes('permission denied'));
  ok("ichki hisobni boshqaning uchun chaqirib bo'lmaydi", (await err(B, `SELECT _character_stats('${A}')`)).includes('permission denied'));
  ok("anon kuchlarni o'qiy olmaydi", !(await q(`SELECT has_function_privilege('anon','public.get_character_stats()','execute') p`))[0].p);

  done();
});
