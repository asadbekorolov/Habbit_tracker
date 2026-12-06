// 069: muddatli musobaqa, umumiy jamoa maqsadi, yakun xabarlari.
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("069: musobaqalar", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const OWNER = id(1), CO = id(2), A = id(3), OUT = id(4);

  await db.exec(`INSERT INTO profiles (id, username) VALUES ('${OWNER}','own'), ('${CO}','co'), ('${A}','a'), ('${OUT}','out');`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('069')); // idempotent

  const { as, err, q } = roles(db);
  const g = (await as(OWNER, `SELECT * FROM create_group('Sinf')`))[0];
  for (const u of [CO, A]) await as(u, `SELECT * FROM join_group('${g.invite_code}')`);
  await db.exec(`UPDATE group_members SET role = 'admin' WHERE group_id = '${g.id}' AND user_id = '${CO}'`);
  const gh = (await as(OWNER, `SELECT * FROM create_group_habit('${g.id}', 'Kitob', 'BookOpen', 'positive', 20, 'bet')`))[0];
  const today = (await q(`SELECT tashkent_today()::text d`))[0].d;
  const create = (args) => `SELECT * FROM create_group_challenge(${args})`;
  const notifs = async (uid, type) => q(`SELECT * FROM notifications WHERE user_id='${uid}' AND type='${type}'`);

  // --- Huquq va tekshiruvlar ---
  ok("oddiy a'zo yarata olmaydi", (await err(A, create(`'${g.id}', 'X', 'daily', null, null, tashkent_today(), tashkent_today() + 6`))).includes('not_group_admin'));
  ok("begona — not_group_admin", (await err(OUT, create(`'${g.id}', 'X', 'daily', null, null, tashkent_today(), tashkent_today() + 6`))).includes('not_group_admin'));
  ok("bo'sh nom — invalid_title", (await err(OWNER, create(`'${g.id}', '   ', 'daily', null, null, tashkent_today(), tashkent_today() + 6`))).includes('invalid_title'));
  ok("noto'g'ri tur — invalid_kind", (await err(OWNER, create(`'${g.id}', 'X', 'solo', null, null, tashkent_today(), tashkent_today() + 6`))).includes('invalid_kind'));
  ok("jamoa maqsadi soni yo'q — invalid_target", (await err(OWNER, create(`'${g.id}', 'X', 'team', null, null, tashkent_today(), tashkent_today() + 6`))).includes('invalid_target'));
  ok("o'tgan sana — invalid_dates", (await err(OWNER, create(`'${g.id}', 'X', 'daily', null, null, tashkent_today() - 1, tashkent_today() + 6`))).includes('invalid_dates'));
  ok("91 kun — invalid_dates", (await err(OWNER, create(`'${g.id}', 'X', 'daily', null, null, tashkent_today(), tashkent_today() + 90`))).includes('invalid_dates'));
  ok("begona odat — habit_not_found", (await err(OWNER, create(`'${g.id}', 'X', 'daily', '${id(99)}', null, tashkent_today(), tashkent_today() + 6`))).includes('habit_not_found'));

  const daily = (await as(CO, create(`'${g.id}', '  30 kunlik kitob ', 'daily', '${gh.id}', 50, tashkent_today(), tashkent_today() + 29`)))[0];
  ok("co-admin yaratadi, nom qirqiladi, kunlikda target bo'sh", daily.title === '30 kunlik kitob' && daily.target === null && daily.created_by === CO);
  ok("a'zolarga xabar (yaratuvchiga emas)", (await notifs(A, 'group_challenge')).length === 1 && (await notifs(CO, 'group_challenge')).length === 0);

  const team = (await as(OWNER, create(`'${g.id}', '1000 bet', 'team', '${gh.id}', 50, tashkent_today(), tashkent_today() + 6`)))[0];
  await as(OWNER, create(`'${g.id}', 'Uchinchi', 'daily', null, null, tashkent_today() + 1, tashkent_today() + 7`));
  ok("4-faol — challenge_limit", (await err(OWNER, create(`'${g.id}', 'Ortiqcha', 'daily', null, null, tashkent_today(), tashkent_today() + 3`))).includes('challenge_limit'));

  // RLS: a'zo ko'radi, begona ko'rmaydi, to'g'ridan-to'g'ri yozib bo'lmaydi
  ok("a'zo ro'yxatni ko'radi", (await as(A, `SELECT * FROM group_challenges WHERE group_id='${g.id}'`)).length === 3);
  ok("begona ko'rmaydi", (await as(OUT, `SELECT * FROM group_challenges`)).length === 0);
  ok("to'g'ridan-to'g'ri yozish taqiqlangan", (await err(OWNER, `UPDATE group_challenges SET target = 1 WHERE id='${team.id}'`)) !== '');

  // --- Umumiy maqsad: tasdiqlangan miqdor yig'iladi ---
  const addLog = (uid, reps, status) => db.exec(`INSERT INTO group_habit_logs (group_habit_id, group_id, user_id, log_date, completed, reps, approval_status)
    VALUES ('${gh.id}', '${g.id}', '${uid}', '${today}', true, ${reps}, '${status}')`);
  await addLog(A, 30, 'approved');
  await addLog(CO, 40, 'pending');
  await as(A, `SELECT settle_group_challenges('${g.id}')`);
  ok("kutilayotgani hisoblanmaydi — maqsad hali yo'q", (await q(`SELECT goal_reached_at FROM group_challenges WHERE id='${team.id}'`))[0].goal_reached_at === null);
  await db.exec(`UPDATE group_habit_logs SET approval_status = 'approved' WHERE user_id = '${CO}'`);
  await as(A, `SELECT settle_group_challenges('${g.id}')`);
  await as(OWNER, `SELECT settle_group_challenges('${g.id}')`);
  ok("maqsadga yetildi", (await q(`SELECT goal_reached_at FROM group_challenges WHERE id='${team.id}'`))[0].goal_reached_at !== null);
  ok("maqsad xabari bir marta", (await notifs(A, 'group_challenge_goal')).length === 1);

  // --- Yakun ---
  await db.exec(`UPDATE group_challenges SET start_date = start_date - 10, end_date = tashkent_today() - 1 WHERE id='${daily.id}'`);
  await as(A, `SELECT settle_group_challenges('${g.id}')`);
  await as(CO, `SELECT settle_group_challenges('${g.id}')`);
  ok("yakunlandi", (await q(`SELECT finished_at FROM group_challenges WHERE id='${daily.id}'`))[0].finished_at !== null);
  ok("yakun xabari bir marta", (await notifs(CO, 'group_challenge_done')).length === 1);
  ok("begona settle — not_group_member", (await err(OUT, `SELECT settle_group_challenges('${g.id}')`)).includes('not_group_member'));

  // Tugagani limitdan chiqadi
  ok("tugagandan keyin yangisi sig'adi", (await err(OWNER, create(`'${g.id}', 'Yangi', 'daily', null, null, tashkent_today(), tashkent_today()`))) === '');

  // --- O'chirish ---
  ok("a'zo o'chira olmaydi", (await err(A, `SELECT delete_group_challenge('${team.id}')`)).includes('not_group_admin'));
  ok("sardor o'chiradi", (await err(OWNER, `SELECT delete_group_challenge('${team.id}')`)) === '');
  ok("yo'q — challenge_not_found", (await err(OWNER, `SELECT delete_group_challenge('${team.id}')`)).includes('challenge_not_found'));

  done();
});
