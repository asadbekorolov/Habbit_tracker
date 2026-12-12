# Guruhlar bo'limi tekshiruvi — 2026-12-06

Ikki yo'nalishda ko'rib chiqildi: (1) ma'lumot, mantiq, xavfsizlik — kod va SQL
migratsiyalar; (2) foydalanuvchi tajribasi — oqimlar, ekranlar, holatlar.
P0 topilmalar migratsiyalarning oxirgi versiyasi bo'yicha qo'lda tasdiqlandi
(✔ — tasdiqlangan, ? — tekshirilmagan).

## G1-to'lqin. Xavfsizlik va tangalar — bajarildi (064)

| # | Joy | Muammo | Yechim |
|---|-----|--------|--------|
| 1 ✔ | `003_enforce_rls.sql:131`, `031:18` | Har kim istalgan guruhga **admin** bo'lib qo'shila oladi: `group_members` INSERT siyosati faqat `user_id`ni tekshiradi, `role`ni emas; `groups` SELECT `USING(true)` — barcha taklif kodlari ochiq. Co-admin tasdiqlash, chiqarish, odat o'chirish huquqini oladi | INSERT'ni yopish; `join_group(p_code)` va `create_group(p_name)` RPC (egasi o'zi admin bo'lib qo'shiladi). Taklif kodi faqat a'zolarga ko'rinsin |
| 2 ✔ | `036 log_group_habit`, `047 approve_group_log` | Tangani cheksiz "yetishtirish": log sanasi mijozdan olinadi (o'tmish sanalar ham), odat shu guruhga tegishliligi tekshirilmaydi, admin o'z logini o'zi tasdiqlay oladi → har (odat, kun) uchun tanga + XP | `is_log_date_open()`, odat↔guruh tekshiruvi, o'zini tasdiqlash taqiqi (yoki egasi uchun avtomatik tasdiq, lekin faqat bugungi sana), bloklangan foydalanuvchi tekshiruvi |
| 3 ✔ | `003:155` | `group_habit_logs` ga to'g'ridan-to'g'ri `approval_status='approved'` bilan yozish mumkin (INSERT yopilmagan, a'zolik tekshirilmaydi); `settle_group_week` a'zolikni tekshirmaydi — begona odam haftalik sovrinni (20 tanga) yutishi mumkin | `REVOKE INSERT` (mijoz allaqachon RPC ishlatadi); hisob-kitoblarda `group_members` bilan bog'lash |
| 4 ✔ | `034:38-54`, `033 delete/update_group_habit` | Guruh odati nomi bo'yicha a'zoning **eski shaxsiy odatiga** bog'lanadi; guruh odati o'chirilsa — a'zoning o'z odati o'chadi, tahrirlansa — nomi/maqsadi o'zgaradi | `group_habit_links.created_by_group`; faqat guruh yaratgan nusxalarga ta'sir qilish |
| 5 | `003` (barcha guruh jadvallari) | Har qanday foydalanuvchi istalgan guruhning loglari, izohlari, rad sabablarini o'qiy oladi (realtime orqali ham) | SELECT faqat a'zolarga |
| 6 | `031 reject_group_log` | Tasdiqdan keyin rad etilsa — tanga/XP va shaxsiy ✓ qaytarilmaydi | Rad etishda mukofotni bekor qilish, faqat `pending` holatda |
| 7 | `api/notify-group.ts` | Telegram xabari matni mijozdan keladi — a'zo boshqa a'zolarga ixtiyoriy matn yubora oladi, cheklov yo'q; xabar faqat o'zbekcha | Serverda `log_id` bo'yicha matn tuzish, chastota cheklovi |
| 8 | `029 settle_group_week` | UTC sana (Toshkent emas), tanga daftarni chetlab o'tadi, durang tasodifiy | `tashkent_today()`, daftar orqali |
| 9 | `group_habit_logs` FK `ON DELETE CASCADE` | Guruh odati o'chirilsa — barcha a'zolarning butun tarixi va ochkolari yo'qoladi | Yumshoq o'chirish (`archived_at`) |

**Muhim:** 1-band uchun `joinGroup`/`createGroup` mijoz kodi ham RPC'ga o'tadi
(hozir `groups` jadvalini kod bo'yicha to'g'ridan-to'g'ri o'qiydi). Migratsiyani
Supabase'da ishga tushirish kerak bo'ladi.

## G2-to'lqin. Buzilgan oqimlar va noto'g'ri raqamlar — bajarildi (065 + mijoz)

- **Co-admin tasdiqlarni ko'rmaydi** ✔ (`useGroupDetail.tsx:122`): yuklanishda a'zolar hali bo'sh → `isAdmin=false` → "Tasdiqlash (0)", kutayotganlar bor bo'lsa ham.
- **Ro'yxat yuklanmasa "guruhingiz yo'q" deydi** ✔ (`GroupsPage.tsx:35,202`): xato faqat yaratish/qo'shilish oynasida ko'rinadi. Guruh ichida ham texnik matn (`members (TypeError…)`) va qayta urinish tugmasi yo'q.
- **A'zo o'z natijasi tasdiqlanganini bilmaydi**: realtime `todayLogs`ni yangilamaydi; rad sababi faqat bugungi log uchun ko'rinadi.
- **A'zolar bo'limidagi xatolar ko'rinmaydi** (chiqarish/admin qilish/topshirish xatosi boshqa yorliqda chiqadi).
- **Chiqarilgan a'zolar statistikada qoladi** ("5/4 faol"); guruh foizi o'rtadan qo'shilgan odat/a'zoni hisobga olmaydi.
- **Co-admin Telegram havolasini "saqlaydi"**, lekin server faqat egasiga ruxsat beradi — 0 qator yangilanadi, "saqlandi" deydi.
- **Co-admin boshqa co-adminni chiqara oladi.**
- Taklif kodini nusxalash natijasi tekshirilmaydi; statistika PNG Android'da ishlamaydi (`html2canvas` + oklch, `<a download>`), xato yashiriladi.
- Tasdiqlash tugmasi ikki marta bosilishi mumkin (ikki Telegram xabar); jamoa a'zolarini saqlash qisman qo'llanishi mumkin.
- `handleTransferOwnership` prop'ni o'zgartiradi; guruh qo'shilgandan/odat qo'shilgandan keyin shaxsiy odatlar ro'yxati darhol yangilanmaydi.

## G3-to'lqin. Foydalanuvchi tajribasi (qayta qurish) — bajarildi

- **Android "orqaga" guruhdan chiqib ketadi**: guruh ichi alohida sahifa (route) emas → `/groups/:id?tab=`. Bu taklif havolalari (deep link) uchun ham kerak.
- **Bosh ekran "Bugun"**: bugungi odatlar katta "Bajardim" tugmalari bilan, haftalik o'rnim, admin uchun "N ta tekshirish kerak" banneri, guruh kichik bo'lsa — taklif kartasi.
- **6 yorliq → 4**: Bugun · Reyting · A'zolar · (admin) Tekshirish (raqamli belgi bilan, 2-o'rinda). Haftalik/umumiy/statistika — bitta "Reyting"da, **bitta** ball ta'rifi bilan (hozir uch joyda uch xil hisob).
- **Taklif qilish**: hamma a'zo uchun "Taklif qilish" tugmasi → telefonning ulashish oynasi (kod + havola). Hozir faqat sardor ko'radi.
- **Guruh yaratilgandan keyin**: avtomatik guruhga kirish va 3 qadam: odat qo'shish → taklif qilish → belgilash.
- **A'zo amallari**: qatorni bosish → yorliqli amallar oynasi (profil, admin qilish, topshirish, chiqarish), oqibatini tushuntiruvchi tasdiq. Hozir 3 ta yozuvsiz ikonka, topshirish tasdig'i bir qatorga siqilgan.
- **Tushuntirishlar**: guruh odatlari shaxsiy ro'yxatga qo'shilishi va tanga faqat tasdiqdan keyin berilishi hech qayerda aytilmaydi.
- **Sardor o'z odatiga o'zi tasdiq kutadi** ("Sardor tasdig'i kutilmoqda") — admin loglari avtomatik tasdiqlansin (G1-2 bilan birga).
- **Haftalik g'olib** faqat birinchi ochgan odamga ko'rinadi; sovrin (20 tanga) aytilmaydi; ba'zi ismlar bo'sh.
- **Jamoalar** hech narsaga ta'sir qilmaydi — A'zolar ichiga filtr sifatida yoki yashirish.
- **360px**: guruh sarlavhasi (Telegram havola + kod) va admin odat qatorlari siqilgan; tahrirlash/o'chirish — "Tahrirlash rejimi"ga.
- Tasdiqlash kartasida a'zo kiritgan son yo'q, sana xom ISO ko'rinishida.

## G4-to'lqin. Mayda ishlar — bajarildi (066 + mijoz)

Matnlar ("Hammasini tekshirilgan!", "Emoji" yorlig'i, "✗" belgisi, video yuklash
haqida eskirgan matn, "invite kod"), `"A'zo"` qattiq yozilgan, guruh nomini
o'zgartirib bo'lmaydi, maqsad maydonini tozalab bo'lmaydi, o'lik kod
(`getRecentRejections`, `setMemberGoal`/`getMemberGoals`, ishlamaydigan
moslashuvchan ball), har realtime hodisada butun tarix qayta yuklanadi.

Qilingan: matnlar tuzatildi ("Hammasi tekshirildi!", "Belgi", eskirgan video
matni, "invite kod"), ishlatilmagan `groups_rejected_retry` / `grp_today_summary`
olib tashlandi; guruh nomini sardor/co-admin `rename_group` RPC orqali
o'zgartiradi (066); maqsad maydonini tozalab yozish mumkin; `getRecentRejections`,
`setMemberGoal`/`getMemberGoals` o'chirildi; realtime hodisalar 0,7 soniyada
bitta yangilanishga yig'iladi, "kutilmoqda" logi ballarni qayta yuklamaydi.
Qattiq yozilgan `"A'zo"` G3 da rollar kalitlariga o'tgan edi.

## 2-qism. G4–G16 dan keyingi audit — 2026-12-10 (079 va ilova)

Uch yo'nalish: SQL (xavfsizlik, to'g'rilik, tezlik), ilova mantig'i, UI/tarjima.
Har bir topilma kodda qo'lda tasdiqlandi.

**Tuzatildi — baza (079):**
- Soxta push: `notifications` ga mijoz istalgan turdagi (`group_*` ham) yozuv
  qo'shib, `/api/push` orqali boshqa odamga push yubora olardi. Endi mijoz faqat
  `follow` va `contact_request` yozadi, o'ziga emas.
- `member_goals` mijoz uchun yozuvdan yopildi (`current_target = 0` haftalik
  sovrinni bo'lardi, takror qatorlar ballni ko'paytirardi); sovrin so'rovida
  `NULLIF` va bitta maqsad.
- Haftalik sovrin: sinfda o'qituvchi (kuzatuvchi) qatnashmaydi va a'zolar sonida
  hisoblanmaydi.
- Bitta belgidagi miqdor: maqsadning 10 barobari, kamida 100 (trigger).
- Chiqarilgan a'zo 30 kun ochiq guruhga kod bilan qayta kira olmaydi
  (`group_kicks`); so'rov rejimida sardor tasdiqlasa — mumkin.
- `group_members` to'g'ridan-to'g'ri DELETE yopildi (egasi "egalikni topshirish"ni
  chetlab o'tardi).
- Indekslar: `group_habit_logs (group_id, log_date)`, `(group_id, user_id, log_date)`,
  `group_members (user_id)`, `group_habits (group_id)`.
- `guardian_child_report`: arxiv sanasi Toshkent vaqtida.

**Tuzatildi — ilova:**
- Reyting, seriya, haftalik xulosa, musobaqa va oylik statistika 1000 qatordan
  keyin jimgina kesilardi — endi sahifalab yuklanadi.
- Realtime kanal nomi har ulanishda yangi (co-admin uchun jonli yangilanish
  o'chib qolardi).
- Ovoz yozuvchi: ruxsat kutilayotganda yopilsa yoki ikki marta bosilsa mikrofon
  yoniq qolmaydi; `MediaRecorder` xatosi ushlanadi; havola bo'shatiladi.
- Isbot havolalari 50 daqiqadan keyin o'zi yangilanadi (oldin "muddati o'tgan"
  bo'lib qolardi).
- Yarim tundan keyin ilova qayta ochilsa — guruh ma'lumoti yangi kun bilan
  qayta yuklanadi.
- Maktab reytingi va ota-ona hisobotida eski javob yangisini bosmaydi; maktab
  reytingida xato/qayta urinish holati; nomni saqlash xato bersa oyna yopilmaydi.
- Reaksiya xatosi faqat o'sha bosishni qaytaradi; chiqarilgandan keyin jamoa
  ro'yxati, odat o'chirilgandan keyin tasdiq kutayotganlar darhol yangilanadi.
- Foydalanuvchiga xom server xatosi ko'rsatilmaydi (`utils/friendlyError.ts`).
- UI: so'zlar `font-mono` dan chiqarildi, aksent ranglari, QR yorlig'i, maktab
  davr tugmalari 36px.

**080 bilan yopildi:**
- Isbot fayli (rasm, ovoz) omborda (`group-proofs`) bo'lishi shart —
  `proof_missing` / `voice_missing`; faqat yangi yoki o'zgargan yo'l tekshiriladi.
- RLS: `my_group_ids()` / `my_admin_group_ids()` — guruhlar ro'yxati bir marta
  olinadi, natija avvalgidek (080 testi).
- Chiqarilgan a'zo ekrani darhol yopiladi, boshqalarda ro'yxatdan yo'qoladi;
  o'chirilgan izoh ochiq lentalarda darhol yo'qoladi (filtrsiz DELETE hodisasi,
  faqat id bo'yicha).
- Izohlar, faollik xaritasi va musobaqalar yuklanmasa — "qayta urinish".

**081 bilan yopildi:**
- E'lon xabari: oxirgi yuborilgan vaqt alohida ustunda
  (`announcement_notified_at`) — tozalab qayta yozish chegarani chetlab o'tmaydi.
- Musobaqa "tugadi" xabari kechagi belgilar yopilgach (09:00 dan keyin) ketadi.
- Obuna va Telegram aloqa xabarlari serverda yoziladi (faqat ism), matn
  qabul qiluvchi tilida; juftlik uchun kuniga bitta. Mijozga `notifications`
  ga yozish butunlay yopildi.
