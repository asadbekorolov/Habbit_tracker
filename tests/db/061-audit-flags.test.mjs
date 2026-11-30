// 061: halollik auditi flaglari — faqat RPC orqali, tekshiruvlar va RLS
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrate, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test('061: habit_audit_flags — yozish, tekshiruvlar, himoya', async () => {
  const db = await createDb();
  const { ok, done } = checker();
  const A = id(1), B = id(2), BAN = id(3), HA = id(11), HB = id(21);

  await migrate(db, ['047']);
  await db.exec(`INSERT INTO profiles (id, username, display_name) VALUES ('${A}','ali','Ali'), ('${B}','bek','Bek'), ('${BAN}','ban','Ban');
    UPDATE profiles SET is_banned = true WHERE id = '${BAN}';
    INSERT INTO habits (id, user_id, name, type) VALUES ('${HA}','${A}','Yugurish','positive'), ('${HB}','${B}','Kitob','positive');`);
  await migrate(db, ['061', '061']); // ikki marta: idempotent

  const { as, err, q } = roles(db);
  const today = (await q(`SELECT (now() AT TIME ZONE 'Asia/Tashkent')::date::text d`))[0].d;
  const old = (await q(`SELECT ((now() AT TIME ZONE 'Asia/Tashkent')::date - 8)::text d`))[0].d;
  const call = (uid, flags) => as(uid, `SELECT report_audit_flags('${JSON.stringify(flags).replace(/'/g, "''")}'::jsonb) n`);

  const burst = { kind: 'BURST_CHECK', date: today, key: `BURST_CHECK:${today}:1764500000000`, details: { count: 4, seconds: 3, at: '23:56', habits: [HA] } };
  const conflict = { kind: 'DISTRACTION_CONFLICT', date: today, habit_id: HA, key: `DISTRACTION_CONFLICT:${today}:${HA}`, details: { minutes: 40, apps: ['Instagram 40'] } };

  ok('ikki flag yozildi', (await call(A, [burst, conflict]))[0].n === 2);
  ok('takror yuborilsa — yozilmaydi', (await call(A, [burst, conflict]))[0].n === 0);
  const rows = await as(A, `SELECT kind, habit_id, details FROM habit_audit_flags ORDER BY kind`);
  ok("egasi o'z flaglarini ko'radi", rows.length === 2 && rows[1].habit_id === HA && rows[0].details.count === 4, JSON.stringify(rows));
  ok("B A'ning flaglarini ko'rmaydi", (await as(B, `SELECT count(*)::int n FROM habit_audit_flags`))[0].n === 0);

  // Tekshiruvlar
  ok("noma'lum tur", (await err(A, `SELECT report_audit_flags('[{"kind":"HACK","date":"${today}","key":"HACK:1"}]'::jsonb)`)).includes('invalid_kind'));
  ok('8 kun oldingi sana', (await err(A, `SELECT report_audit_flags('[{"kind":"BURST_CHECK","date":"${old}","key":"BURST_CHECK:x"}]'::jsonb)`)).includes('invalid_date'));
  ok("noto'g'ri sana", (await err(A, `SELECT report_audit_flags('[{"kind":"BURST_CHECK","date":"abc","key":"BURST_CHECK:x"}]'::jsonb)`)).includes('invalid_date'));
  ok("kalit turi bilan boshlanmasa", (await err(A, `SELECT report_audit_flags('[{"kind":"BURST_CHECK","date":"${today}","key":"LATE_NIGHT_DUMP:x"}]'::jsonb)`)).includes('invalid_key'));
  ok("kalitda ruxsatsiz belgi", (await err(A, `SELECT report_audit_flags('[{"kind":"BURST_CHECK","date":"${today}","key":"BURST_CHECK:<x>"}]'::jsonb)`)).includes('invalid_key'));
  ok("begona odat", (await err(A, `SELECT report_audit_flags('[{"kind":"DISTRACTION_CONFLICT","date":"${today}","habit_id":"${HB}","key":"DISTRACTION_CONFLICT:${today}:${HB}"}]'::jsonb)`)).includes('habit_not_owned'));
  ok('juda katta tafsilot', (await err(A, `SELECT report_audit_flags(jsonb_build_array(jsonb_build_object('kind','BURST_CHECK','date','${today}','key','BURST_CHECK:big','details',jsonb_build_object('x', repeat('a', 3000)))))`)).includes('invalid_details'));
  ok("50 tadan ko'p", (await err(A, `SELECT report_audit_flags((SELECT jsonb_agg(jsonb_build_object('kind','BURST_CHECK','date','${today}','key','BURST_CHECK:' || g)) FROM generate_series(1,51) g))`)).includes('too_many_flags'));
  ok('massiv emas', (await err(A, `SELECT report_audit_flags('{"kind":"BURST_CHECK"}'::jsonb)`)).includes('invalid_flags'));
  ok('bloklangan foydalanuvchi', (await err(BAN, `SELECT report_audit_flags('[]'::jsonb)`)).includes('banned'));
  ok("xato bo'lsa hech narsa yozilmaydi (tranzaksiya)", (await err(A, `SELECT report_audit_flags('[{"kind":"LATE_NIGHT_DUMP","date":"${today}","key":"LATE_NIGHT_DUMP:${today}"},{"kind":"HACK"}]'::jsonb)`)) !== '' &&
    (await as(A, `SELECT count(*)::int n FROM habit_audit_flags WHERE kind = 'LATE_NIGHT_DUMP'`))[0].n === 0);

  // To'g'ridan-to'g'ri yozish / o'zgartirish / o'chirish taqiqlangan
  ok("INSERT taqiqlangan", (await err(A, `INSERT INTO habit_audit_flags (user_id, flag_date, kind, dedupe_key) VALUES ('${A}', current_date, 'BURST_CHECK', 'BURST_CHECK:z')`)).includes('permission denied'));
  ok("UPDATE taqiqlangan", (await err(A, `UPDATE habit_audit_flags SET details = '{}'::jsonb`)).includes('permission denied'));
  ok("DELETE taqiqlangan (flagni o'chirib bo'lmaydi)", (await err(A, `DELETE FROM habit_audit_flags`)).includes('permission denied'));
  ok('anon RPC chaqira olmaydi', !(await q(`SELECT has_function_privilege('anon','public.report_audit_flags(jsonb)','execute') p`))[0].p);
  ok('flaglar joyida', (await q(`SELECT count(*)::int n FROM habit_audit_flags`))[0].n === 2);

  done();
});
