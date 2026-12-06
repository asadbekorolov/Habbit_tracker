// 064: guruhlar xavfsizligi — qo'shilish/yaratish RPC, faqat a'zolar ko'radi,
// o'tmish sanaga belgi yo'q, rad etilsa mukofot qaytadi, o'chirish = arxiv.
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("064: guruhlar — RLS, RPC va mukofotlar", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const A = id(1), B = id(2), C = id(3), D = id(4), OWN = id(31);

  await db.exec(`INSERT INTO profiles (id, username, display_name) VALUES
      ('${A}','ali','Ali'), ('${B}','bek','Bek'), ('${C}','cho','Cho'), ('${D}','dil','Dil');
    INSERT INTO habits (id, user_id, name, type, created_at) VALUES ('${OWN}','${C}','Kitob o''qish','positive', now() - interval '30 days');
    -- "Hammasini bajarish" kunlik topshirig'i (+10) ishga tushmasin
    INSERT INTO habits (user_id, name, type) VALUES ('${A}','Suv','positive'), ('${B}','Suv','positive');`);
  // 047 dan 064 gacha (064 — ikki marta: idempotent)
  // 068 dan keyin 064 ni qayta yurgizish eski funksiya nusxalarini qaytaradi — shuning uchun faqat 064 gacha
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47 && Number(f.slice(0, 3)) <= 64)) await db.exec(readMigration(f));
  await db.exec(readMigration('064'));

  const { as, err, q } = roles(db);
  const coins = async (u) => (await q(`SELECT coins FROM profiles WHERE id = '${u}'`))[0].coins;

  // Yaratish va qo'shilish
  const g = (await as(A, `SELECT * FROM create_group('Test guruh')`))[0];
  ok("guruh yaratildi, kod 8 belgi", g?.invite_code?.length === 8);
  ok("yaratuvchi — admin a'zo", (await q(`SELECT role FROM group_members WHERE group_id='${g.id}' AND user_id='${A}'`))[0]?.role === 'admin');
  ok("begona guruh va kodni ko'rmaydi", (await as(B, `SELECT count(*)::int n FROM groups`))[0].n === 0);
  ok("o'zini admin qilib yozib bo'lmaydi", (await err(B, `INSERT INTO group_members (group_id, user_id, role) VALUES ('${g.id}','${B}','admin')`)).includes('permission denied'));
  ok("groups ga to'g'ridan-to'g'ri INSERT yopiq", (await err(B, `INSERT INTO groups (name, admin_id, invite_code) VALUES ('x','${B}','ZZZ')`)).includes('permission denied'));
  await as(B, `SELECT * FROM join_group('${g.invite_code.toLowerCase()}')`);
  ok("kod bilan qo'shilish — rol member", (await q(`SELECT role FROM group_members WHERE group_id='${g.id}' AND user_id='${B}'`))[0]?.role === 'member');
  ok("qayta qo'shilish — already_member", (await err(B, `SELECT * FROM join_group('${g.invite_code}')`)).includes('already_member'));
  ok("noto'g'ri kod — group_not_found", (await err(D, `SELECT * FROM join_group('NOPE1234')`)).includes('group_not_found'));

  // Guruh odati: a'zoning o'z odatiga tegilmaydi
  const gh = (await as(A, `SELECT * FROM create_group_habit('${g.id}', 'Kitob o''qish', 'BookOpen', 'positive', 1, '')`))[0];
  await as(C, `SELECT * FROM join_group('${g.invite_code}')`);
  const links = await q(`SELECT user_id, created_by_group, habit_id FROM group_habit_links WHERE group_habit_id='${gh.id}'`);
  ok("3 a'zoga bog'landi", links.length === 3);
  ok("C ning eski odati bog'landi (created_by_group=false)", links.some((l) => l.user_id === C && l.habit_id === OWN && l.created_by_group === false));
  ok("B uchun yangi nusxa (created_by_group=true)", links.some((l) => l.user_id === B && l.created_by_group === true));

  // Belgilash
  ok("o'tmish sana — date_locked", (await err(B, `SELECT * FROM log_group_habit('${gh.id}','${g.id}','2025-01-01',true,1,null)`)).includes('date_locked'));
  ok("loglarga to'g'ridan-to'g'ri INSERT yopiq", (await err(B, `INSERT INTO group_habit_logs (group_habit_id, group_id, user_id, log_date, approval_status) VALUES ('${gh.id}','${g.id}','${B}', tashkent_today(), 'approved')`)).includes('permission denied'));
  ok("a'zo bo'lmagan belgilay olmaydi", (await err(D, `SELECT * FROM log_group_habit('${gh.id}','${g.id}', tashkent_today(), true, 1, null)`)) !== '');
  const lb = (await as(B, `SELECT * FROM log_group_habit('${gh.id}','${g.id}', tashkent_today(), true, 3, 'izoh')`))[0];
  ok("a'zo logi — pending", lb.approval_status === 'pending');
  ok("loglarni to'g'ridan-to'g'ri UPDATE yopiq", (await err(B, `UPDATE group_habit_logs SET reps = 99 WHERE id = '${lb.id}'`)).includes('permission denied'));

  // Tasdiq / rad
  ok("oddiy a'zo tasdiqlay olmaydi", (await err(B, `SELECT approve_group_log('${lb.id}')`)) !== '');
  await as(A, `SELECT approve_group_log('${lb.id}')`);
  ok("tasdiq — +1 tanga", (await coins(B)) === 1);
  await as(A, `SELECT approve_group_log('${lb.id}')`);
  ok("qayta tasdiq — tanga takrorlanmaydi", (await coins(B)) === 1);
  await as(A, `SELECT reject_group_log('${lb.id}', 'sabab')`);
  ok("rad — tanga qaytarildi", (await coins(B)) === 0);
  ok("rad — shaxsiy belgi olib tashlandi", (await q(`SELECT count(*)::int n FROM habit_logs WHERE user_id='${B}'`))[0].n === 0);

  // Migratsiyagacha yozilgan o'tmish sanali log tasdiqlansa — mukofot yo'q
  await db.exec(`INSERT INTO group_habit_logs (group_habit_id, group_id, user_id, log_date, completed, reps, approval_status)
    VALUES ('${gh.id}','${g.id}','${B}','2025-01-01',true,1,'pending')`);
  const old = (await q(`SELECT id FROM group_habit_logs WHERE log_date = '2025-01-01'`))[0].id;
  await as(A, `SELECT approve_group_log('${old}')`);
  ok("eski o'tmish sanali log — mukofot yo'q", (await coins(B)) === 0);

  // Sardor logi — avtomatik tasdiq
  const la = (await as(A, `SELECT * FROM log_group_habit('${gh.id}','${g.id}', tashkent_today(), true, 1, null)`))[0];
  ok("sardor logi — auto", la.approval_status === 'auto');
  ok("sardor — +1 tanga", (await coins(A)) === 1);

  // Ko'rish huquqi
  ok("begona loglarni ko'rmaydi", (await as(D, `SELECT count(*)::int n FROM group_habit_logs`))[0].n === 0);
  ok("a'zo loglarni ko'radi", (await as(B, `SELECT count(*)::int n FROM group_habit_logs`))[0].n >= 2);
  ok("begona a'zolar ro'yxatini ko'rmaydi", (await as(D, `SELECT count(*)::int n FROM group_members`))[0].n === 0);
  ok("begona haftalik hisobni chaqira olmaydi", (await err(D, `SELECT * FROM settle_group_week('${g.id}')`)) !== '');
  ok("a'zo haftalik hisobni chaqira oladi", (await err(B, `SELECT * FROM settle_group_week('${g.id}')`)) === '');
  ok("anon create_group chaqira olmaydi", (await q(`SELECT has_function_privilege('anon','public.create_group(text)','execute') p`))[0].p === false);

  // O'chirish = arxiv
  ok("oddiy a'zo odatni o'chira olmaydi", (await err(B, `SELECT delete_group_habit('${gh.id}')`)) !== '');
  await as(A, `SELECT delete_group_habit('${gh.id}')`);
  ok("odat arxivda", (await q(`SELECT archived_at IS NOT NULL a FROM group_habits WHERE id='${gh.id}'`))[0].a === true);
  ok("tarix (loglar) saqlandi", (await q(`SELECT count(*)::int n FROM group_habit_logs WHERE group_habit_id='${gh.id}'`))[0].n >= 2);
  ok("a'zoning o'z odati faol qoldi", (await q(`SELECT is_active FROM habits WHERE id='${OWN}'`))[0].is_active === true);
  ok("guruh nusxasi o'chdi", (await q(`SELECT h.is_active FROM habits h JOIN group_habit_links l ON l.habit_id = h.id WHERE l.user_id='${B}'`))[0].is_active === false);
  ok("arxivdagi odatga belgi yo'q", (await err(B, `SELECT * FROM log_group_habit('${gh.id}','${g.id}', tashkent_today(), true, 1, null)`)).includes('habit_not_found'));

  // Boshqa guruh odatini o'z guruhi orqali belgilab bo'lmaydi
  const gd = (await as(D, `SELECT * FROM create_group('D guruh')`))[0];
  const ghd = (await as(D, `SELECT * FROM create_group_habit('${gd.id}', 'Yugurish', 'Activity', 'positive', 1, '')`))[0];
  ok("begona guruh odati — habit_not_found", (await err(B, `SELECT * FROM log_group_habit('${ghd.id}','${g.id}', tashkent_today(), true, 1, null)`)).includes('habit_not_found'));

  done();
});
