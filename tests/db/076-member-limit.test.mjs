// 076: a'zolar limiti (bepul 30, Star — 200).
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("076: a'zolar limiti", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const S = id(1), U = (n) => id(100 + n);

  const users = Array.from({ length: 36 }, (_, i) => `('${U(i)}', 'u${i}')`).join(',');
  await db.exec(`INSERT INTO profiles (id, username) VALUES ('${S}','s'), ${users};`);
  // Haqiqiy bazada bor (009) — test sxemasida yo'q
  await db.exec(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('076')); // idempotent

  const { as, err, q } = roles(db);
  const g = (await as(S, `SELECT * FROM create_group('Klub')`))[0];
  const join = (u) => as(u, `SELECT join_or_request_group('${g.invite_code}') r`).then((r) => r[0].r);

  for (let i = 0; i < 29; i++) await join(U(i));
  const cap = (await as(S, `SELECT group_capacity('${g.id}') c`))[0].c;
  ok("30/30 — bepul", cap.count === 30 && cap.limit === 30 && cap.star === false, JSON.stringify(cap));
  ok("begona sig'imni ko'rmaydi", (await err(U(30), `SELECT group_capacity('${g.id}')`)).includes('not_group_member'));

  const full = await join(U(30));
  ok("31-chi — status full", full.status === 'full' && full.group.id === g.id);
  ok("a'zo bo'lmadi", (await q(`SELECT 1 FROM group_members WHERE group_id = '${g.id}' AND user_id = '${U(30)}'`)).length === 0);
  await join(U(31));
  const notes = await q(`SELECT user_id, body FROM notifications WHERE type = 'group_full'`);
  ok("sardorga kuniga bir marta xabar", notes.length === 1 && notes[0].user_id === S && notes[0].body === '30', JSON.stringify(notes));
  ok("eski join_group — group_full", (await err(U(32), `SELECT * FROM join_group('${g.invite_code}')`)).includes('group_full'));

  // So'rov rejimi: to'la — so'rov ham yaratilmaydi; tasdiqlash ham to'xtaydi
  await as(S, `SELECT set_group_join_mode('${g.id}', 'request')`).catch(async () => {
    await q(`UPDATE groups SET join_mode = 'request' WHERE id = '${g.id}'`);
  });
  ok("so'rov rejimida ham full", (await join(U(33))).status === 'full');
  await as(S, `SELECT kick_member('${g.id}', '${U(0)}')`);
  ok("joy bo'shadi — so'rov ketdi", (await join(U(34))).status === 'requested');
  ok("yana biri ham so'radi", (await join(U(35))).status === 'requested');
  const reqs = await q(`SELECT id, user_id FROM group_join_requests WHERE group_id = '${g.id}' AND status = 'pending' ORDER BY created_at`);
  await as(S, `SELECT decide_join_request('${reqs[0].id}', true)`);
  ok("tasdiqlangani qo'shildi", (await q(`SELECT 1 FROM group_members WHERE group_id = '${g.id}' AND user_id = '${reqs[0].user_id}'`)).length === 1);
  ok("to'lganda tasdiqlash — group_full", (await err(S, `SELECT decide_join_request('${reqs[1].id}', true)`)).includes('group_full'));
  ok("so'rov kutishda qoldi", (await q(`SELECT status FROM group_join_requests WHERE id = '${reqs[1].id}'`))[0].status === 'pending');

  // Star — 200
  await q(`UPDATE profiles SET has_star = true, star_expires_at = now() + interval '10 days' WHERE id = '${S}'`);
  const cap2 = (await as(U(5), `SELECT group_capacity('${g.id}') c`))[0].c;
  ok("Star — 200", cap2.limit === 200 && cap2.star === true);
  await as(S, `SELECT decide_join_request('${reqs[1].id}', true)`);
  ok("Star bilan qo'shildi", (await q(`SELECT count(*)::int n FROM group_members WHERE group_id = '${g.id}'`))[0].n === 31);

  // Star tugadi — hech kim chiqmaydi, yangisi kirmaydi
  await q(`UPDATE profiles SET star_expires_at = now() - interval '1 day' WHERE id = '${S}'`);
  ok("31 a'zo qoldi", (await q(`SELECT count(*)::int n FROM group_members WHERE group_id = '${g.id}'`))[0].n === 31);
  await q(`UPDATE groups SET join_mode = 'open' WHERE id = '${g.id}'`);
  ok("Star tugagach — full", (await join(U(33))).status === 'full');

  done();
});
