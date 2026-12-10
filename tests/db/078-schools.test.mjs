// 078: muassasa qatlami (maktab kodi, sinfni ulash, sinflar reytingi).
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrationFiles, readMigration, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test("078: muassasa qatlami", async () => {
  const db = await createDb({ authUsers: true, feedback: true });
  const { ok, done } = checker();
  const D = id(1), T1 = id(2), T2 = id(3), K1 = id(4), K2 = id(5), K3 = id(6);

  await db.exec(`INSERT INTO profiles (id, username, full_name) VALUES ('${D}','d','Direktor'), ('${T1}','t1','Ustoz 1'), ('${T2}','t2','Ustoz 2'), ('${K1}','k1','Ali'), ('${K2}','k2','Vali'), ('${K3}','k3','Soli');`);
  await db.exec(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();`);
  for (const f of migrationFiles().filter((f) => Number(f.slice(0, 3)) >= 47)) await db.exec(readMigration(f));
  await db.exec(readMigration('078')); // idempotent

  const { as, err, q } = roles(db);
  const today = (await q(`SELECT tashkent_today()::text d`))[0].d;

  const mkClass = async (T, name, kids) => {
    const g = (await as(T, `SELECT * FROM create_group('${name}')`))[0];
    await as(T, `SELECT set_group_kind('${g.id}', 'class')`);
    for (const k of kids) await as(k, `SELECT * FROM join_group('${g.invite_code}')`);
    const h = (await as(T, `SELECT * FROM create_group_habit('${g.id}', 'Kitob', 'Book', 'positive', 1, '', 'auto')`))[0];
    return { g, h };
  };
  const A = await mkClass(T1, '7-A', [K1, K2]);
  const B = await mkClass(T2, '7-B', [K3]);
  const fr = (await as(T1, `SELECT * FROM create_group('Do''stlar')`))[0];
  await as(K1, `SELECT * FROM log_group_habit('${A.h.id}', '${A.g.id}', '${today}', true, 1, '', NULL)`);
  await as(K3, `SELECT * FROM log_group_habit('${B.h.id}', '${B.g.id}', '${today}', true, 1, '', NULL)`);

  // --- Maktab ---
  ok("nom qisqa — invalid_name", (await err(D, `SELECT * FROM create_institution(' x ')`)).includes('invalid_name'));
  const inst = (await as(D, `SELECT * FROM create_institution('  12-maktab  ')`))[0];
  ok("8 belgili kod, nom tozalangan", /^[0-9A-F]{8}$/.test(inst.code) && inst.name === '12-maktab');
  ok("boshqalar jadvalni ko'rmaydi", (await as(T1, `SELECT id FROM institutions`)).length === 0);
  ok("to'g'ridan-to'g'ri yozib bo'lmaydi", (await err(T1, `INSERT INTO institutions (name, owner_id, code) VALUES ('X', '${T1}', 'AAAAAAAA')`)).length > 0);

  // --- Ulash ---
  ok("o'quvchi ulay olmaydi", (await err(K1, `SELECT attach_class_to_institution('${A.g.id}', '${inst.code}')`)).includes('not_group_admin'));
  ok("do'stlar guruhi — not_class", (await err(T1, `SELECT attach_class_to_institution('${fr.id}', '${inst.code}')`)).includes('not_class'));
  ok("noto'g'ri kod — invalid", (await as(T1, `SELECT attach_class_to_institution('${A.g.id}', 'FFFF0000') r`))[0].r.status === 'invalid');
  const r = (await as(T1, `SELECT attach_class_to_institution('${A.g.id}', '${inst.code.toLowerCase().slice(0, 4)}-${inst.code.slice(4)}') r`))[0].r;
  ok("ulandi", r.status === 'attached' && r.institution.name === '12-maktab', JSON.stringify(r));
  ok("direktorga xabar", (await q(`SELECT body FROM notifications WHERE type = 'school_class_joined' AND user_id = '${D}'`)).map((x) => x.body).join() === '7-A');
  await as(T2, `SELECT attach_class_to_institution('${B.g.id}', '${inst.code}')`);
  ok("sardor maktabni ko'radi", (await as(T1, `SELECT group_institution('${A.g.id}') r`))[0].r?.name === '12-maktab');

  // --- Reyting ---
  const ov = (await as(D, `SELECT institution_overview('${inst.id}', 7) r`))[0].r;
  ok("direktor: 2 sinf, kod bor", ov.is_owner && ov.code === inst.code && ov.classes.length === 2, JSON.stringify(ov));
  const a = ov.classes.find((c) => c.name === '7-A'), b = ov.classes.find((c) => c.name === '7-B');
  ok("7-A: 2 o'quvchi (ustozsiz), bugun 1/2", a.members === 2 && a.today_planned === 2 && a.today_done === 1 && a.planned === 2 && a.done === 1, JSON.stringify(a));
  ok("7-B: 1/1", b.members === 1 && b.today_done === 1 && b.planned === 1);
  ok("davr 7 kun", ov.from === (await q(`SELECT (tashkent_today() - 6)::text d`))[0].d);
  const ov1 = (await as(T1, `SELECT institution_overview('${inst.id}') r`))[0].r;
  ok("ustoz: reyting bor, kod yo'q, o'z sinfi belgilangan", !ov1.is_owner && ov1.code === null && ov1.classes.find((c) => c.mine).name === '7-A');
  ok("o'quvchi ko'rmaydi", (await err(K1, `SELECT institution_overview('${inst.id}')`)).includes('not_institution_member'));
  const mi = (await as(T1, `SELECT my_institutions() r`))[0].r;
  ok("ustoz ro'yxati", mi.length === 1 && mi[0].is_owner === false && mi[0].code === null && Number(mi[0].classes) === 2, JSON.stringify(mi));
  ok("o'quvchi ro'yxati bo'sh", (await as(K1, `SELECT my_institutions() r`))[0].r.length === 0);

  // --- Uzish, kod, o'chirish ---
  ok("begona uza olmaydi", (await err(T1, `SELECT detach_class_from_institution('${B.g.id}')`)).includes('not_allowed'));
  await as(D, `SELECT detach_class_from_institution('${B.g.id}')`);
  ok("uzilgan sinf ustozi ko'rmaydi", (await err(T2, `SELECT institution_overview('${inst.id}')`)).includes('not_institution_member'));
  const re = (await as(D, `SELECT * FROM reset_institution_code('${inst.id}')`))[0];
  ok("eski kod bekor", re.code !== inst.code && (await as(T2, `SELECT attach_class_to_institution('${B.g.id}', '${inst.code}') r`))[0].r.status === 'invalid');
  ok("faqat egasi kodni yangilaydi", (await err(T1, `SELECT reset_institution_code('${inst.id}')`)).includes('not_institution_owner'));
  ok("nom o'zgardi", (await as(D, `SELECT * FROM rename_institution('${inst.id}', '12-IDUM')`))[0].name === '12-IDUM');
  await as(D, `SELECT delete_institution('${inst.id}')`);
  ok("o'chirildi — sinf qoldi, uzildi", (await q(`SELECT institution_id FROM groups WHERE id = '${A.g.id}'`))[0].institution_id === null);

  for (let i = 0; i < 2; i++) await as(D, `SELECT * FROM create_institution('M${i}')`);
  await as(D, `SELECT * FROM create_institution('M2')`);
  ok("3 tadan ko'p emas", (await err(D, `SELECT * FROM create_institution('M3')`)).includes('institution_limit'));

  // --- Taxmindan himoya ---
  for (let i = 0; i < 9; i++) await as(T2, `SELECT attach_class_to_institution('${B.g.id}', '0000000${i}')`);
  ok("10 noto'g'ri urinish — too_many_attempts", (await err(T2, `SELECT attach_class_to_institution('${B.g.id}', '00000009')`)).includes('too_many_attempts'));

  done();
});
