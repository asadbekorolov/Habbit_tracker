// 077: ota-ona ko'rinishi (rozilik kodi, ulanish, farzand hisoboti).
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("077: ota-ona ko'rinishi", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const T = id(1), K = id(2), K2 = id(3), P = id(4), X = id(5);

  await db.exec(`INSERT INTO profiles (id, username, full_name) VALUES ('${T}','t','Ustoz'), ('${K}','k','Ali Valiyev'), ('${K2}','k2','Vali'), ('${P}','p','Ona'), ('${X}','x','Begona');`);
  await db.exec(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('077')); // idempotent

  const { as, err, q } = roles(db);
  const today = (await q(`SELECT tashkent_today()::text d`))[0].d;

  // Sinf guruhi + do'stlar guruhi
  const cls = (await as(T, `SELECT * FROM create_group('7-A')`))[0];
  await as(T, `SELECT set_group_kind('${cls.id}', 'class')`);
  const fr = (await as(K, `SELECT * FROM create_group('Do''stlar')`))[0];
  for (const u of [K, K2]) await as(u, `SELECT * FROM join_group('${cls.invite_code}')`);
  const h = (await as(T, `SELECT * FROM create_group_habit('${cls.id}', 'Kitob', 'Book', 'positive', 1, '', 'auto')`))[0];
  await as(K, `SELECT * FROM log_group_habit('${h.id}', '${cls.id}', '${today}', true, 1, '', NULL)`);
  await as(K2, `SELECT * FROM log_group_habit('${h.id}', '${cls.id}', '${today}', true, 1, '', NULL)`);

  // --- Kod ---
  const inv = (await as(K, `SELECT * FROM create_guardian_invite()`))[0];
  ok("10 belgili kod, 48 soat", /^[0-9A-F]{10}$/.test(inv.code) && new Date(inv.expires_at) > new Date(Date.now() + 47 * 3600e3));
  ok("begona kodni ko'rmaydi", (await as(X, `SELECT code FROM guardian_invites`)).length === 0);
  ok("o'z kodi — self", (await as(K, `SELECT accept_guardian_invite('${inv.code}') r`))[0].r.status === 'self');
  ok("noto'g'ri kod — invalid", (await as(P, `SELECT accept_guardian_invite('ABCDEF0123') r`))[0].r.status === 'invalid');
  ok("hisobot ulanmasdan — not_guardian", (await err(P, `SELECT guardian_child_report('${K}')`)).includes('not_guardian'));

  const r = (await as(P, `SELECT accept_guardian_invite('${inv.code.toLowerCase().slice(0, 5)}-${inv.code.slice(5)}') r`))[0].r;
  ok("kichik harf va chiziqcha bilan ham — linked", r.status === 'linked' && r.student_id === K, JSON.stringify(r));
  ok("o'quvchiga xabar", (await q(`SELECT body FROM notifications WHERE type = 'guardian_linked' AND user_id = '${K}'`)).map((x) => x.body).join() === 'Ona');
  ok("kod bir martalik", (await as(X, `SELECT accept_guardian_invite('${inv.code}') r`))[0].r.status === 'invalid');
  ok("to'g'ridan-to'g'ri yozib bo'lmaydi", (await err(X, `INSERT INTO guardian_links (student_id, guardian_id) VALUES ('${K2}', '${X}')`)).length > 0);

  // Yangi kod eskisini bekor qiladi
  const i1 = (await as(K2, `SELECT * FROM create_guardian_invite()`))[0];
  const i2 = (await as(K2, `SELECT * FROM create_guardian_invite()`))[0];
  ok("eski kod bekor", (await as(X, `SELECT accept_guardian_invite('${i1.code}') r`))[0].r.status === 'invalid');
  ok("yangisi ishlaydi", (await as(X, `SELECT accept_guardian_invite('${i2.code}') r`))[0].r.status === 'linked');

  // --- Ro'yxatlar ---
  const pl = (await as(P, `SELECT my_guardian_links() r`))[0].r;
  ok("ota-ona: 1 farzand", pl.children.length === 1 && pl.children[0].name === 'Ali Valiyev' && pl.guardians.length === 0);
  const kl = (await as(K, `SELECT my_guardian_links() r`))[0].r;
  ok("o'quvchi: 1 ota-ona", kl.guardians.length === 1 && kl.guardians[0].name === 'Ona');

  // --- Hisobot ---
  const rep = (await as(P, `SELECT guardian_child_report('${K}', 7) r`))[0].r;
  ok("faqat sinf guruhi", rep.groups.length === 1 && rep.groups[0].id === cls.id, JSON.stringify(rep.groups.map((g) => g.name)));
  ok("odat va farzand belgisi", rep.groups[0].habits.length === 1 && rep.groups[0].logs.length === 1
    && rep.groups[0].logs[0].status === 'auto' && rep.groups[0].logs[0].date === today, JSON.stringify(rep.groups[0].logs));
  ok("davr 7 kun", rep.from === (await q(`SELECT (tashkent_today() - 6)::text d`))[0].d);
  ok("boshqa bolaning hisoboti — not_guardian", (await err(P, `SELECT guardian_child_report('${K2}')`)).includes('not_guardian'));

  // --- Uzish ---
  ok("begona uza olmaydi", (await err(X, `SELECT remove_guardian_link('${kl.guardians[0].link_id}')`)).includes('link_not_found'));
  await as(K, `SELECT remove_guardian_link('${kl.guardians[0].link_id}')`);
  ok("o'quvchi uzdi — hisobot yopildi", (await err(P, `SELECT guardian_child_report('${K}')`)).includes('not_guardian'));

  // --- Taxmin qilishdan himoya ---
  for (let i = 0; i < 9; i++) await as(P, `SELECT accept_guardian_invite('00000000${i}0')`);
  ok("10 ta noto'g'ri urinish — too_many_attempts", (await err(P, `SELECT accept_guardian_invite('${i2.code}')`)).includes('too_many_attempts'));

  done();
});
