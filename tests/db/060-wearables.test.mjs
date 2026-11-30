// 060: 2D personaj — jins ustuni, kiyim katalogi, sotib olish va kiyish
// Ishga tushirish: npm run test:db
import { test } from 'node:test';
import { createDb, migrate, roles, checker } from './harness.mjs';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

test('060: kiyimlar — sotib olish, kiyish, himoyalar va jins', async () => {
  const db = await createDb();
  const { ok, done } = checker();
  const A = id(1), B = id(2), BAN = id(3);

  await migrate(db, ['047']);
  await db.exec(`INSERT INTO profiles (id, username, display_name, coins) VALUES
      ('${A}','ali','Ali',500), ('${B}','bek','Bek',50), ('${BAN}','ban','Ban',1000);
    UPDATE profiles SET is_banned = true WHERE id = '${BAN}';`);
  await migrate(db, ['060', '060']); // ikki marta: idempotent

  const { as, err, q } = roles(db);

  // Katalog
  const items = await q(`SELECT id, slot, price FROM wearable_items ORDER BY slot, sort_order`);
  ok('katalogda 10 ta kiyim, 4 slot', items.length === 10 && new Set(items.map((i) => i.slot)).size === 4, JSON.stringify(items));
  ok('katalog mijozga o\'qiladi', (await as(A, `SELECT count(*)::int n FROM wearable_items`))[0].n === 10);

  // Boshlang'ich holat
  const empty = (await as(A, `SELECT get_my_wearables() r`))[0].r;
  ok("boshida hech narsa yo'q, slotlar bo'sh", empty.owned.length === 0 && empty.loadout.head === null && empty.loadout.shoes === null, JSON.stringify(empty));

  // Sotib olish
  const r1 = (await as(A, `SELECT purchase_wearable('shoes_neon') r`))[0].r;
  ok('neon krossovka 350 tanga, darhol kiyildi', r1.coins === 150 && r1.loadout.shoes === 'shoes_neon', JSON.stringify(r1));
  ok('narx daftarga yozildi', (await q(`SELECT price_paid FROM user_wearables WHERE user_id='${A}' AND item_id='shoes_neon'`))[0].price_paid === 350);
  ok("qayta sotib olib bo'lmaydi", (await err(A, `SELECT purchase_wearable('shoes_neon')`)).includes('already_owned'));
  ok('tanga yetmasa — insufficient_coins', (await err(B, `SELECT purchase_wearable('top_hoodie')`)).includes('insufficient_coins'));
  ok('B balansi o\'zgarmadi', (await q(`SELECT coins FROM profiles WHERE id='${B}'`))[0].coins === 50);
  ok("noma'lum kiyim — unknown_item", (await err(A, `SELECT purchase_wearable('frame_gold')`)).includes('unknown_item'));
  ok('bloklangan foydalanuvchi sotib ololmaydi', (await err(BAN, `SELECT purchase_wearable('head_cap')`)).includes('banned'));

  const r2 = (await as(A, `SELECT purchase_wearable('head_cap') r`))[0].r;
  ok('kepka: boshqa slot saqlanadi', r2.coins === 30 && r2.loadout.head === 'head_cap' && r2.loadout.shoes === 'shoes_neon', JSON.stringify(r2));

  // Kiyish / yechish
  const off = (await as(A, `SELECT equip_wearable('head', NULL) r`))[0].r;
  ok('yechish: bosh bo\'sh, oyoq qoldi', off.head === null && off.shoes === 'shoes_neon', JSON.stringify(off));
  const on = (await as(A, `SELECT equip_wearable('head', 'head_cap') r`))[0].r;
  ok('qayta kiyish', on.head === 'head_cap', JSON.stringify(on));
  ok("sotib olinmagan kiyimni kiyib bo'lmaydi", (await err(A, `SELECT equip_wearable('top', 'top_hoodie')`)).includes('not_owned'));
  ok("boshqa slotga kiyib bo'lmaydi", (await err(A, `SELECT equip_wearable('top', 'head_cap')`)).includes('invalid_slot'));
  ok("noto'g'ri slot", (await err(A, `SELECT equip_wearable('hands', NULL)`)).includes('invalid_slot'));

  const mine = (await as(A, `SELECT get_my_wearables() r`))[0].r;
  ok("get_my_wearables: 2 ta kiyim va to'plam", mine.owned.length === 2 && mine.loadout.head === 'head_cap', JSON.stringify(mine));
  ok("B A'ning kiyimlarini ko'rmaydi", (await as(B, `SELECT count(*)::int n FROM user_wearables`))[0].n === 0 && (await as(B, `SELECT count(*)::int n FROM user_loadout`))[0].n === 0);

  // To'g'ridan-to'g'ri yozish taqiqlangan
  ok("user_wearables ga yozib bo'lmaydi", (await err(B, `INSERT INTO user_wearables (user_id, item_id, price_paid) VALUES ('${B}','top_hoodie',0)`)).includes('permission denied'));
  ok("user_loadout ga yozib bo'lmaydi", (await err(A, `UPDATE user_loadout SET slot_top = 'top_hoodie' WHERE user_id = '${A}'`)).includes('permission denied'));
  ok("katalog narxini o'zgartirib bo'lmaydi", (await err(A, `UPDATE wearable_items SET price = 1`)).includes('permission denied'));
  ok('anon RPC chaqira olmaydi', !(await q(`SELECT has_function_privilege('anon','public.purchase_wearable(text)','execute') p`))[0].p);

  // Jins
  await as(A, `UPDATE profiles SET gender = 'female' WHERE id = '${A}'`);
  ok("o'z jinsini yozadi", (await q(`SELECT gender FROM profiles WHERE id='${A}'`))[0].gender === 'female');
  ok("noto'g'ri qiymat rad etiladi", (await err(A, `UPDATE profiles SET gender = 'x' WHERE id = '${A}'`)).includes('profiles_gender_check'));
  ok("boshqalarning jinsi ko'rinmaydi", (await err(B, `SELECT gender FROM profiles WHERE id = '${A}'`)).includes('permission denied'));
  ok('get_my_profile jinsni qaytaradi', (await as(A, `SELECT get_my_profile() p`))[0].p.gender === 'female');

  done();
});
