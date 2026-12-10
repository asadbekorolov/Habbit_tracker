// 071: ishonch bali, tasodifiy tekshiruv, taymer va Health Connect.
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test('071: avtomatik tekshiruv', async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const S = id(1), A = id(2), B = id(3), X = id(4);

  await db.exec(`INSERT INTO profiles (id, username) VALUES ('${S}','s'), ('${A}','a'), ('${B}','b'), ('${X}','x');`);
  // 074 funksiya imzolarini o'zgartiradi — 071 ni qayta ishga tushirish undan oldin
  const num = (f) => Number(f.slice(0, 3));
  for (const f of migrationFiles().filter((f) => num(f) >= 47 && num(f) <= 71)) await db.exec(readMigration(f));
  await db.exec(readMigration('071')); // idempotent
  for (const f of migrationFiles().filter((f) => num(f) > 71)) await db.exec(readMigration(f));

  const { as, err, q } = roles(db);
  const g = (await as(S, `SELECT * FROM create_group('Kitobxonlar')`))[0];
  for (const u of [A, B]) await as(u, `SELECT * FROM join_group('${g.invite_code}')`);
  const today = (await q(`SELECT tashkent_today()::text d`))[0].d;
  const everyDay = `'{1,2,3,4,5,6,7}'`;

  // --- Odat: tekshiruv turi ---
  const mk = (name, target, check, extra = '') =>
    as(S, `SELECT * FROM create_group_habit('${g.id}', '${name}', 'BookOpen', 'positive', ${target}, '', 'admin', false, ${everyDay}, ${check}${extra})`);
  ok("a'zo odat qo'sha olmaydi", (await err(A, `SELECT * FROM create_group_habit('${g.id}', 'x', 'B', 'positive', 20, '', NULL, NULL, NULL, 'timer')`)).length > 0);
  ok("taymer 300 daqiqa — invalid_auto_check", (await err(S, `SELECT * FROM create_group_habit('${g.id}', 'x', 'B', 'positive', 300, '', NULL, NULL, NULL, 'timer')`)).includes('invalid_auto_check'));
  ok("qadam 50 — invalid_auto_check", (await err(S, `SELECT * FROM create_group_habit('${g.id}', 'x', 'B', 'positive', 50, '', NULL, NULL, NULL, 'steps')`)).includes('invalid_auto_check'));
  ok("salbiy odatga taymer — yo'q", (await err(S, `SELECT * FROM create_group_habit('${g.id}', 'x', 'B', 'negative', 20, '', NULL, NULL, NULL, 'timer')`)).includes('invalid_auto_check'));
  ok("noma'lum tur — yo'q", (await err(S, `SELECT * FROM create_group_habit('${g.id}', 'x', 'B', 'positive', 20, '', NULL, NULL, NULL, 'gps')`)).includes('invalid_auto_check'));
  const old = (await as(S, `SELECT * FROM create_group_habit('${g.id}', 'Eski', 'B', 'positive', 1, '', NULL, NULL, NULL)`))[0];
  ok("eski chaqiruv ishlaydi — none", old.auto_check === 'none');

  const timerHabit = (await mk('Kitob', 20, `'timer'`))[0];
  ok("taymer odati", timerHabit.auto_check === 'timer');
  // Rasm talab qilinadi — taymer uni almashtiradi
  await db.exec(`UPDATE group_habits SET require_photo = true WHERE id = '${timerHabit.id}'`);

  // Tahrir: eski ilova (tekshiruvsiz) maqsadni 300 ga qo'ysa — tekshiruv o'chadi
  const tmp = (await mk('Vaqt', 30, `'timer'`))[0];
  const ed = (await as(S, `SELECT * FROM update_group_habit('${tmp.id}', 'Vaqt', 'B', 'positive', 300, '', NULL, NULL, NULL)`))[0];
  ok("eski tahrir: mos emas — none", ed.auto_check === 'none');
  const ed2 = (await as(S, `SELECT * FROM update_group_habit('${tmp.id}', 'Vaqt', 'B', 'positive', 45, '', NULL, NULL, NULL, 'timer')`))[0];
  ok("yangi tahrir: taymer 45", ed2.auto_check === 'timer' && ed2.target_value === 45);
  ok("tahrirda noto'g'ri — xato", (await err(S, `SELECT * FROM update_group_habit('${tmp.id}', 'Vaqt', 'B', 'positive', 45, '', NULL, NULL, NULL, 'sleep')`)).includes('invalid_auto_check'));

  // --- Taymer ---
  const log = (uid, ghId, extra = '') =>
    as(uid, `SELECT * FROM log_group_habit('${ghId}', '${g.id}', '${today}', true, 1, '', NULL${extra})`);
  ok("taymersiz odatga taymer — invalid_timer", (await err(A, `SELECT * FROM start_group_timer('${old.id}')`)).includes('invalid_timer'));
  ok("begona taymer boshlay olmaydi", (await err(X, `SELECT * FROM start_group_timer('${timerHabit.id}')`)).includes('not_group_member'));
  const t1 = (await as(A, `SELECT * FROM start_group_timer('${timerHabit.id}')`))[0];
  const t1b = (await as(A, `SELECT * FROM start_group_timer('${timerHabit.id}')`))[0];
  ok("qayta ochilsa — o'sha seans", t1.id === t1b.id && t1.started_at.getTime() === t1b.started_at.getTime());
  ok("seansni o'zi ko'radi", (await as(A, `SELECT id FROM group_timer_sessions`)).length === 1);
  ok("boshqa a'zo ko'rmaydi", (await as(B, `SELECT id FROM group_timer_sessions`)).length === 0);
  ok("to'g'ridan-to'g'ri yozib bo'lmaydi", (await err(A, `UPDATE group_timer_sessions SET started_at = now() - interval '1 hour'`)).length > 0);
  ok("vaqt o'tmagan — timer_not_done", (await err(A, `SELECT * FROM log_group_habit('${timerHabit.id}', '${g.id}', '${today}', true, 20, '', NULL, '${t1.id}')`)).includes('timer_not_done'));
  ok("boshqa a'zoning seansi — invalid_timer", (await err(B, `SELECT * FROM log_group_habit('${timerHabit.id}', '${g.id}', '${today}', true, 20, '', NULL, '${t1.id}')`)).includes('invalid_timer'));
  ok("rasmsiz va taymersiz — photo_required", (await err(A, `SELECT * FROM log_group_habit('${timerHabit.id}', '${g.id}', '${today}', true, 20, '', NULL)`)).includes('photo_required'));
  await db.exec(`UPDATE group_timer_sessions SET started_at = now() - interval '19 minutes 50 seconds' WHERE id = '${t1.id}'`);
  ok("10 soniya qolgan — hali yo'q", (await err(A, `SELECT * FROM log_group_habit('${timerHabit.id}', '${g.id}', '${today}', true, 20, '', NULL, '${t1.id}')`)).includes('timer_not_done'));
  await db.exec(`UPDATE group_timer_sessions SET started_at = now() - interval '20 minutes' WHERE id = '${t1.id}'`);
  const tl = (await as(A, `SELECT * FROM log_group_habit('${timerHabit.id}', '${g.id}', '${today}', true, 20, '', NULL, '${t1.id}')`))[0];
  ok("taymer o'tdi — darhol, rasmsiz", tl.approval_status === 'auto' && tl.verify_source === 'timer', JSON.stringify([tl.approval_status, tl.verify_source]));
  ok("seans ishlatildi", (await q(`SELECT used_at FROM group_timer_sessions WHERE id='${t1.id}'`))[0].used_at !== null);
  ok("bajarilgandan keyin yangi taymer — already_done", (await err(A, `SELECT * FROM start_group_timer('${timerHabit.id}')`)).includes('already_done'));
  ok("ishlatilgan seans qayta — invalid_timer", (await err(A, `SELECT * FROM log_group_habit('${timerHabit.id}', '${g.id}', '${today}', true, 20, '', NULL, '${t1.id}')`)).includes('invalid_timer'));
  const t2 = (await as(B, `SELECT * FROM start_group_timer('${timerHabit.id}')`))[0];
  await as(B, `SELECT cancel_group_timer('${t2.id}')`);
  ok("bekor qilindi", (await q(`SELECT 1 FROM group_timer_sessions WHERE id='${t2.id}'`)).length === 0);

  // --- Health Connect ---
  const steps = (await mk('Qadam', 8000, `'steps'`))[0];
  const sleep = (await mk('Uyqu', 7, `'sleep'`))[0];
  const s1 = (await log(A, steps.id, `, NULL, 7999`))[0];
  ok("qadam yetmadi — kutilmoqda", s1.approval_status === 'pending' && s1.verify_source === null);
  const s2 = (await log(A, steps.id, `, NULL, 8432`))[0];
  ok("qadam yetdi — darhol", s2.approval_status === 'auto' && s2.verify_source === 'health' && s2.metric_value === 8432);
  const sl = (await log(A, sleep.id, `, NULL, 425`))[0];
  ok("uyqu 7 soat 5 daqiqa — darhol", sl.approval_status === 'auto' && sl.verify_source === 'health');
  const sl2 = (await log(B, sleep.id, `, NULL, 400`))[0];
  ok("uyqu 6 soat 40 — kutilmoqda", sl2.approval_status === 'pending');
  const sOld = (await log(B, old.id, `, NULL, 99999`))[0];
  ok("oddiy odatga qiymat — ta'siri yo'q", sOld.approval_status === 'pending' && sOld.verify_source === null && sOld.metric_value === null);

  // --- Ishonch bali ---
  const pastHabit = (await mk('Tarix', 1, `'none'`))[0];
  const seedLogs = async (uid, n, status, from = 20) => {
    for (let i = 0; i < n; i++) {
      await db.exec(`INSERT INTO group_habit_logs (group_habit_id, group_id, user_id, log_date, completed, approval_status)
        VALUES ('${pastHabit.id}', '${g.id}', '${uid}', tashkent_today() - ${from + i}, true, '${status}')`);
    }
  };
  await seedLogs(B, 12, 'approved');
  const trustOf = async (viewer) => Object.fromEntries((await as(viewer, `SELECT * FROM get_group_trust('${g.id}')`)).map((r) => [r.user_id, r]));
  let tr = await trustOf(S);
  ok("sardor hammani ko'radi", Object.keys(tr).length === 3);
  ok("B ishonchli (12/0)", tr[B].trusted === true && tr[B].good === 12 && tr[B].bad === 0, JSON.stringify(tr[B]));
  ok("A hali ishonchli emas", tr[A].trusted === false);
  const mine = await trustOf(A);
  ok("a'zo faqat o'zini ko'radi", Object.keys(mine).length === 1 && mine[A]);
  ok("begona — not_group_member", (await err(X, `SELECT * FROM get_group_trust('${g.id}')`)).includes('not_group_member'));

  // Rejim o'chiq — ishonchli ham kutadi
  const plain = (await mk('Oddiy', 1, `'none'`))[0];
  ok("rejim o'chiq — kutilmoqda", (await log(B, plain.id))[0].approval_status === 'pending');
  ok("a'zo rejimni yoqa olmaydi", (await err(A, `SELECT * FROM set_group_trust_auto('${g.id}', true)`)).includes('not_group_admin'));
  ok("rejim yoqildi", (await as(S, `SELECT * FROM set_group_trust_auto('${g.id}', true)`))[0].trust_auto === true);
  ok("tuz a'zoga ko'rinmaydi", (await err(B, `SELECT * FROM group_secrets`)).length > 0);

  // 60 ta odat: ishonchli a'zoning ~15% i tekshiruvga tushadi, qolgani o'tadi
  const many = [];
  for (let i = 0; i < 60; i++) many.push((await mk(`Odat ${i}`, 1, `'none'`))[0]);
  const res = [];
  for (const h of many) res.push((await log(B, h.id))[0]);
  const spot = res.filter((r) => r.approval_status === 'pending' && r.verify_source === 'spot').length;
  const trust = res.filter((r) => r.approval_status === 'auto' && r.verify_source === 'trust').length;
  ok("hammasi trust yoki spot", spot + trust === 60, `${spot}+${trust}`);
  ok("tasodifiy tekshiruv bor, lekin oz", spot >= 1 && spot <= 25, String(spot));
  // Qayta belgilash natijani o'zgartirmaydi
  const again = [];
  for (const h of many) again.push((await log(B, h.id))[0]);
  ok("qayta belgilash — o'sha natija", again.every((r, i) => r.verify_source === res[i].verify_source));
  ok("ishonchsiz a'zo — kutilmoqda", (await log(A, many[0].id))[0].approval_status === 'pending' && (await log(A, many[0].id))[0].verify_source === null);

  // Rad etish ishonchni darhol oladi (14 kun)
  const spotLog = again.find((r) => r.verify_source === 'spot');
  await as(S, `SELECT reject_group_log('${spotLog.id}', 'rasm yo''q')`);
  tr = await trustOf(S);
  ok("rad etildi — ishonch yo'q", tr[B].trusted === false && tr[B].bad === 1);
  const after = (await log(B, plain.id))[0];
  ok("endi kutadi", after.approval_status === 'pending' && after.verify_source === null);

  // Ko'p rad — 90% dan past
  await db.exec(`UPDATE group_habit_logs SET log_date = tashkent_today() - 30 WHERE id = '${spotLog.id}'`);
  tr = await trustOf(S);
  ok("eski rad (30 kun) — ishonch qaytdi", tr[B].trusted === true, JSON.stringify(tr[B]));
  await seedLogs(B, 10, 'rejected', 40);
  tr = await trustOf(S);
  ok("ko'p rad — ishonchsiz", tr[B].trusted === false);

  // Sardorning o'z logi — avvalgidek
  ok("sardor logi auto", (await log(S, plain.id))[0].approval_status === 'auto');

  done();
});
