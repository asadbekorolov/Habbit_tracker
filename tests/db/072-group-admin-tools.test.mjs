// 072: taklif kodini yangilash, qo'shilish so'rovi, ovozsiz rejim.
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("072: boshqaruv vositalari", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const S = id(1), CO = id(2), A = id(3), B = id(4), C = id(5), D = id(6);

  await db.exec(`INSERT INTO profiles (id, username) VALUES ('${S}','s'), ('${CO}','co'), ('${A}','a'), ('${B}','b'), ('${C}','c'), ('${D}','d');`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('072')); // idempotent

  const { as, err, q } = roles(db);
  const g = (await as(S, `SELECT * FROM create_group('Klub')`))[0];
  ok("standart: ochiq, muddatsiz", g.join_mode === 'open' && g.invite_expires_at === null);
  const r1 = (await as(A, `SELECT join_or_request_group('${g.invite_code}') r`))[0].r;
  ok("ochiq guruh — darhol a'zo", r1.status === 'joined' && r1.group.id === g.id);
  ok("qayta — already_member", (await err(A, `SELECT join_or_request_group('${g.invite_code}')`)).includes('already_member'));
  await as(CO, `SELECT * FROM join_group('${g.invite_code}')`);
  await db.exec(`UPDATE group_members SET role = 'admin' WHERE group_id = '${g.id}' AND user_id = '${CO}'`);

  // --- Taklif kodi ---
  ok("a'zo kodni yangilay olmaydi", (await err(A, `SELECT * FROM reset_group_invite('${g.id}', NULL)`)).includes('not_group_admin'));
  ok("31 kun — invalid_days", (await err(S, `SELECT * FROM reset_group_invite('${g.id}', 31)`)).includes('invalid_days'));
  const g2 = (await as(CO, `SELECT * FROM reset_group_invite('${g.id}', 7)`))[0];
  ok("co-admin yangiladi, 7 kun", g2.invite_code !== g.invite_code && g2.invite_expires_at !== null);
  ok("eski kod ishlamaydi", (await err(B, `SELECT join_or_request_group('${g.invite_code}')`)).includes('group_not_found'));
  await db.exec(`UPDATE groups SET invite_expires_at = now() - interval '1 minute' WHERE id = '${g.id}'`);
  ok("muddati o'tgan — invite_expired", (await err(B, `SELECT join_or_request_group('${g2.invite_code}')`)).includes('invite_expired'));
  ok("eski ilova ham — invite_expired", (await err(B, `SELECT * FROM join_group('${g2.invite_code}')`)).includes('invite_expired'));
  const g3 = (await as(S, `SELECT * FROM reset_group_invite('${g.id}', 0)`))[0];
  ok("0 — muddatsiz", g3.invite_expires_at === null);
  const code = g3.invite_code;

  // --- So'rov rejimi ---
  ok("a'zo rejimni o'zgartira olmaydi", (await err(A, `SELECT * FROM set_group_join_mode('${g.id}', 'request')`)).includes('not_group_admin'));
  ok("noto'g'ri rejim", (await err(S, `SELECT * FROM set_group_join_mode('${g.id}', 'closed')`)).includes('invalid_mode'));
  ok("so'rov rejimi yoqildi", (await as(S, `SELECT * FROM set_group_join_mode('${g.id}', 'request')`))[0].join_mode === 'request');
  ok("eski ilova — join_request_required", (await err(B, `SELECT * FROM join_group('${code}')`)).includes('join_request_required'));
  const r2 = (await as(B, `SELECT join_or_request_group('${code}') r`))[0].r;
  ok("so'rov yuborildi", r2.status === 'requested' && r2.group.name === 'Klub' && r2.group.invite_code === undefined);
  ok("hali a'zo emas", (await q(`SELECT 1 FROM group_members WHERE group_id='${g.id}' AND user_id='${B}'`)).length === 0);
  const r2b = (await as(B, `SELECT join_or_request_group('${code}') r`))[0].r;
  ok("qayta — o'sha so'rov", r2b.status === 'requested' && (await q(`SELECT count(*)::int n FROM group_join_requests WHERE user_id='${B}'`))[0].n === 1);
  const adminNotes = await q(`SELECT user_id FROM notifications WHERE type='group_join_request' ORDER BY user_id`);
  ok("sardor va co-admin xabar oldi", adminNotes.length === 2 && adminNotes.every((n) => [S, CO].includes(n.user_id)), JSON.stringify(adminNotes));
  ok("oddiy a'zo so'rovni ko'rmaydi", (await as(A, `SELECT id FROM group_join_requests`)).length === 0);
  ok("so'rovchi o'zinikini ko'radi", (await as(B, `SELECT id FROM group_join_requests`)).length === 1);
  const req = (await as(CO, `SELECT * FROM group_join_requests WHERE status = 'pending'`))[0];
  ok("co-admin ko'radi", !!req);
  ok("a'zo tasdiqlay olmaydi", (await err(A, `SELECT decide_join_request('${req.id}', true)`)).includes('not_group_admin'));
  ok("to'g'ridan-to'g'ri yozib bo'lmaydi", (await err(B, `UPDATE group_join_requests SET status = 'approved'`)).length > 0);
  await as(CO, `SELECT decide_join_request('${req.id}', true)`);
  ok("tasdiqlandi — a'zo", (await q(`SELECT role FROM group_members WHERE group_id='${g.id}' AND user_id='${B}'`))[0]?.role === 'member');
  ok("so'rovchiga xabar", (await q(`SELECT 1 FROM notifications WHERE user_id='${B}' AND type='group_join_approved'`)).length === 1);
  ok("qayta qaror — not_pending", (await err(S, `SELECT decide_join_request('${req.id}', false)`)).includes('not_pending'));

  await as(C, `SELECT join_or_request_group('${code}')`);
  const reqC = (await as(S, `SELECT * FROM group_join_requests WHERE user_id = '${C}'`))[0];
  await as(S, `SELECT decide_join_request('${reqC.id}', false)`);
  ok("rad etildi — a'zo emas, xabar bor", (await q(`SELECT 1 FROM group_members WHERE group_id='${g.id}' AND user_id='${C}'`)).length === 0
    && (await q(`SELECT 1 FROM notifications WHERE user_id='${C}' AND type='group_join_rejected'`)).length === 1);
  const again = (await as(C, `SELECT join_or_request_group('${code}') r`))[0].r;
  ok("rad etilgandan keyin yana so'rasa bo'ladi", again.status === 'requested');
  await as(C, `SELECT cancel_join_request('${g.id}')`);
  ok("so'rov qaytarib olindi", (await q(`SELECT 1 FROM group_join_requests WHERE user_id='${C}' AND status='pending'`)).length === 0);

  // --- Ovozsiz rejim ---
  ok("begona ovozsiz qila olmaydi", (await err(D, `SELECT set_group_muted('${g.id}', true)`)).includes('not_group_member'));
  ok("A ovozsiz", (await as(A, `SELECT set_group_muted('${g.id}', true) m`))[0].m === true);
  await as(S, `SELECT * FROM set_group_announcement('${g.id}', 'Ertaga musobaqa')`).catch(() => null);
  const annA = await q(`SELECT 1 FROM notifications WHERE user_id='${A}' AND type='group_announcement'`);
  const annB = await q(`SELECT 1 FROM notifications WHERE user_id='${B}' AND type='group_announcement'`);
  ok("e'lon: ovozsizga yo'q, boshqaga bor", annA.length === 0 && annB.length === 1, `${annA.length}/${annB.length}`);
  await db.exec(`INSERT INTO notifications (user_id, title, body, type, link) VALUES
    ('${A}', 'Klub', 'x', 'group_nudge', 'groups/${g.id}'),
    ('${A}', 'Klub', 'Kitob', 'group_rejected', 'groups/${g.id}'),
    ('${A}', 'Boshqa', 'x', 'group_nudge', 'groups/00000000-0000-0000-0000-000000000999'),
    ('${A}', 'x', 'y', 'follow', 'profile/x')`);
  const types = (await q(`SELECT type, title FROM notifications WHERE user_id='${A}' ORDER BY type, title`)).map((r) => `${r.type}:${r.title}`);
  ok("turtki o'chdi, rad etish va boshqa guruh keldi", JSON.stringify(types) === JSON.stringify(['follow:x', 'group_nudge:Boshqa', 'group_rejected:Klub']), JSON.stringify(types));
  await db.exec(`UPDATE profiles SET telegram_chat_id = 111 WHERE id = '${A}'; UPDATE profiles SET telegram_chat_id = 222 WHERE id = '${B}';`);
  const tg = (await q(`SELECT get_group_telegram_recipients('${g.id}', '${S}') r`))[0].r;
  ok("Telegram: ovozsiz chiqarildi", JSON.stringify(tg) === '[222]', JSON.stringify(tg));
  await as(A, `SELECT set_group_muted('${g.id}', false)`);
  await db.exec(`INSERT INTO notifications (user_id, title, body, type, link) VALUES ('${A}', 'Klub', 'x', 'group_nudge', 'groups/${g.id}')`);
  ok("ovoz qaytdi", (await q(`SELECT 1 FROM notifications WHERE user_id='${A}' AND type='group_nudge' AND title='Klub'`)).length === 1);

  done();
});
