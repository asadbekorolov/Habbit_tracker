// 068: tasdiqlash usuli (admin/peer/auto), rasm talabi, hafta kunlari.
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("068: ishonch va isbot", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const OWNER = id(1), A = id(2), B = id(3), C = id(4);

  await db.exec(`INSERT INTO profiles (id, username) VALUES ('${OWNER}','own'), ('${A}','a'), ('${B}','b'), ('${C}','c');`);
  const num = (f) => Number(f.slice(0, 3));
  for (const f of migrationFiles().filter((f) => num(f) >= 47 && num(f) <= 68)) await db.exec(readMigration(f));
  await db.exec(readMigration('068')); // idempotent
  // Keyingilari (071 log_group_habit/create_group_habit'ni kengaytiradi) — tekshiruvlar eng so'nggi holatda
  for (const f of migrationFiles().filter((f) => num(f) > 68)) await db.exec(readMigration(f));

  const { as, err, q } = roles(db);
  const g = (await as(OWNER, `SELECT * FROM create_group('Sinf')`))[0];
  for (const u of [A, B]) await as(u, `SELECT * FROM join_group('${g.invite_code}')`);
  const dow = (await q(`SELECT extract(isodow FROM tashkent_today())::int d`))[0].d;
  const other = dow === 7 ? 1 : dow + 1;
  const log = (uid, ghId, path = 'null') => `SELECT * FROM log_group_habit('${ghId}','${g.id}', tashkent_today(), true, 1, null, ${path})`;

  // --- Yaratish: eski chaqiruv (6 parametr) ham ishlaydi ---
  const legacy = (await as(OWNER, `SELECT * FROM create_group_habit(p_group_id => '${g.id}', p_name => 'Eski', p_emoji => 'Star', p_type => 'positive', p_target_value => 1, p_unit => '')`))[0];
  ok("eski chaqiruv: standart qiymatlar", legacy.approval_mode === 'admin' && legacy.require_photo === false && legacy.days_of_week.length === 7);
  ok("noto'g'ri usul — invalid_mode", (await err(OWNER, `SELECT * FROM create_group_habit('${g.id}', 'X', 'Star', 'positive', 1, '', 'teacher', false, null)`)).includes('invalid_mode'));

  const peer = (await as(OWNER, `SELECT * FROM create_group_habit('${g.id}', 'Kitob', 'BookOpen', 'positive', 1, '', 'peer', false, ARRAY[7,1,1,9])`))[0];
  ok("kunlar normallashtirildi", JSON.stringify(peer.days_of_week) === '[1,7]', JSON.stringify(peer.days_of_week));
  const auto = (await as(OWNER, `SELECT * FROM create_group_habit('${g.id}', 'Suv', 'Droplet', 'positive', 1, '', 'auto', false, null)`))[0];
  const photo = (await as(OWNER, `SELECT * FROM create_group_habit('${g.id}', 'Sport', 'Dumbbell', 'positive', 1, '', 'admin', true, null)`))[0];
  const offDay = (await as(OWNER, `SELECT * FROM create_group_habit('${g.id}', 'Dam', 'Moon', 'positive', 1, '', 'auto', false, ARRAY[${other}])`))[0];
  ok("a'zoning shaxsiy nusxasi kunlarni oladi", (await q(`SELECT h.days_of_week d FROM habits h JOIN group_habit_links l ON l.habit_id = h.id WHERE l.group_habit_id = '${offDay.id}' AND l.user_id = '${A}'`))[0].d.join() === String(other));

  // Yangi a'zo — nusxa kunlar bilan
  await as(C, `SELECT * FROM join_group('${g.invite_code}')`);
  ok("yangi a'zo nusxasi ham kunlar bilan", (await q(`SELECT h.days_of_week d FROM habits h JOIN group_habit_links l ON l.habit_id = h.id WHERE l.group_habit_id = '${offDay.id}' AND l.user_id = '${C}'`))[0].d.join() === String(other));

  // --- Tahrir: eski chaqiruv sozlamalarni o'chirib yubormaydi ---
  await as(OWNER, `SELECT * FROM update_group_habit(p_habit_id => '${photo.id}', p_name => 'Sport', p_emoji => 'Dumbbell', p_type => 'positive', p_target_value => 1, p_unit => '')`);
  ok("eski tahrir: rasm talabi saqlanadi", (await q(`SELECT require_photo r FROM group_habits WHERE id='${photo.id}'`))[0].r === true);
  await as(OWNER, `SELECT * FROM update_group_habit('${offDay.id}', 'Dam', 'Moon', 'positive', 1, '', null, null, ARRAY[${dow}])`);
  ok("tahrir: kunlar nusxalarga ham o'tadi", (await q(`SELECT h.days_of_week d FROM habits h JOIN group_habit_links l ON l.habit_id = h.id WHERE l.group_habit_id = '${offDay.id}' AND l.user_id = '${A}'`))[0].d.join() === String(dow));
  await as(OWNER, `SELECT * FROM update_group_habit('${offDay.id}', 'Dam', 'Moon', 'positive', 1, '', null, null, ARRAY[${other}])`);

  // --- Kunlar ---
  ok("rejada yo'q kun — not_scheduled", (await err(A, log(A, offDay.id))).includes('not_scheduled'));

  // --- auto ---
  const la = (await as(A, log(A, auto.id)))[0];
  ok("auto odat — a'zo logi darhol hisoblanadi", la.approval_status === 'auto');

  // --- rasm ---
  ok("rasmsiz — photo_required", (await err(A, log(A, photo.id))).includes('photo_required'));
  ok("begona papka — invalid_proof", (await err(A, log(A, photo.id, `'${g.id}/${B}/x.jpg'`))).includes('invalid_proof'));
  ok("'..' — invalid_proof", (await err(A, log(A, photo.id, `'${g.id}/${A}/../x.jpg'`))).includes('invalid_proof'));
  const lp = (await as(A, log(A, photo.id, `'${g.id}/${A}/2026-x.jpg'`)))[0];
  ok("o'z papkasidagi rasm bilan — kutilmoqda", lp.approval_status === 'pending' && lp.proof_path === `${g.id}/${A}/2026-x.jpg`);
  ok("admin odatini a'zo tasdiqlay olmaydi", (await err(B, `SELECT approve_group_log('${lp.id}')`)).includes('not_group_admin'));

  // --- peer ---
  if (peer.days_of_week.includes(dow)) {
    const lpeer = (await as(A, log(A, peer.id)))[0];
    ok("o'zini tasdiqlay olmaydi", (await err(A, `SELECT approve_group_log('${lpeer.id}')`)).includes('cannot_approve_own'));
    ok("boshqa a'zo tasdiqlaydi", (await err(B, `SELECT approve_group_log('${lpeer.id}')`)) === '');
    ok("tasdiqlandi, tasdiqlagan — B", (await q(`SELECT approval_status s, approved_by b FROM group_habit_logs WHERE id='${lpeer.id}'`)).every((r) => r.s === 'approved' && r.b === B));
    ok("qayta tasdiqlash — not_pending", (await err(C, `SELECT approve_group_log('${lpeer.id}')`)).includes('not_pending'));
    ok("a'zo rad eta olmaydi", (await err(B, `SELECT reject_group_log('${lpeer.id}', 'x')`)) !== '');
  }
  // peer kunini bugunga to'g'rilab yana tekshiramiz (kun mos kelmagan bo'lsa ham)
  await as(OWNER, `SELECT * FROM update_group_habit('${peer.id}', 'Kitob', 'BookOpen', 'positive', 1, '', null, null, null)`);
  await db.exec(`UPDATE group_habits SET days_of_week = '{1,2,3,4,5,6,7}' WHERE id = '${peer.id}'`);
  const lb = (await as(B, log(B, peer.id)))[0];
  ok("peer: C tasdiqlaydi", (await err(C, `SELECT approve_group_log('${lb.id}')`)) === '');

  // --- Turtki: bugun hech narsa rejada bo'lmasa ---
  const g2 = (await as(OWNER, `SELECT * FROM create_group('Dam olish')`))[0];
  await as(A, `SELECT * FROM join_group('${g2.invite_code}')`);
  await as(OWNER, `SELECT * FROM create_group_habit('${g2.id}', 'Faqat boshqa kun', 'Moon', 'positive', 1, '', 'admin', false, ARRAY[${other}])`);
  ok("bugun reja yo'q — nothing_today", (await err(OWNER, `SELECT nudge_member('${g2.id}','${A}')`)).includes('nothing_today'));
  ok("reja bor guruhda turtki ishlaydi", (await err(B, `SELECT nudge_member('${g.id}','${C}')`)) === '');

  done();
});
