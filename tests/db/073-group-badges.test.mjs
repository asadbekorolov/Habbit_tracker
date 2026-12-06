// 073: guruh nishonlari — birga N kun, N ta bajarilish, mukammal hafta.
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("073: guruh nishonlari", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const S = id(1), A = id(2), C = id(3), OUT = id(4);

  await db.exec(`INSERT INTO profiles (id, username) VALUES ('${S}','s'), ('${A}','a'), ('${C}','c'), ('${OUT}','out');`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('073')); // idempotent

  const { as, err, q } = roles(db);
  const g = (await as(S, `SELECT * FROM create_group('Klub')`))[0];
  const settle = async (uid) => (await as(uid, `SELECT badge, period::text FROM settle_group_badges('${g.id}')`));

  ok("begona chaqira olmaydi", (await err(OUT, `SELECT * FROM settle_group_badges('${g.id}')`)).includes('not_group_member'));
  ok("yangi guruh — nishon yo'q", (await settle(S)).length === 0);

  // Guruh 120 kun oldin, lekin bitta a'zo — "birga" berilmaydi
  await db.exec(`UPDATE groups SET created_at = now() - interval '120 days' WHERE id = '${g.id}'`);
  ok("bitta a'zo — birga N kun yo'q", (await settle(S)).length === 0);

  await as(A, `SELECT * FROM join_group('${g.invite_code}')`);
  await db.exec(`UPDATE group_members SET joined_at = now() - interval '60 days' WHERE group_id = '${g.id}'`);
  const t1 = (await settle(A)).map((r) => r.badge).sort();
  ok("30 va 100 kun berildi", JSON.stringify(t1) === JSON.stringify(['together_100', 'together_30']), JSON.stringify(t1));
  const n1 = await q(`SELECT user_id, body FROM notifications WHERE type = 'group_badge' ORDER BY user_id`);
  ok("har a'zoga faqat eng yuqorisi", n1.length === 2 && n1.every((n) => n.body === 'together_100'), JSON.stringify(n1));
  ok("qayta — yangi yo'q", (await settle(S)).length === 0);

  // Odatlar: har kuni va Du/Ch/Ju; 60 kun oldin yaratilgan
  const h1 = (await as(S, `SELECT * FROM create_group_habit('${g.id}', 'Kitob', 'BookOpen', 'positive', 1, '')`))[0];
  const h2 = (await as(S, `SELECT * FROM create_group_habit('${g.id}', 'Sport', 'Dumbbell', 'positive', 1, '', 'auto', false, ARRAY[1,3,5])`))[0];
  await db.exec(`UPDATE group_habits SET created_at = now() - interval '60 days' WHERE group_id = '${g.id}'`);
  const wk = (await q(`SELECT (date_trunc('week', tashkent_today()) - interval '7 days')::date::text w`))[0].w;

  // Haftani to'liq to'ldirish: (uid, hafta siljishi, qaysi kun/odat tashlab ketiladi)
  const fillWeek = async (uids, weeksBack, status = 'approved') => {
    for (const u of uids) {
      await db.exec(`INSERT INTO group_habit_logs (group_habit_id, group_id, user_id, log_date, completed, approval_status)
        SELECT h.id, '${g.id}', '${u}', d::date, true, '${status}'
        FROM group_habits h CROSS JOIN generate_series('${wk}'::date - ${7 * weeksBack}, '${wk}'::date - ${7 * weeksBack} + 6, interval '1 day') d
        WHERE h.group_id = '${g.id}' AND extract(isodow FROM d)::int = ANY (_normalize_days(h.days_of_week))
        ON CONFLICT DO NOTHING`);
    }
  };
  await fillWeek([S, A], 0);
  await fillWeek([S, A], 1);
  // 1 hafta oldin: A ning bitta belgisi hali kutilmoqda
  await db.exec(`UPDATE group_habit_logs SET approval_status = 'pending'
    WHERE user_id = '${A}' AND group_habit_id = '${h2.id}' AND log_date = '${wk}'::date - 7`);

  const t2 = await settle(S);
  ok("o'tgan hafta mukammal", t2.length === 1 && t2[0].badge === 'perfect_week' && t2[0].period === wk, JSON.stringify(t2));
  ok("kutilayotgan belgi bilan — mukammal emas", (await q(`SELECT 1 FROM group_badges WHERE period = '${wk}'::date - 7`)).length === 0);

  await db.exec(`UPDATE group_habit_logs SET approval_status = 'approved' WHERE approval_status = 'pending'`);
  const t3 = await settle(A);
  ok("tasdiqlangach oldingi hafta ham beriladi (4 hafta orqaga)", t3.length === 1 && t3[0].badge === 'perfect_week', JSON.stringify(t3));

  // Arxivlangan odat keyingi kunlarda talab qilinmaydi
  await fillWeek([S, A], 2);
  await db.exec(`DELETE FROM group_habit_logs WHERE group_habit_id = '${h2.id}' AND log_date >= '${wk}'::date - 14 + 2 AND log_date <= '${wk}'::date - 8`);
  await db.exec(`UPDATE group_habits SET archived_at = ('${wk}'::date - 14 + 1)::timestamp AT TIME ZONE 'Asia/Tashkent' WHERE id = '${h2.id}'`);
  const wk14 = (await q(`SELECT ('${wk}'::date - 14)::text w`))[0].w;
  const t3b = await settle(S);
  ok("arxivdan keyin talab yo'q", t3b.length === 1 && t3b[0].period === wk14, JSON.stringify(t3b));
  await db.exec(`UPDATE group_habits SET archived_at = NULL WHERE id = '${h2.id}'`);

  // Sinf: sardor kuzatuvchi — uning belgisi talab qilinmaydi, lekin kamida 2 ishtirokchi kerak
  await as(S, `SELECT * FROM set_group_kind('${g.id}', 'class')`);
  await fillWeek([A], 3);
  ok("sinfda bitta o'quvchi — mukammal emas", (await settle(S)).length === 0);
  await db.exec(`INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES ('${g.id}', '${C}', 'member', now() - interval '60 days')`);
  await fillWeek([C], 3);
  const t4 = await settle(C);
  ok("sinf: sardorsiz ham mukammal", t4.length === 1 && t4[0].badge === 'perfect_week', JSON.stringify(t4));

  // Jami 100 bajarilish; ovozsiz a'zoga xabar yo'q
  await as(A, `SELECT set_group_muted('${g.id}', true)`);
  const total = (await q(`SELECT count(*)::int n FROM group_habit_logs WHERE group_id = '${g.id}'`))[0].n;
  await db.exec(`INSERT INTO group_habit_logs (group_habit_id, group_id, user_id, log_date, completed, approval_status)
    SELECT '${h1.id}', '${g.id}', '${C}', tashkent_today() - 40 - i, true, 'approved' FROM generate_series(1, ${Math.max(0, 100 - total)}) i
    ON CONFLICT DO NOTHING`);
  const t5 = await settle(S);
  ok("100 ta bajarilish", t5.some((r) => r.badge === 'total_100'), JSON.stringify(t5));
  const toA = await q(`SELECT 1 FROM notifications WHERE user_id = '${A}' AND body = 'total_100'`);
  const toC = await q(`SELECT 1 FROM notifications WHERE user_id = '${C}' AND body = 'total_100'`);
  ok("ovozsizga kelmaydi, boshqaga keladi", toA.length === 0 && toC.length === 1, `${toA.length}/${toC.length}`);

  // RLS
  ok("a'zo ko'radi", (await as(C, `SELECT id FROM group_badges`)).length >= 5);
  ok("begona ko'rmaydi", (await as(OUT, `SELECT id FROM group_badges`)).length === 0);
  ok("to'g'ridan-to'g'ri yozib bo'lmaydi", (await err(S, `INSERT INTO group_badges (group_id, badge) VALUES ('${g.id}', 'total_10000')`)).length > 0);

  done();
});
