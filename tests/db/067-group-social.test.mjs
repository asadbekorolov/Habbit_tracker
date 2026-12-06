// 067: e'lon, reyting ko'rinishi, reaksiyalar, turtki, rad etilganda xabar.
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("067: guruh ichidagi aloqa", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const OWNER = id(1), CO = id(2), A = id(3), B = id(4), OUT = id(5);

  await db.exec(`INSERT INTO profiles (id, username, display_name) VALUES
      ('${OWNER}','own','Sardor'), ('${CO}','co',null), ('${A}','ali','Ali'), ('${B}','vali',null), ('${OUT}','out',null);`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('067')); // idempotent

  const { as, err, q } = roles(db);
  const g = (await as(OWNER, `SELECT * FROM create_group('Kitobxonlar')`))[0];
  for (const u of [CO, A, B]) await as(u, `SELECT * FROM join_group('${g.invite_code}')`);
  await db.exec(`UPDATE group_members SET role = 'admin' WHERE group_id = '${g.id}' AND user_id = '${CO}'`);
  const gh = (await as(OWNER, `SELECT * FROM create_group_habit('${g.id}', 'Kitob o''qish', 'BookOpen', 'positive', 1, '')`))[0];
  const notifs = async (uid, type) => q(`SELECT * FROM notifications WHERE user_id='${uid}' AND type='${type}'`);

  // --- E'lon ---
  ok("oddiy a'zo e'lon qila olmaydi", (await err(A, `SELECT * FROM set_group_announcement('${g.id}', 'Salom')`)).includes('not_group_admin'));
  ok("501 belgi — announcement_too_long", (await err(OWNER, `SELECT * FROM set_group_announcement('${g.id}', '${'a'.repeat(501)}')`)).includes('announcement_too_long'));
  const ann = (await as(CO, `SELECT * FROM set_group_announcement('${g.id}', '  Ertaga musobaqa  ')`))[0];
  ok("co-admin e'lon qiladi (qirqiladi)", ann.announcement === 'Ertaga musobaqa' && ann.announcement_at !== null);
  ok("a'zolarga xabar ketdi", (await notifs(A, 'group_announcement')).length === 1 && (await notifs(OWNER, 'group_announcement')).length === 1);
  ok("e'lon qilganga xabar yo'q", (await notifs(CO, 'group_announcement')).length === 0);
  const n1 = (await notifs(A, 'group_announcement'))[0];
  ok("xabar: guruh nomi, matn, havola", n1.title === 'Kitobxonlar' && n1.body === 'Ertaga musobaqa' && n1.link === `groups/${g.id}`);
  await as(CO, `SELECT * FROM set_group_announcement('${g.id}', 'Ertaga musobaqa!')`);
  ok("10 daqiqa ichida tahrir — qayta xabar yo'q", (await notifs(A, 'group_announcement')).length === 1);
  const cleared = (await as(OWNER, `SELECT * FROM set_group_announcement('${g.id}', '   ')`))[0];
  ok("bo'sh — e'lon o'chadi", cleared.announcement === null && cleared.announcement_at === null);

  // --- Reyting ko'rinishi ---
  ok("standart — full", (await q(`SELECT rating_mode m FROM groups WHERE id='${g.id}'`))[0].m === 'full');
  ok("a'zo o'zgartira olmaydi", (await err(A, `SELECT set_group_rating_mode('${g.id}', 'top3')`)).includes('not_group_admin'));
  ok("noto'g'ri rejim — invalid_mode", (await err(OWNER, `SELECT set_group_rating_mode('${g.id}', 'all')`)).includes('invalid_mode'));
  ok("sardor top3 qiladi", (await err(OWNER, `SELECT set_group_rating_mode('${g.id}', 'top3')`)) === '' &&
    (await q(`SELECT rating_mode m FROM groups WHERE id='${g.id}'`))[0].m === 'top3');
  ok("to'g'ridan-to'g'ri UPDATE yopiq", (await err(OWNER, `UPDATE groups SET rating_mode = 'self' WHERE id = '${g.id}'`)).includes('permission denied'));

  // --- Reaksiyalar ---
  const lo = (await as(OWNER, `SELECT * FROM log_group_habit('${gh.id}','${g.id}', tashkent_today(), true, 1, null)`))[0]; // sardor — auto
  const la = (await as(A, `SELECT * FROM log_group_habit('${gh.id}','${g.id}', tashkent_today(), true, 1, null)`))[0];      // a'zo — pending
  ok("kutilayotgan logga reaksiya yo'q", (await err(B, `SELECT toggle_group_reaction('${la.id}', 'fire')`)).includes('log_not_approved'));
  ok("o'z logiga reaksiya yo'q", (await err(OWNER, `SELECT toggle_group_reaction('${lo.id}', 'fire')`)).includes('cannot_react_own'));
  ok("begona reaksiya qila olmaydi", (await err(OUT, `SELECT toggle_group_reaction('${lo.id}', 'fire')`)).includes('not_group_member'));
  ok("noto'g'ri tur — invalid_reaction", (await err(A, `SELECT toggle_group_reaction('${lo.id}', 'heart')`)).includes('invalid_reaction'));
  ok("A olov qo'yadi", (await as(A, `SELECT toggle_group_reaction('${lo.id}', 'fire') r`))[0].r === true);
  ok("B qarsak qo'yadi", (await as(B, `SELECT toggle_group_reaction('${lo.id}', 'clap') r`))[0].r === true);
  ok("A olovni qaytarib oladi", (await as(A, `SELECT toggle_group_reaction('${lo.id}', 'fire') r`))[0].r === false);
  ok("1 ta reaksiya qoldi", (await q(`SELECT count(*)::int n FROM group_log_reactions WHERE log_id='${lo.id}'`))[0].n === 1);
  ok("a'zo reaksiyalarni ko'radi", (await as(A, `SELECT count(*)::int n FROM group_log_reactions WHERE log_id='${lo.id}'`))[0].n === 1);
  ok("begona ko'rmaydi", (await as(OUT, `SELECT count(*)::int n FROM group_log_reactions`))[0].n === 0);
  ok("to'g'ridan-to'g'ri INSERT yopiq", (await err(A, `INSERT INTO group_log_reactions (log_id, group_id, user_id, kind) VALUES ('${lo.id}','${g.id}','${A}','fire')`)).includes('permission denied'));

  // --- Turtki ---
  ok("o'ziga turtki yo'q", (await err(A, `SELECT nudge_member('${g.id}','${A}')`)).includes('cannot_nudge_self'));
  ok("begona turtki bera olmaydi", (await err(OUT, `SELECT nudge_member('${g.id}','${B}')`)).includes('not_group_member'));
  ok("a'zo bo'lmaganga — not_member", (await err(A, `SELECT nudge_member('${g.id}','${OUT}')`)).includes('not_member'));
  ok("bajarganga (kutilmoqda ham) — already_done", (await err(B, `SELECT nudge_member('${g.id}','${A}')`)).includes('already_done'));
  ok("A Vali'ga turtki beradi", (await err(A, `SELECT nudge_member('${g.id}','${B}')`)) === '');
  ok("ikkinchi marta — already_nudged", (await err(A, `SELECT nudge_member('${g.id}','${B}')`)).includes('already_nudged'));
  ok("boshqa a'zo ham turtki bera oladi", (await err(CO, `SELECT nudge_member('${g.id}','${B}')`)) === '');
  const nn = await notifs(B, 'group_nudge');
  ok("Vali'ga 2 ta xabar, yuboruvchi ismi bilan", nn.length === 2 && nn.some((n) => n.body === 'Ali') && nn.some((n) => n.body === '@co'), JSON.stringify(nn.map((n) => n.body)));
  ok("turtkini yuboruvchi va oluvchi ko'radi", (await as(A, `SELECT count(*)::int n FROM group_nudges`))[0].n === 1 &&
    (await as(B, `SELECT count(*)::int n FROM group_nudges`))[0].n === 2 && (await as(OWNER, `SELECT count(*)::int n FROM group_nudges`))[0].n === 0);

  // --- Rad etilganda xabar ---
  await as(OWNER, `SELECT reject_group_log('${la.id}', 'rasm yo''q')`);
  const rj = await notifs(A, 'group_rejected');
  ok("rad etilganga xabar (odat nomi bilan)", rj.length === 1 && rj[0].body === "Kitob o'qish" && rj[0].title === 'Kitobxonlar');
  ok("rad etilgandan keyin turtki mumkin", (await err(B, `SELECT nudge_member('${g.id}','${A}')`)) === '');
  await as(A, `SELECT * FROM log_group_habit('${gh.id}','${g.id}', tashkent_today(), true, 1, null)`);
  await as(OWNER, `SELECT reject_group_log('${la.id}', null)`);
  ok("qayta rad etilsa — yana xabar", (await notifs(A, 'group_rejected')).length === 2);
  await as(OWNER, `SELECT approve_group_log('${la.id}')`);
  ok("tasdiqlansa — rad xabari yo'q", (await notifs(A, 'group_rejected')).length === 2);

  done();
});
