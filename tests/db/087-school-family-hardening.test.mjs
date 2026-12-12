// 087: guruh kodini taxmin qilish chegarasi, ota-ona profilni ko'rmaydi,
// voyaga yetmagan ota-ona bo'lmaydi, maktabga sinf ulash cheklovlari,
// kichik sinf foizi yashirin
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test('087: maktab va oila xavfsizligi', async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const X = id(1), K = id(2), P = id(3), M = id(4), D = id(5), T1 = id(6), T2 = id(7), S1 = id(8);

  await db.exec(`CREATE TABLE IF NOT EXISTS followers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), follower_id uuid, following_id uuid,
      created_at timestamptz DEFAULT now(), UNIQUE (follower_id, following_id));
    ALTER TABLE followers ENABLE ROW LEVEL SECURITY;
    GRANT SELECT, INSERT, DELETE ON followers TO authenticated;
    ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();`);
  await db.exec(`INSERT INTO profiles (id, username, full_name) VALUES
    ('${X}','x','Begona'), ('${K}','k','Farzand'), ('${P}','p','Ota'), ('${M}','m','Yosh'),
    ('${D}','d','Direktor'), ('${T1}','t1','Ustoz 1'), ('${T2}','t2','Ustoz 2'), ('${S1}','s1','Oquvchi')`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('087')); // idempotent

  const { as, err, q } = roles(db);
  const y = new Date().getFullYear();
  await q(`UPDATE profiles SET birth_year = ${y - 12} WHERE id IN ('${K}', '${M}')`);
  await q(`UPDATE profiles SET birth_year = ${y - 40} WHERE id = '${P}'`);

  // --- 1. Guruh kodini taxmin qilish ---
  const r1 = (await as(X, `SELECT join_or_request_group('ZZZZZZZZ') r`))[0].r;
  ok("noto'g'ri kod — invalid holat", r1.status === 'invalid');
  ok('urinish saqlandi', (await q(`SELECT count(*)::int n FROM group_code_attempts WHERE user_id = '${X}'`))[0].n === 1);
  await q(`INSERT INTO group_code_attempts (user_id) SELECT '${X}' FROM generate_series(1, 19)`);
  ok('21-urinish — too_many_attempts', /too_many_attempts/.test(await err(X, `SELECT join_or_request_group('ZZZZZZZZ')`)));
  ok('eski join_group ham chegarada', /too_many_attempts/.test(await err(X, `SELECT * FROM join_group('ZZZZZZZZ')`)));
  ok('urinishlar jadvali yopiq', /permission denied/.test(await err(X, `SELECT * FROM group_code_attempts`)));
  const g0 = (await as(T1, `SELECT * FROM create_group('Ochiq')`))[0];
  ok("to'g'ri kod bilan kirish ishlaydi", (await as(S1, `SELECT join_or_request_group('${g0.invite_code}') r`))[0].r.status === 'joined');

  // --- 2–3. Ota-ona ---
  const inv = (await as(K, `SELECT * FROM create_guardian_invite()`))[0];
  ok('16 yoshgacha ota-ona bo\'la olmaydi', /minor_guardian/.test(await err(M, `SELECT accept_guardian_invite('${inv.code}')`)));
  ok('ota ulanadi', (await as(P, `SELECT accept_guardian_invite('${inv.code}') r`))[0].r.status === 'linked');
  ok("ota farzandning yopiq profil qatorini ko'rmaydi",
    (await as(P, `SELECT count(*)::int n FROM profiles WHERE id = '${K}'`))[0].n === 0);
  ok('ota hisobotni ko\'radi', (await err(P, `SELECT guardian_child_report('${K}')`)) === '');

  // --- 4. Maktabga sinf ulash ---
  const inst = (await as(D, `SELECT * FROM create_institution('12-maktab')`))[0];
  const mk = async (T, name) => {
    const g = (await as(T, `SELECT * FROM create_group('${name}')`))[0];
    await as(T, `SELECT set_group_kind('${g.id}', 'class')`);
    return g;
  };
  const c1 = await mk(T1, '7-A');
  await as(S1, `SELECT join_or_request_group('${c1.invite_code}')`);
  await q(`UPDATE group_members SET role = 'admin' WHERE group_id = '${c1.id}' AND user_id = '${S1}'`);
  ok('yordamchi sardor ulay olmaydi', /not_group_admin/.test(await err(S1, `SELECT attach_class_to_institution('${c1.id}', '${inst.code}')`)));
  ok('egasi ulaydi', (await as(T1, `SELECT attach_class_to_institution('${c1.id}', '${inst.code}') r`))[0].r.status === 'attached');
  for (let i = 0; i < 9; i++) {
    const g = await mk(T1, `S${i}`);
    await as(T1, `SELECT attach_class_to_institution('${g.id}', '${inst.code}')`);
  }
  const extra = await mk(T1, 'Ortiqcha');
  ok("bitta o'qituvchi 10 tadan ortiq — teacher_class_limit",
    /teacher_class_limit/.test(await err(T1, `SELECT attach_class_to_institution('${extra.id}', '${inst.code}')`)));

  // --- 5. Kichik sinf foizi ---
  const c2 = await mk(T2, '7-B');
  await as(T2, `SELECT attach_class_to_institution('${c2.id}', '${inst.code}')`);
  const ov = (await as(T2, `SELECT institution_overview('${inst.id}', 7) r`))[0].r;
  const a = ov.classes.find((c) => c.group_id === c1.id);
  const b = ov.classes.find((c) => c.group_id === c2.id);
  ok("begona kichik sinf — yashirin", a && a.hidden === true && a.planned === 0, JSON.stringify(a));
  ok("o'z sinfi — ochiq", b && b.hidden === false, JSON.stringify(b));

  // --- 6. Jadval huquqlari ---
  ok("guardian_links ga yozib bo'lmaydi", /permission denied/.test(await err(P, `DELETE FROM guardian_links`)));

  done();
});
