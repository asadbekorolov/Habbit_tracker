# Personaj ritmi va Danj rejimi — loyiha (2026-12)

Holat: **faqat loyiha, kod yozilmagan.** Ommaga chiqarishdan keyingi bosqichlar
uchun. Chiqarish tartibi (foydalanuvchi qarori, 2026-12-12): avval oddiy
funksiyalar, personaj kuchlari va Danj — keyin, foydalanuvchilar fikriga qarab.

## 0. Hozir bor poydevor

| Nima | Qayerda |
|---|---|
| 4 kuch: Kuch, Tezlik, Chidamlilik, Iroda; umumiy Quvvat | `_character_stats(uid)` — 062, faqat server |
| Formulasi | har kuch = 10 + daraja/2 + 4·√(30 kunlik bajarilgan odatlar) + kiyim + kuchaytirgich (≤ 15) |
| Odat → kuch turi | `_habit_stat_kind` (server) = `habitStatKind` (`src/utils/characterStats.ts`) |
| Soatlik kuchaytirgichlar (hozir "skill" deb ataladi) | `user_skills`, `purchase_skill` |
| Animatsiyalar: `punch`, `hit`, `guard`, `rest`, `stretch`, `celebrate` | `src/features/avatar3d/clips.ts` |
| Kunlik tanga byudjeti (60) va chegaralar | 083 |

Taklif qilingan 3 stat (STR / AGI / VIT) o'rniga mavjud 4 tasi qoladi: Iroda
yomon odatdan tiyilishni ifodalaydi, uni olib tashlash 062 hisobini buzadi.

Eslatma: 1v1 duel xatolar sababli olib tashlangan (015). Danj — boshqa
tuzilma: raqib odam emas, natijani bitta server funksiyasi hisoblaydi.

## 1. Yagona qoida

**O'yinga kirish huquqi faqat real hayotdan keladi.** Ritm faqat ko'rsatadi,
Danj faqat odatlar bergan kalit bilan ochiladi. Kalit tangaga ham, pulga ham
sotilmaydi. Shunda ilova markazida odatlar, oylik matritsa va zanjir qoladi.

## 2. Yo'nalish A — tabiiy ritm

Foydalanuvchidan hech narsa talab qilinmaydi: tugma, boqish, uxlatish yo'q.
Holat har ochilishda hisoblanadi, bazaga yozilmaydi.

Kirish signallari: soat (Toshkent), bugungi reja bajarilishi (%), oxirgi faol
kun, (bo'lsa) uyqu va ekran vaqti.

| Holat | Shart | Ko'rinish |
|---|---|---|
| Uyqu | 23:00–06:00 | `rest` / yangi `sleep`; ilova ochilsa sokin, tanbehsiz |
| Uyg'onish | 06:00–10:00 | `stretch`, tetik |
| Faol kun | kunduz | navbatdagi odat harakati (hozirgi mantiq) |
| To'q / quvvatli | bugungi reja ≥ 80% | tik qomat, tez harakat |
| Quvvati past | 2+ kun tanaffus | sekin, yangi `tired`; jazo va tanga yo'qotish yo'q |
| Kech qolgan | 00:30 dan keyin faollik | esnash; matn yo'q yoki bitta xolis satr |

"Ovqatlanish" = quvvat ko'rsatkichi (0–100): so'nggi 3 kunlik bajarilish
o'rtachasi. Faqat ko'rinishga ta'sir qiladi, Danj kuchiga emas (kuch 30 kunlik
hisobda allaqachon bor — ikki marta jazolamaslik uchun).

Fayllar: `src/utils/characterRhythm.ts` (sof funksiya + test),
`clips.ts` ga 2 ta klip, `AvatarStage.tsx` da ulash, i18n.

## 3. Yo'nalish B — Danj

### Kalit

- Bugungi reja 50% — 1 ta, 100% — yana 1 ta. Zaxira ≤ 3.
- `get_dungeon_state` ichida beriladi (odat belgilash yo'liga tegilmaydi).
- Bitta yurish = 1 kalit. Yutqazilsa kalit sarflanadi, boshqa jazo yo'q.

### Jang (1-versiya)

Server hisoblaydi, telefon faqat jurnalni animatsiya bilan ko'rsatadi.

| Kuch | Jangdagi vazifasi |
|---|---|
| Kuch | zarba kuchi |
| Chidamlilik | jon (HP) |
| Tezlik | birinchi urish, chap berish |
| Iroda | kuchli zarba ehtimoli |

O'yinchining yagona qarori — har qavat oldidan uslub: **Zarba**, **Qalqon**,
**Tezkor**. Har mahluqning bitta zaif tomoni bor (to'g'ri uslub — ustunlik).

| Qavat | Mahluq | Xususiyati | Zaifligi |
|---|---|---|---|
| 1 | Dangasalik Soyasi | joni ko'p, sekin | Tezkor |
| 2 | Chalg'ish Ruhi | chap beradi | Qalqon |
| 3 | Kechikish Golemi | zirhli | Zarba |
| 4 | Boss | uchalasini almashtiradi | uslubni almashtirish |

5 ta danj, har birida tavsiya etilgan Quvvat. Sonlar balans simulyatsiyasi
(1000 jang) bilan sozlanadi; hozirgi formulada yangi foydalanuvchi ≈ 45,
faol foydalanuvchi ≈ 150.

### Mukofot

- **Profil XP berilmaydi** — global reyting real intizomni o'lchashi kerak.
- Alohida **Ovchi darajasi** (E → S), faqat danjdan.
- Tanga: birinchi yutuq — bir martalik; takror — kunlik chegara (≈ 15),
  083 dagi 60 tangalik byudjet ichida.
- Boss'dan doimiy jang mahoratlari, 2 ta o'rin.
- Do'kondagi hozirgi "skill"lar "kuchaytirgich" deb qayta nomlanadi.

### Baza (bitta migratsiya)

| Jadval | Vazifasi |
|---|---|
| `dungeon_catalog` | danjlar, qavatlar, mahluqlar |
| `dungeon_keys` | kalitlar, oxirgi berilgan sana |
| `dungeon_runs` | joriy yurish: qavat, jon, jurnal |
| `dungeon_progress` | har danj bo'yicha eng yaxshi natija |
| `hunter_progress`, `user_battle_skills` | ovchi darajasi, mahoratlar |

RPC (SECURITY DEFINER, RLS, anon yopiq): `get_dungeon_state`,
`start_dungeon_run`, `dungeon_fight(run_id, style)`, `equip_battle_skills`.
Tasodif serverda; har chaqiruv idempotent (ikki marta bosish himoyasi).

### Frontend

`src/features/dungeon/` — `DungeonPage` (ro'yxat), `BattleScreen` (mavjud 3D
sahna), `RewardSheet`; `useDungeon` (React Query); `/dungeon` yo'li. Kirish —
personaj sahifasidan, Bosh sahifada emas. Bayroq: `DUNGEON_ENABLED`
(`src/config/features.ts`).

## 4. Bosqichlar

1. **Ritm** — faqat ilova tomoni, bazasiz.
2. **Danj serveri** — migratsiya, RPC, baza testlari (balans, takroriy
   chaqiruv, kalit va tanga chegarasi).
3. **Danj ekrani** — ro'yxat, jang, mukofot, uz/ru/en; bayroq ortida.
4. **Keyinroq** — mahoratlar daraxti, haftalik Boss, guruh bilan yurish.

## 5. Ochiq qarorlar

- Mukofot: Ovchi darajasi (tavsiya) yoki profil XP.
- Voyaga yetmaganlar va sinf rejimi: ochiq / cheklangan (masalan, kuniga 1 kalit).
- Nomlar: "Solo Leveling" nomi, qahramonlari va tasvirlari ishlatilmaydi
  (boshqa kompaniya mulki) — ilovada ham, taqdimotda ham. O'z nomlarimiz.
- Play Console: jang qo'shilganda kontent reytingi so'rovnomasi qayta
  to'ldiriladi (multfilm uslubidagi zo'ravonlik).
