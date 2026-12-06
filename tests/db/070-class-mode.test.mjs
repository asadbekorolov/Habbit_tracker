// 070: sinf rejimi, hammaga turtki, voyaga yetmaganlar himoyasi.
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("070: ta'lim rejimi", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const T = id(1), CO = id(2), A = id(3), B = id(4), C = id(5), KID = id(6), ADULT = id(7);

  await db.exec(`INSERT INTO profiles (id, username) VALUES ('${T}','t'), ('${CO}','co'), ('${A}','a'), ('${B}','b'), ('${C}','c'), ('${KID}','kid'), ('${ADULT}','adult');`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('070')); // idempotent

  const { as, err, q } = roles(db);
  const g = (await as(T, `SELECT * FROM create_group('9-B')`))[0];
  for (const u of [CO, A, B]) await as(u, `SELECT * FROM join_group('${g.invite_code}')`);
  ok("standart tur — friends", g.kind === 'friends');
  const gh = (await as(T, `SELECT * FROM create_group_habit('${g.id}', 'Kitob', 'BookOpen', 'positive', 1, '')`))[0];
  const active = async (uid, ghId = gh.id) => (await q(`SELECT h.is_active a FROM habits h JOIN group_habit_links l ON l.habit_id = h.id WHERE l.group_habit_id = '${ghId}' AND l.user_id = '${uid}'`))[0]?.a;
  ok("do'stlar guruhida sardor nusxasi faol", (await active(T)) === true);

  // --- Tur ---
  ok("a'zo turini o'zgartira olmaydi", (await err(A, `SELECT * FROM set_group_kind('${g.id}', 'class')`)).includes('not_group_owner'));
  await db.exec(`UPDATE group_members SET role = 'admin' WHERE group_id = '${g.id}' AND user_id = '${CO}'`);
  ok("co-admin ham o'zgartira olmaydi", (await err(CO, `SELECT * FROM set_group_kind('${g.id}', 'class')`)).includes('not_group_owner'));
  ok("noto'g'ri tur — invalid_kind", (await err(T, `SELECT * FROM set_group_kind('${g.id}', 'school')`)).includes('invalid_kind'));
  const cls = (await as(T, `SELECT * FROM set_group_kind('${g.id}', 'class')`))[0];
  ok("sinf: reyting top3 ga tushdi", cls.kind === 'class' && cls.rating_mode === 'top3');
  ok("o'qituvchi nusxasi yashirildi", (await active(T)) === false);
  ok("co-admin nusxasi yashirildi", (await active(CO)) === false);
  ok("o'quvchi nusxasi faol", (await active(A)) === true);

  const gh2 = (await as(T, `SELECT * FROM create_group_habit('${g.id}', 'Sport', 'Dumbbell', 'positive', 1, '')`))[0];
  ok("sinfdagi yangi odat: o'qituvchiga faol emas", (await active(T, gh2.id)) === false && (await active(A, gh2.id)) === true);

  await db.exec(`UPDATE group_members SET role = 'admin' WHERE group_id = '${g.id}' AND user_id = '${A}'`);
  ok("o'quvchi co-admin bo'ldi — yashirildi", (await active(A, gh2.id)) === false);
  await db.exec(`UPDATE group_members SET role = 'member' WHERE group_id = '${g.id}' AND user_id = '${A}'`);
  ok("qayta a'zo — qaytdi", (await active(A, gh2.id)) === true);

  await db.exec(`UPDATE groups SET rating_mode = 'self' WHERE id = '${g.id}'`);
  const back = (await as(T, `SELECT * FROM set_group_kind('${g.id}', 'friends')`))[0];
  ok("do'stlarga qaytdi, reyting o'zgarmadi", back.kind === 'friends' && back.rating_mode === 'self');
  ok("o'qituvchi nusxasi qaytdi", (await active(T)) === true && (await active(T, gh2.id)) === true);
  await as(T, `SELECT * FROM set_group_kind('${g.id}', 'class')`);

  // --- Hammaga turtki ---
  await as(C, `SELECT * FROM join_group('${g.invite_code}')`);
  await db.exec(`INSERT INTO group_habit_logs (group_habit_id, group_id, user_id, log_date, completed, approval_status)
    VALUES ('${gh.id}', '${g.id}', '${B}', tashkent_today(), true, 'pending')`);
  ok("o'quvchi hammaga turtki yubora olmaydi", (await err(A, `SELECT nudge_waiting('${g.id}')`)).includes('not_group_admin'));
  const sent = (await as(T, `SELECT nudge_waiting('${g.id}') n`))[0].n;
  ok("faqat belgilamagan o'quvchilarga (A, C)", sent === 2, String(sent));
  ok("co-admin (o'qituvchi) turtki olmadi", (await q(`SELECT 1 FROM notifications WHERE user_id='${CO}' AND type='group_nudge'`)).length === 0);
  ok("qayta bosish — hech kimga", (await as(T, `SELECT nudge_waiting('${g.id}') n`))[0].n === 0);
  ok("co-admin ham yubora oladi", (await as(CO, `SELECT nudge_waiting('${g.id}') n`))[0].n === 2);

  // --- Voyaga yetmaganlar ---
  await db.exec(`UPDATE profiles SET birth_date = (tashkent_today() - interval '12 years')::date WHERE id = '${KID}'`);
  ok("bola profili yopildi", (await q(`SELECT profile_private p FROM profiles WHERE id='${KID}'`))[0].p === true);
  await db.exec(`UPDATE profiles SET profile_private = false WHERE id = '${KID}'`);
  ok("bola profilni ochib bo'lmaydi", (await q(`SELECT profile_private p FROM profiles WHERE id='${KID}'`))[0].p === true);
  await db.exec(`UPDATE profiles SET birth_year = extract(year FROM tashkent_today())::int - 30 WHERE id = '${ADULT}'`);
  await db.exec(`UPDATE profiles SET profile_private = false WHERE id = '${ADULT}'`);
  ok("kattalar profili ochiq bo'la oladi", (await q(`SELECT profile_private p FROM profiles WHERE id='${ADULT}'`))[0].p === false);

  const tgErr = async (from, to) => {
    try { await db.exec(`INSERT INTO telegram_requests (requester_id, target_id, status) VALUES ('${from}', '${to}', 'pending')`); return ''; }
    catch (e) { return e.message; }
  };
  ok("bolaga Telegram so'rovi — minor_protected", (await tgErr(ADULT, KID)).includes('minor_protected'));
  ok("boladan Telegram so'rovi — minor_protected", (await tgErr(KID, ADULT)).includes('minor_protected'));
  ok("kattalar orasida — mumkin", (await tgErr(ADULT, A)) === '');

  done();
});
