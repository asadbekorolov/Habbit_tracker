// 079: guruhlar auditi — bildirishnoma yozuvi, member_goals, sovrin,
// miqdor chegarasi, chiqarilganlar, indekslar.
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("079: guruhlar auditi", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const T = id(1), A = id(2), B = id(3), C = id(4), X = id(5);

  await db.exec(`INSERT INTO profiles (id, username, full_name) VALUES ('${T}','t','Ustoz'), ('${A}','a','Ali'), ('${B}','b','Vali'), ('${C}','c','Soli'), ('${X}','x','Begona');`);
  await db.exec(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();`);
  // Prod'dagi kabi (009): RLS va eski "hamma yoza oladi" siyosati
  await db.exec(`ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
    CREATE POLICY notifications_select_own ON notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
    CREATE POLICY "notifications_insert_any" ON notifications FOR INSERT TO authenticated WITH CHECK (true);
    GRANT INSERT ON member_goals TO authenticated;
    CREATE POLICY "member_goals_write_own" ON member_goals FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('079')); // idempotent

  const { as, err, q } = roles(db);

  // --- 1. Bildirishnomalar ---
  ok("soxta guruh xabari yozilmaydi", (await err(X, `INSERT INTO notifications (user_id, title, body, type, link) VALUES ('${A}', 'Guruh', 'yolg''on', 'group_nudge', 'x')`)).length > 0);
  ok("soxta ota-ona xabari yozilmaydi", (await err(X, `INSERT INTO notifications (user_id, title, body, type) VALUES ('${A}', 'x', 'y', 'guardian_linked')`)).length > 0);
  // 079 kuzatish xabariga ruxsat qoldirgan edi; 081 uni serverga ko'chirdi, 089 jadval huquqini oldi —
  // 079 qayta ishga tushirilsa ham mijoz yoza olmaydi
  ok("kuzatish xabarini ham mijoz yoza olmaydi", (await err(X, `INSERT INTO notifications (user_id, title, body, type, link) VALUES ('${A}', 'x', 'y', 'follow', 'profile')`)).length > 0);
  ok("o'ziga yozib bo'lmaydi", (await err(X, `INSERT INTO notifications (user_id, title, body, type) VALUES ('${X}', 'x', 'y', 'follow')`)).length > 0);

  // --- Guruh: sinf, ustoz + 3 o'quvchi ---
  const g = (await as(T, `SELECT * FROM create_group('7-A')`))[0];
  await as(T, `SELECT set_group_kind('${g.id}', 'class')`);
  for (const u of [A, B, C]) await as(u, `SELECT * FROM join_group('${g.invite_code}')`);
  const h = (await as(T, `SELECT * FROM create_group_habit('${g.id}', 'Kitob', 'Book', 'positive', 1, '', 'auto')`))[0];

  // --- 2. member_goals ---
  ok("member_goals yozilmaydi", (await err(A, `INSERT INTO member_goals (group_habit_id, user_id, group_id, current_target) VALUES ('${h.id}', '${A}', '${g.id}', 0)`)).length > 0);

  // --- 3. Haftalik sovrin: ustoz qatnashmaydi ---
  const ws = (await q(`SELECT (date_trunc('week', tashkent_today())::date - 7)::text d`))[0].d;
  await db.exec(`INSERT INTO group_habit_logs (group_habit_id, group_id, user_id, log_date, completed, reps, approval_status)
    SELECT '${h.id}', '${g.id}', '${T}', ('${ws}'::date + i), true, 1, 'auto' FROM generate_series(0, 6) i;
    INSERT INTO group_habit_logs (group_habit_id, group_id, user_id, log_date, completed, reps, approval_status)
    VALUES ('${h.id}', '${g.id}', '${A}', '${ws}', true, 1, 'approved');`);
  const w = await as(B, `SELECT * FROM settle_group_week('${g.id}')`);
  ok("g'olib — o'quvchi, ustoz emas", w.length === 1 && w[0].user_id === A, JSON.stringify(w));

  // --- 4. Miqdor chegarasi ---
  await q(`INSERT INTO group_habit_logs (group_habit_id, group_id, user_id, log_date, completed, reps, approval_status)
    VALUES ('${h.id}', '${g.id}', '${B}', '${ws}', true, 2000000000, 'auto')`);
  ok("reps 100 ga cheklandi (maqsad 1)", (await q(`SELECT reps FROM group_habit_logs WHERE user_id = '${B}'`))[0].reps === 100);

  // --- 5. Chiqarilgan a'zo ---
  await as(T, `SELECT kick_member('${g.id}', '${C}')`);
  ok("ochiq guruhga qayta kira olmaydi", (await err(C, `SELECT join_or_request_group('${g.invite_code}')`)).includes('kicked_from_group'));
  await as(T, `SELECT * FROM set_group_join_mode('${g.id}', 'request')`);
  ok("so'rov rejimida so'rov yuboradi", (await as(C, `SELECT join_or_request_group('${g.invite_code}') r`))[0].r.status === 'requested');
  const req = (await q(`SELECT id FROM group_join_requests WHERE user_id = '${C}'`))[0];
  await as(T, `SELECT decide_join_request('${req.id}', true)`);
  ok("sardor tasdiqladi — qaytdi, yozuv o'chdi", (await q(`SELECT 1 FROM group_members WHERE group_id = '${g.id}' AND user_id = '${C}'`)).length === 1
    && (await q(`SELECT 1 FROM group_kicks`)).length === 0);

  // --- 6. To'g'ridan-to'g'ri chiqish yopiq ---
  await as(A, `DELETE FROM group_members WHERE group_id = '${g.id}' AND user_id = '${A}'`).catch(() => {});
  ok("to'g'ridan-to'g'ri DELETE ishlamaydi", (await q(`SELECT 1 FROM group_members WHERE group_id = '${g.id}' AND user_id = '${A}'`)).length === 1);

  // --- 7. Indekslar ---
  const idx = (await q(`SELECT indexname FROM pg_indexes WHERE indexname IN ('group_habit_logs_group_date_idx', 'group_habit_logs_group_user_date_idx', 'group_members_user_idx', 'group_habits_group_idx')`)).length;
  ok("4 ta indeks", idx === 4);

  done();
});
