// 082: shaxsiy odatlar auditi — kunlik mukofot chegarasi, arxiv, vazifalar,
// odatlar maxfiyligi, muzlatish oyi, odatlar soni chegarasi.
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const hid = (n) => `10000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test('082: shaxsiy odatlar auditi', async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const A = id(1), B = id(2), C = id(3);

  await db.exec(`INSERT INTO profiles (id, username, full_name) VALUES ('${A}','a','A'), ('${B}','b','B'), ('${C}','c','C');
    CREATE TABLE IF NOT EXISTS followers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), follower_id uuid, following_id uuid,
      created_at timestamptz DEFAULT now(), UNIQUE (follower_id, following_id));`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('082')); // idempotent

  const { as, err, q } = roles(db);
  const D = (await q(`SELECT tashkent_today()::text d`))[0].d;
  const dow = Number((await q(`SELECT extract(isodow FROM tashkent_today())::int d`))[0].d);
  const bal = async (u) => (await q(`SELECT coins, score, total_xp FROM profiles WHERE id='${u}'`))[0];
  const toggle = (u, h, s, d = D) => as(u, `SELECT toggle_habit_atomic('${h}', '${d}', '${s}') r`);

  // --- 1. Kunlik mukofot chegarasi (20 ta) ---
  const vals = Array.from({ length: 25 }, (_, i) => `('${hid(i + 1)}', '${A}', 'h${i}', 'negative')`).join(',');
  await q(`INSERT INTO habits (id, user_id, name, type) VALUES ${vals}`);
  const b0 = await bal(A);
  for (let i = 1; i <= 25; i++) await toggle(A, hid(i), 'done');
  const b1 = await bal(A);
  const logs = (await q(`SELECT count(*)::int n FROM habit_logs WHERE user_id='${A}' AND completed`))[0].n;
  ok('25 belgi ham yozildi', logs === 25, String(logs));
  // 20 ta * 10 tanga + vazifalar (q_complete_3 5 + q_complete_all 10 + q_negative_win 5)
  ok('faqat 20 ta belgi mukofotlandi', b1.coins - b0.coins === 200 + 20, JSON.stringify([b0, b1]));
  ok('XP ham 20 ta', b1.total_xp - b0.total_xp === 20 * 15, JSON.stringify(b1));
  // Bittasini olib tashlab qayta qo'yish — chegara ichida qayta to'lanadi, oshmaydi
  await toggle(A, hid(1), 'neutral');
  await toggle(A, hid(21), 'neutral');
  await toggle(A, hid(21), 'done');
  const b2 = await bal(A);
  ok("bo'shagan o'ringa keyingi belgi mukofotlanadi", b2.total_xp === b1.total_xp, JSON.stringify([b1, b2]));

  // --- 2. Arxivdagi odat ---
  await as(A, `UPDATE habits SET is_active = false WHERE id IN ('${hid(2)}', '${hid(3)}')`);
  ok("arxivdagi odatga 'done' — habit_archived", /habit_archived/.test(await err(A, `SELECT toggle_habit_atomic('${hid(3)}', '${D}', 'done')`)));
  const cBefore = (await bal(A)).coins;
  const rn = await err(A, `SELECT toggle_habit_atomic('${hid(2)}', '${D}', 'neutral')`);
  ok("arxivdagi odatni olib tashlash mumkin (mukofot qaytadi)", rn === '' && (await bal(A)).coins < cBefore, rn);
  const r3 = await err(A, `SELECT toggle_habit_atomic('${hid(1)}', '${D}', 'done')`);
  ok('faol odat ishlaydi', r3 === '', r3);

  // --- 3. Kunlik vazifalar: hafta kuni va arxiv ---
  const offDay = dow === 1 ? 2 : 1;
  await q(`INSERT INTO habits (id, user_id, name, type, days_of_week) VALUES
    ('${hid(101)}', '${B}', 'p1', 'positive', '{1,2,3,4,5,6,7}'),
    ('${hid(102)}', '${B}', 'p2', 'positive', '{${offDay}}')`);
  await toggle(B, hid(101), 'done');
  const claims = async (u) => (await q(`SELECT quest_id FROM daily_quest_claims WHERE user_id='${u}' AND quest_date='${D}' ORDER BY 1`)).map((r) => r.quest_id);
  ok("'hammasi' faqat bugungi rejadagi odatlar bo'yicha", (await claims(B)).includes('q_complete_all'), JSON.stringify(await claims(B)));
  // Arxivga qo'yib, faqat bitta qolganini bajarib 'hammasi'ni olish — arxivdagi belgi hisoblanmaydi
  await q(`INSERT INTO habits (id, user_id, name, type) VALUES ('${hid(201)}', '${C}', 'x', 'positive'), ('${hid(202)}', '${C}', 'y', 'positive'), ('${hid(203)}', '${C}', 'z', 'positive')`);
  await toggle(C, hid(201), 'done'); await toggle(C, hid(202), 'done'); await toggle(C, hid(203), 'done');
  ok('3 ta bajarildi — q_complete_3', (await claims(C)).includes('q_complete_3'));
  await as(C, `UPDATE habits SET is_active = false WHERE id IN ('${hid(202)}', '${hid(203)}')`);
  await toggle(C, hid(201), 'neutral'); await toggle(C, hid(201), 'done');
  ok("arxivdagi belgilar 'uchta' vazifasiga hisoblanmaydi", !(await claims(C)).includes('q_complete_3'), JSON.stringify(await claims(C)));

  // --- 4. Odatlar maxfiyligi ---
  const seen = async (viewer, owner) => (await as(viewer, `SELECT count(*)::int n FROM habits WHERE user_id='${owner}'`))[0].n;
  ok('begona odatlarni ko\'rmaydi', (await seen(B, A)) === 0);
  ok("o'zinikini ko'radi", (await seen(B, B)) === 2);
  await q(`INSERT INTO followers (follower_id, following_id) VALUES ('${B}', '${C}')`);
  ok("obunachi ko'radi", (await seen(B, C)) === 3);
  await q(`UPDATE profiles SET profile_private = true WHERE id='${C}'`);
  ok("yopiq profil — obunachi ham ko'rmaydi", (await seen(B, C)) === 0);
  ok("mijoz odatni butunlay o'chira olmaydi", (await err(A, `DELETE FROM habits WHERE id='${hid(4)}'`)) !== '');

  // --- 5. Odatlar soni chegarasi (50 faol) ---
  const many = Array.from({ length: 50 }, (_, i) => `('${C}', 'm${i}', 'positive')`).join(',');
  await q(`INSERT INTO habits (user_id, name, type) VALUES ${many}`); // superuser — chegaradan tashqari
  ok("mijoz 51-odatni qo'sha olmaydi", /habit_limit/.test(await err(C, `INSERT INTO habits (user_id, name, type) VALUES ('${C}', 'ortiq', 'positive')`)));
  ok("arxivdagini qaytarish ham chegarada", /habit_limit/.test(await err(C, `UPDATE habits SET is_active = true WHERE id='${hid(202)}'`)));
  const a51 = await err(A, `INSERT INTO habits (user_id, name, type) VALUES ('${A}', 'yangi', 'positive')`);
  ok("chegaradan pastda qo'shish ishlaydi", a51 === '', a51);

  // --- 6. Muzlatish: oy limiti sana oyi bo'yicha ---
  await q(`INSERT INTO streak_freezes (user_id, freeze_date) VALUES ('${B}', date_trunc('month', tashkent_today())::date - 3), ('${B}', date_trunc('month', tashkent_today())::date - 2)`);
  const fr = await err(B, `SELECT use_streak_freeze('${D}')`);
  ok("o'tgan oy limiti bu oyga ta'sir qilmaydi", fr === '', fr);
  ok("ikkinchi marta — already_frozen", /already_frozen/.test(await err(B, `SELECT use_streak_freeze('${D}')`)));
  ok("ertangi kun — date_not_allowed", /date_not_allowed/.test(await err(B, `SELECT use_streak_freeze(('${D}'::date + 1))`)));

  done();
});
