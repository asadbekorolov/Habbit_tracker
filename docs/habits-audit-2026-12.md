# Shaxsiy odatlar auditi — 2026-12 (1.1.3, migratsiya 082)

Uch yo'nalish tekshirildi: server (SQL/RPC/RLS), ilova mantig'i (navbat,
kesh, sana), interfeys. Har bir topilma kodda qayta tasdiqlangan.

## Tuzatildi

### Server — `supabase/migrations/082_habits_audit.sql`, test `tests/db/082-habits-audit.test.mjs`
| # | Muammo | Tuzatish |
|---|---|---|
| 1 | Cheksiz odat yaratib har kuni cheksiz tanga/XP olish mumkin edi (har yangi odat — yangi mukofot) | Kuniga 20 tadan ortiq belgi mukofotsiz (belgi yoziladi); faol odatlar ≤ 50 (`habit_limit`, faqat mijozning bevosita yozuvi); mijoz odatni butunlay o'chira olmaydi (faqat arxiv — o'chirish mukofot daftarini kaskad bilan yo'qotardi) |
| 2 | Har qanday foydalanuvchi hammaning odat nomlarini o'qiy olardi (`habits_select USING (true)`) | Egasi, sayt admini va (yopiq profil bo'lmasa) obunachilar |
| 3 | Arxivdagi odatni "bajarildi" qilib mukofot olish | `habit_archived` (olib tashlash mumkin — mukofot qaytadi) |
| 4 | Kunlik vazifalar arxivdagi odat belgilarini sanardi; "hammasi" hafta kunlarini hisobga olmasdi | Faqat faol odatlar; "hammasi" — o'sha kunga rejalashtirilganlar |
| 5 | Kechani olib tashlasa bugungi "ketma-ket" vazifa mukofoti qolardi | Kechagi o'zgarishda ertangi kun ham qayta hisoblanadi |
| 6 | Muzlatish: 1-sanada kechani muzlatish hech qaysi oy limitiga kirmasdi; kecha kun bo'yi muzlatilardi | Limit sana oyi bo'yicha; kecha faqat 09:00 gacha |
| 7 | Har belgilashda indekssiz so'rovlar | `habit_logs(user_id, log_date)`, `habits(user_id)`, `reward_ledger(user_id, log_date)` |

### Ilova
- **Yarim tun / 09:00:** ekran ochiq qolsa yoki ilovaga qaytilsa, belgi kechagi
  kunga tushardi. `hooks/useTashkentDay.ts` — Dashboard, odat oynasi, zanjirlar
  yangi kunga o'tadi.
- **Oflayn navbat:** 502/503/429 va noma'lum xatolar endi ~2 daqiqa qayta
  urinadi (avval ~7 soniyada belgi tashlab yuborilardi).
- **Zanjir:** har odat zanjiri 31 kunda to'xtardi — endi butun tarix; kecha
  09:00 gacha belgilanmagan bo'lsa zanjir 0 ko'rinmaydi; vidjetda umumiy seriya.
- **Har bosishda butun tarix qayta yuklanardi** — endi keshda joyida yangilanadi.
- **Odat oynasi kalendari:** server rad etgan belgi ko'rinib qolardi — qaytariladi.
- **Kundalik eslatma:** yuklanmasa bo'sh matn serverdagini bosib ketardi —
  endi tahrir yopiq va "qayta urinish"; oflayn nusxa qayta ochilganda yuboriladi.
- **Maqsad to'plamlari:** odatlar har doim o'zbekcha nom bilan yaratilardi —
  endi foydalanuvchi tilida; xatodan keyin qayta bosish dublikat yaratmaydi.
- **Salomatlik → odat:** qadamlar "daqiqa"lik odatga, litr "stakan"ga yozilardi
  — birlik mos kelmasa avtomatik to'ldirilmaydi, litr → stakan aylantiriladi;
  maqsadga yetmasa "qiymat yozildi" deyiladi.

## 2-qism (1.1.4) — interfeys qoldiqlari, tuzatildi
- Salomatlik: birliklar (L, ml, zarba/daq, k) tarjimada; raqamlar `10 000`;
  "Samsung Health" o'rniga "Sinxronlandi"; qadamlar rangi urg'u rangiga ergashadi;
  yuklash xatosi xabar bilan.
- Brend ranglari: DailyNotes, WeeklyReflection — `var(--color-emerald-*)`,
  `--primary-foreground`.
- Yuklash xatolari: bosh sahifa, odatlar ro'yxati, kun oynasi — `LoadErrorCard`
  (qayta urinish) va yuklanish shakli; kun oynasida "odat yo'q" holati.
- Kun oynasi slayderlari avtomatik saqlanadi (yopilganda ham); yuklanmasa tahrir yopiq.
- Haftalik sarhisob: hafta almashganda saqlanmagan matn saqlanadi; yuklanmasa
  tahrir yopiq; xato matni tarjimada.
- Eslatma: bildirishnomaga ruxsat bo'lmasa "yoqilgan" bo'lib qolmaydi; muzlatish
  xatolari (`already_frozen`, `date_not_allowed`) tushunarli.
- Mayda: kalendar legendasi tor ekranda o'raladi; maqsad birligi tarjimada;
  `font-mono` faqat raqamlarda; rejim kalitining a11y yorlig'i "Faol";
  odat qo'shishda ikki marta chiqadigan xabar; ishlatilmaydigan
  `MinimalDashboardHeader` o'chirildi.

## Qoldi (keyingi bosqich)
- Bir nechta brauzer oynasida oflayn navbat bir-birini bosib ketishi mumkin (faqat veb).
- Bosiladigan `div`lar klaviatura bilan ishlamaydi (HealthPage kartalari, ActiveRoutinePill).
- Odat ro'yxatidagi xom server xabarlari (`e.message`) — RoutinesManager, useAddHabit.
