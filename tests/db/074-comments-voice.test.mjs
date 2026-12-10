// 074: izohlar (shikoyat bilan) va ovozli isbot.
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("074: izohlar va ovozli isbot", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const S = id(1), A = id(2), B = id(3), C = id(4), OUT = id(5);

  await db.exec(`INSERT INTO profiles (id, username) VALUES ('${S}','s'), ('${A}','a'), ('${B}','b'), ('${C}','c'), ('${OUT}','out');`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('074')); // idempotent

  const { as, err, q } = roles(db);
  const g = (await as(S, `SELECT * FROM create_group('Klub')`))[0];
  for (const u of [A, B, C]) await as(u, `SELECT * FROM join_group('${g.invite_code}')`);
  const today = (await q(`SELECT tashkent_today()::text d`))[0].d;

  // --- Ovozli isbot ---
  const h = (await as(S, `SELECT * FROM create_group_habit('${g.id}', 'Qiroat', 'Mic', 'positive', 1, '', 'admin', false, NULL, NULL, true)`))[0];
  ok("ovoz talab qilinadi", h.require_voice === true);
  const log = (uid, extra = '') => `SELECT * FROM log_group_habit('${h.id}', '${g.id}', '${today}', true, 1, '', NULL, NULL, NULL${extra})`;
  ok("ovozsiz — voice_required", (await err(A, log(A))).includes('voice_required'));
  ok("begona papka — invalid_voice", (await err(A, log(A, `, '${g.id}/${B}/x.webm', 20`))).includes('invalid_voice'));
  ok("rasm kengaytmasi — invalid_voice", (await err(A, log(A, `, '${g.id}/${A}/x.jpg', 20`))).includes('invalid_voice'));
  ok("91 soniya — invalid_voice", (await err(A, log(A, `, '${g.id}/${A}/x.webm', 91`))).includes('invalid_voice'));
  ok("soniyasiz — invalid_voice", (await err(A, log(A, `, '${g.id}/${A}/x.webm', NULL`))).includes('invalid_voice'));
  const l1 = (await as(A, log(A, `, '${g.id}/${A}/${today}-ab.webm', 42`)))[0];
  ok("ovoz bilan — kutilmoqda", l1.approval_status === 'pending' && l1.voice_path.endsWith('.webm') && l1.voice_seconds === 42);
  const h2 = (await as(S, `SELECT * FROM update_group_habit('${h.id}', 'Qiroat', 'Mic', 'positive', 1, '', NULL, NULL, NULL, NULL, false)`))[0];
  ok("tahrirlab o'chirildi", h2.require_voice === false);
  const h3 = (await as(S, `SELECT * FROM update_group_habit('${h.id}', 'Qiroat', 'Mic', 'positive', 1, '')`))[0];
  ok("eski ilova — o'zgarmaydi", h3.require_voice === false);
  const lB = (await as(B, log(B)))[0];
  ok("talab yo'q — ovozsiz ham bo'ladi", lB.voice_path === null);

  // --- Izohlar ---
  await as(S, `SELECT * FROM approve_group_log('${l1.id}')`);
  ok("kutilayotganga izoh yo'q", (await err(C, `SELECT * FROM add_group_comment('${lB.id}', 'Zo''r')`)).includes('log_not_approved'));
  ok("begona — not_group_member", (await err(OUT, `SELECT * FROM add_group_comment('${l1.id}', 'Zo''r')`)).includes('not_group_member'));
  ok("bo'sh — invalid_comment", (await err(B, `SELECT * FROM add_group_comment('${l1.id}', '   ')`)).includes('invalid_comment'));
  ok("141 belgi — invalid_comment", (await err(B, `SELECT * FROM add_group_comment('${l1.id}', '${'x'.repeat(141)}')`)).includes('invalid_comment'));
  const c1 = (await as(B, `SELECT * FROM add_group_comment('${l1.id}', '  Barakalla,   davom   et! ')`))[0];
  ok("bo'shliqlar tozalandi", c1.body === 'Barakalla, davom et!' && c1.hidden === false);
  await as(B, `SELECT * FROM add_group_comment('${l1.id}', 'Yana bitta')`);
  const notes = await q(`SELECT user_id, body FROM notifications WHERE type = 'group_comment'`);
  ok("egasiga bir marta xabar", notes.length === 1 && notes[0].user_id === A && notes[0].body.length > 0, JSON.stringify(notes));
  await as(A, `SELECT * FROM add_group_comment('${l1.id}', 'Rahmat')`);
  ok("o'ziga xabar yo'q", (await q(`SELECT 1 FROM notifications WHERE type = 'group_comment'`)).length === 1);
  for (let i = 0; i < 3; i++) await as(B, `SELECT * FROM add_group_comment('${l1.id}', 'z${i}')`);
  ok("bitta bajarilishga 5 tadan ortiq — comment_limit", (await err(B, `SELECT * FROM add_group_comment('${l1.id}', 'oshdi')`)).includes('comment_limit'));
  ok("to'g'ridan-to'g'ri yozib bo'lmaydi", (await err(B, `INSERT INTO group_log_comments (log_id, group_id, user_id, body) VALUES ('${l1.id}', '${g.id}', '${B}', 'x')`)).length > 0);
  ok("begona ko'rmaydi", (await as(OUT, `SELECT id FROM group_log_comments`)).length === 0);

  // --- Shikoyat ---
  ok("o'zinikiga shikoyat yo'q", (await err(B, `SELECT report_group_comment('${c1.id}')`)).includes('cannot_report_own'));
  const r1 = (await as(A, `SELECT report_group_comment('${c1.id}') h`))[0].h;
  ok("bitta shikoyat — hali ko'rinadi", r1 === false && (await as(C, `SELECT id FROM group_log_comments WHERE id = '${c1.id}'`)).length === 1);
  ok("sardorga xabar", (await q(`SELECT user_id FROM notifications WHERE type = 'group_comment_report'`)).map((r) => r.user_id).join() === S);
  await as(A, `SELECT report_group_comment('${c1.id}')`);
  ok("qayta shikoyat sanalmaydi", (await q(`SELECT hidden FROM group_log_comments WHERE id = '${c1.id}'`))[0].hidden === false);
  ok("ikkinchi a'zo — yashirildi", (await as(C, `SELECT report_group_comment('${c1.id}') h`))[0].h === true);
  ok("boshqalar ko'rmaydi", (await as(C, `SELECT id FROM group_log_comments WHERE id = '${c1.id}'`)).length === 0);
  ok("muallif va sardor ko'radi", (await as(B, `SELECT id FROM group_log_comments WHERE id = '${c1.id}'`)).length === 1
    && (await as(S, `SELECT id FROM group_log_comments WHERE id = '${c1.id}'`)).length === 1);
  ok("faqat bitta sardor xabari", (await q(`SELECT 1 FROM notifications WHERE type = 'group_comment_report'`)).length === 1);
  ok("a'zo qaytara olmaydi", (await err(A, `SELECT restore_group_comment('${c1.id}')`)).includes('not_group_admin'));
  await as(S, `SELECT restore_group_comment('${c1.id}')`);
  ok("sardor qaytardi", (await as(C, `SELECT id FROM group_log_comments WHERE id = '${c1.id}'`)).length === 1);
  const c2 = (await as(A, `SELECT id FROM group_log_comments WHERE user_id = '${A}'`))[0];
  ok("sardor shikoyati — darhol yashiriladi", (await as(S, `SELECT report_group_comment('${c2.id}') h`))[0].h === true);

  // --- O'chirish ---
  ok("boshqaning izohini o'chira olmaydi", (await err(C, `SELECT delete_group_comment('${c1.id}')`)).includes('not_group_admin'));
  await as(B, `SELECT delete_group_comment('${c1.id}')`);
  await as(S, `SELECT delete_group_comment('${c2.id}')`);
  ok("muallif va sardor o'chirdi", (await q(`SELECT 1 FROM group_log_comments WHERE id IN ('${c1.id}', '${c2.id}')`)).length === 0);

  done();
});
