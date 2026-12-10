# Guruhlar — maqsad va to'liq funksiyalar rejasi (2026-12)

## 1. Nega guruhlar kerak

IDROK guruhlari — **birgalikda odat shakllantirish uchun yordamchi**. Telegram guruhisiz,
bitta ilova ichida ishlashi kerak.

Uchta asosiy foydalanuvchi:

| Ssenariy | Kim | Nima kerak |
|---|---|---|
| **Do'stlar / yoshlar** | 3–15 kishi, teng huquqli | Bir-birini ko'rish, turtki berish, musobaqa, birga challenge |
| **Sinf / o'quv markazi** | O'qituvchi + 10–40 o'quvchi | O'qituvchi vaqtini tejash, kim bajarmayotganini ko'rish, hisobot, sinflar orasida musobaqa |
| **Klub / murabbiy** | Murabbiy + shogirdlar (sport, Qur'on, til) | Topshiriq berish, isbot ko'rish, natijani kuzatish |

## 2. Asosiy tamoyillar

1. **Ijtimoiy mas'uliyat** — "meni boshqalar ko'rib turibdi" hissi odatning eng kuchli tayanchi.
2. **Hamkorlik > raqobat.** Reyting foydali, lekin oxirgi o'rindagilarni sharmanda qilmaslik kerak
   (ayniqsa maktabda). Umumiy jamoa maqsadi raqobatdan ko'ra ko'proq odamni ushlab turadi.
3. **Sardorning vaqti cheklangan.** 30 o'quvchi × 3 odat = kuniga 90 ta tasdiqlash. Buni hech bir
   o'qituvchi qilmaydi. Shuning uchun tasdiqlash **taqsimlangan va qisman avtomatik** bo'lishi shart.
4. **100% tekshiruv shart emas.** Maqsad — aldashni "arzimaydigan" qilish: rasm, guvohlar,
   tasodifiy tekshiruv va ishonch bali. Ba'zi odatlar uchun esa avtomatik tekshiruv hozirning
   o'zida mumkin (pastga qarang).
5. **Erkin chat emas, tuzilgan lenta.** Erkin chat moderatsiya yuki va chalg'itish olib keladi.
   Odatga bog'langan voqealar, reaksiyalar va e'lonlar yetarli.
6. **Voyaga yetmaganlar xavfsizligi.** Minimal ma'lumot, ochiq profil yo'q, ota-ona roziligi.

## 3. Hozir nima bor (G1–G3 dan keyin)

- Guruh yaratish/qo'shilish (kod, havola, `idrok://group/`), sardor/co-admin/a'zo rollari
- Guruh odatlari (maqsad soni + birlik), shaxsiy odatlarga bog'lanish
- "Bajardim" → sardor tasdiqlaydi yoki rad etadi (izoh bilan); sardorniki avtomatik
- Isbot — faqat matnli izoh
- Reyting: hafta / oy / umumiy; haftalik g'olibga tanga
- Jamoalar (subteam) va filtr; a'zo chiqarish, sardorlikni topshirish
- Telegram havolasi (tashqi guruhga yo'naltirish)
- Mavjud infratuzilma: in-app `notifications` jadvali, web-push funksiyasi, Telegram bot ulash,
  ijtimoiy lenta (`feed_reactions`), mahalliy bildirishnomalar.
  **Android push (FCM) yoqilmagan** — bu ko'p narsaga to'siq.

## 4. Kerakli funksiyalar (modullar bo'yicha)

Ustuvorlik: **P1** — guruh ishlashi uchun shart, **P2** — kuchli qo'shimcha, **P3** — keyinroq.

### A. Telegramsiz aloqa

| # | Funksiya | Ust. | Izoh |
|---|---|---|---|
| A1 | **Guruh lentasi** | P1 | Avtomatik voqealar: "Ali 'Kitob o'qish'ni bajardi", "Vali 7 kunlik seriyaga yetdi", "Haftaning g'olibi — …" |
| A2 | **Reaksiyalar** | P1 | Bir bosishda: olov, qarsak, kuch (lucide ikonkalar). Bajarilgan har bir ishga |
| A3 | **Turtki (nudge)** | P1 | Bugun bajarmagan a'zoga "Seni kutyapmiz" yuborish. Bir kishiga kuniga 1 marta, spam bo'lmasin |
| A4 | **Sardor e'loni** | P1 | Bitta qadalgan xabar guruh tepasida ("Ertaga musobaqa oxirgi kuni") |
| A5 | **Bildirishnomalar** | P1 | Tasdiqlandi/rad etildi, turtki, e'lon, haftalik natija. Ilova ichida + Telegram bot orqali |
| A6 | **Android push (FCM)** | P1 | Firebase sozlash kerak. Busiz bildirishnomalar faqat ilova ochilganda ko'rinadi |
| A7 | Qisqa izohlar | P3 | Lentadagi voqeaga 1–2 qatorli izoh. Erkin chat emas. Shikoyat tugmasi bilan |

### B. Isbot va ishonch

| # | Funksiya | Ust. | Izoh |
|---|---|---|---|
| B1 | **Rasmli isbot** | P1 | Faqat ilova kamerasidan (galereyadan emas), sana-vaqt muhri bilan. Siqiladi, 7–14 kundan keyin o'chadi (joy tejash) |
| B2 | **Tasdiqlash rejimi har odat uchun** | P1 | `avtomatik` / `sardor` / `a'zolar` (peer). Masalan "suv ichish" — avtomatik, "kitob o'qish" — rasm + sardor |
| B3 | **Peer tasdiqlash** | P1 | Istalgan 1–2 a'zo tasdiqlasa yetadi. Sardor yukini tushiradi |
| B4 | **Ishonch bali** | P2 | Tasdiqlangan/rad etilgan nisbati. Yuqori ishonchli a'zolar avtomatik o'tadi, faqat tasodifiy 10–20% tekshiriladi |
| B5 | **Tasodifiy tekshiruv** | P2 | Sardorga hamma emas, tasodifiy tanlangan qismi ko'rsatiladi |
| B6 | **Ilova ichidagi taymer** | P2 | "30 daqiqa o'qish" — ilovada taymer ishlatilsa, o'zi isbot bo'ladi |
| B7 | Ovozli isbot | P3 | Qur'on/til mashqi uchun 30–60 soniyalik yozuv |

### C. Avtomatik tekshiruv (siz izlayotgan "haqiqiy bajarilganmi?" savoliga javob)

To'liq tekshiruv hamma odat uchun mumkin emas, lekin **ko'p odatlar uchun hozirning o'zida mumkin**:

| Odat turi | Qanday tekshiriladi | Ust. |
|---|---|---|
| Qadam, yugurish, uyqu | **Health Connect** (Android) — telefon/soat ma'lumoti avtomatik keladi | P2 |
| Sport zali, kutubxona, masjid | **Joylashuv check-in** — belgilangan joy radiusida bo'lsa tasdiqlanadi | P3 |
| Fokus, o'qish vaqti | **Ilova taymeri** (B6) | P2 |
| Kitob o'qish | **Mini-savol**: sardor qisqa savol yozadi yoki o'quvchi 2 jumlada xulosa yozadi | P3 |
| Ekran vaqti | Android **Usage Stats** ruxsati bilan | P3 |

### D. Maqsad, challenge va motivatsiya

| # | Funksiya | Ust. | Izoh |
|---|---|---|---|
| D1 | **Muddatli challenge** | P1 | "30 kunlik kitob challenge": boshlanish/tugash sanasi, qatnashchilar, yakunda natija kartasi |
| D2 | **Umumiy jamoa maqsadi** | P1 | "Birgalikda 1000 bet o'qiymiz" — umumiy progress bar. Hamkorlik hissi |
| D3 | **Odat jadvali** | P1 | Faqat ish kunlari / tanlangan kunlar. Maktab yakshanba ishlamaydi — reyting va seriya buni hisobga olsin |
| D4 | **Guruh seriyasi** | P2 | "Hamma bajargan kunlar ketma-ket: 5". Kuchli jamoaviy turtki |
| D5 | **Reytingni yumshatish** | P1 | Sozlama: "faqat top-3 ko'rsatish" yoki "faqat o'z natijam". Maktab uchun shart |
| D6 | **Jamoalar musobaqasi** | P2 | Subteamlar (sinflar, guruhchalar) bir-biriga qarshi — o'rtacha foiz bilan, son bilan emas |
| D7 | **Haftalik xulosa kartasi** | P2 | Har dushanba: guruh natijasi, g'olib, eng ko'p o'sgan a'zo. Ulashish mumkin |
| D8 | Guruh nishonlari | P3 | "100 kun birga", "Mukammal hafta" |

### E. Ta'lim muassasasi rejimi

| # | Funksiya | Ust. | Izoh |
|---|---|---|---|
| E1 | **Guruh turi: "Sinf"** | P1 | O'qituvchi — kuzatuvchi rol, reytingda qatnashmaydi. Sozlamalar maktabga mos standart bilan |
| E2 | **QR kod bilan qo'shilish** | P1 | O'qituvchi QR'ni ekranga chiqaradi, 30 o'quvchi bir daqiqada qo'shiladi |
| E3 | **"Bugun kim bajarmadi" ro'yxati** | P1 | Bir bosishda hammasiga turtki |
| E4 | **Faolsizlik ogohlantirishi** | P2 | "Ali 3 kundan beri faol emas" — sardorga |
| E5 | **Hisobot eksporti** | P2 | Haftalik/oylik o'quvchi kesimida PDF yoki Excel (ota-onalar majlisi uchun) |
| E6 | **Odat shablonlari** | P2 | Maktab uchun tayyor to'plamlar: kitob, sport, uyqu rejimi, ekran vaqti, uy vazifasi |
| E7 | Muassasa qatlami | P3 | Maktab → sinflar → o'quvchilar; sinflar orasida umumiy reyting |
| E8 | Ota-ona ko'rinishi | P3 | Faqat o'z farzandining natijasini ko'radi (rozilik bilan) |
| E9 | **Voyaga yetmaganlar himoyasi** | P1 | 16 yoshgacha ochiq profil yo'q, lentada faqat ism, sardor bolaga to'g'ridan-to'g'ri xabar yoza olmaydi |

### F. Boshqaruv (sardor uchun)

| # | Funksiya | Ust. | Izoh |
|---|---|---|---|
| F1 | Guruh nomini/rasmini o'zgartirish | P1 | G4 da |
| F2 | Odatni o'chirish o'rniga **arxivlash** | P1 | Tarix va reyting yo'qolmasin |
| F3 | Taklif kodini yangilash / muddati | P2 | Kod tarqalib ketsa |
| F4 | **Qo'shilish so'rovi** rejimi | P2 | Ochiq havola + sardor tasdiqlaydi |
| F5 | A'zolar limiti | P2 | Masalan bepul — 30, ko'prog'i obuna (monetizatsiya) |
| F6 | Guruhni ovozsiz qilish | P2 | A'zo bildirishnomalarni o'chiradi |

### G. Analitika

| # | Funksiya | Ust. | Izoh |
|---|---|---|---|
| G1 | A'zo issiqlik xaritasi | P2 | Har a'zoning oxirgi 30 kuni |
| G2 | Odatlar kesimida bajarilish | P2 | Qaysi odat "o'lyapti" — sardor uni o'zgartirsin |
| G3 | Tendensiya | P3 | Guruh o'rtachasi oshyaptimi, tushyaptimi |

## 5. Tavsiya etilgan yo'l xaritasi

| To'lqin | Nomi | Tarkibi | Natija |
|---|---|---|---|
| **G4** ✅ | Sayqal | Audit doc'dagi mayda ishlar + F1, F2 | Toza poydevor |
| **G5** ✅ | Telegramsiz aloqa | A1–A5, D5 (067) | Guruh "tirik" bo'ladi |
| **G6** ✅ | Ishonch | B1–B3, D3 | Sardor yuki kamayadi, aldash qiyinlashadi |
| **G7** ✅ | Challenge | D1, D2, D4, D7 (069) | Qisqa muddatli maqsadlar, hamkorlik |
| **G8** ✅ | Ta'lim rejimi | E1–E4, E6, E9 (070) | Maktablarga taklif qilsa bo'ladi |
| **G9** ✅ | Avtomatik tekshiruv | B4–B6, C (Health Connect, taymer) (071) | "Haqiqatan bajarildimi" savoliga qisman javob |
| **G10** ✅ | Boshqaruv + hisobot | F3, F4, F6, E5, G1, G2 (072) | Sardor guruhni nazorat qiladi, hisobot beradi |
| **G11** ✅ | Musobaqa + nishonlar | D6, D8, G3 (073) | Jamoaviy raqobat va uzoq muddatli motivatsiya |
| **G12** ✅ | Izohlar + ovozli isbot | A7, B7 (074) | Lentada muloqot, qiroat/til mashqi isboti |
| **G13** ✅ | Android push | A6 (075) | Ilova yopiq bo'lsa ham guruh xabarlari keladi |
| **G14** ✅ | A'zolar limiti | F5 (076) | Bepul 30, Star bilan 200 — monetizatsiya |
| **G15** ✅ | Ota-ona ko'rinishi | E8 (077) | Ota-ona farzandining sinf natijasini ko'radi |
| **G16** ✅ | Muassasa qatlami | E7 (078) | Maktab → sinflar; sinflar reytingi |

**A6 (FCM push)** alohida ish: Firebase loyiha + `google-services.json` + server kaliti. U G5 bilan
parallel qilinsa, bildirishnomalar haqiqatan foyda beradi.

## 6. Xavflar

- **O'qituvchi yuki** — B2/B3/B4 qilinmasa, sinf rejimi ishlamaydi.
- **Bolalar ma'lumoti** — rasmlar va profillar uchun qat'iy qoidalar (E9, rasmlarni avtomatik o'chirish).
- **Push yo'qligi** — lenta va turtki ilova ochilmaguncha ko'rinmaydi; Telegram bot vaqtinchalik yechim.
- **Ortiqcha murakkablik** — oddiy do'stlar guruhi uchun ilova soddaligicha qolishi kerak. Murakkab
  sozlamalar faqat "Sinf" turida yoki sozlamalar ichida.

## 7. Bajarilganlar

- **G4** (066): guruh nomini o'zgartirish, matnlar, o'lik kod, yengil realtime.
- **G5** (067): sardor e'loni (+ bildirishnoma, 10 daqiqada bir marta), guruh
  lentasi (tasdiqlangan bajarilishlar + seriya bosqichlari 3/7/14/21/30/50/100),
  reaksiyalar (olov / barakalla / kuchli), "bugun hali belgilamagan" + turtki
  (bir kishiga kuniga 1 marta, kuniga 30 tagacha), rad etilganda bildirishnoma,
  reyting ko'rinishi (hammasi / top-3 / faqat o'zim — sardor doim hammasini).
  Bildirishnomalar ilova ichida (qo'ng'iroqcha + ilova ochiq bo'lsa telefon
  bildirishnomasi). Ilova yopiq bo'lganda kelishi uchun FCM (A6) kerak.
  Eslatma: "faqat o'zim" rejimi reytingni yashiradi, lenta esa hammaga ochiq.
- **G6** (068): har odat uchun tasdiqlash usuli (sardor / a'zolar / avtomatik),
  "rasm talab qilinsin" (ilova kamerasi, 1280px JPEG, sana-vaqt muhri, yopiq
  `group-proofs` ombori, 14 kundan keyin egasining ilovasi o'chiradi), hafta
  kunlari (rejada yo'q kuni belgilab bo'lmaydi, turtki yo'q, dam kunlari
  seriyani uzmaydi; a'zolarning shaxsiy nusxalari ham shu kunlarni oladi).
  A'zolar tasdiqlaydigan odatlarda "Tekshirish" yorlig'i oddiy a'zoga ham
  chiqadi; rad etish — faqat sardorda.
- **G7** (069): musobaqalar — "har kun bajarish" (har a'zo nechta rejadagi kun
  bajargani, yakunda g'olib va "to'liq bajarganlar") va "jamoa maqsadi"
  (muddatdagi tasdiqlangan miqdor yig'iladi, progress bar, kim qancha
  qo'shgani). Sardor yaratadi/o'chiradi, bir vaqtda 3 tagacha, 1–90 kun.
  Yangi musobaqa, maqsadga yetish va yakun — bildirishnoma (cron'siz, guruh
  ochilganda bir marta). Guruh seriyasi: hamma kamida bitta odat bajargan
  kunlar ketma-ket (dam kunlari uzmaydi, yangi a'zo qo'shilgan kunidan
  hisoblanadi). Haftalik xulosa kartasi: bajarilishlar (o'tgan haftaga
  nisbatan), faol a'zolar, hamma bajargan kunlar, g'olib, eng ko'p o'sgan;
  rasm qilib ulashish. Reyting cheklangan bo'lsa ismlar yashiriladi.
- **G8** (070): guruh turi "Do'stlar" / "Sinf" (faqat egasi o'zgartiradi).
  Sinfda sardor va co-adminlar kuzatuvchi: odatlarni belgilamaydi, reyting,
  seriya, musobaqa va "kutilmoqda"da hisobga olinmaydi, shaxsiy nusxalari
  yashiriladi; reyting "to'liq"dan "top-3"ga tushadi; o'quvchilar rasmi va
  profili boshqalarga yopiq. "Hammasiga eslatish" (bugun belgilamaganlarga,
  kuniga 100 tagacha), "Faol emas" kartasi (3+ kun bajarmaganlar), maktab
  shablonlari (kitob, uy vazifasi, sport, uyqu, ekran vaqti, suv), taklif
  uchun QR kod (o'z kodlovchimiz, kutubxonasiz). 16 yoshgacha: profil
  majburan yopiq, Telegram so'rovlari bloklanadi (`minor_protected`).
- **G9** (071): avtomatik tekshiruv. Odatga "taymer" / "qadamlar" / "uyqu"
  tekshiruvi qo'yiladi. Taymer boshlanish vaqti serverda yoziladi — maqsad
  daqiqasi o'tmaguncha taymer bilan belgilab bo'lmaydi; o'tgach darhol
  hisoblanadi (rasm talab qilinmaydi), tugaganda telefon eslatadi. Health
  Connect: bugungi qadamlar / o'tgan tungi uyqu maqsadga yetsa darhol (qiymat
  telefondan keladi — server tekshira olmaydi). Ishonch rejimi (sardor yoqadi):
  60 kunda 10+ tasdiqlangan, 90%+ va 14 kunda rad yo'q a'zo — ishonchli,
  belgilashlari darhol o'tadi; ~15% tasodifiy tekshiruvga tushadi (yashirin
  tuz bilan xesh, qayta belgilab "qayta tashlab" bo'lmaydi). Sardor a'zo
  oynasida ishonch balini ko'radi, a'zo esa "yana N ta" kartasini.
- **G10** (072): taklif kodini yangilash (sardor yoki co-admin; muddatsiz,
  1 yoki 7 kun — eski kod va havola darhol ishlamay qoladi, muddati o'tgan kod
  `invite_expired` beradi). Qo'shilish tartibi "ochiq" / "so'rov orqali":
  so'rov rejimida kod bilan kirgan odam so'rov yuboradi, sardor va co-adminlar
  bildirishnoma oladi va A'zolar yorlig'idagi kartada qabul qiladi yoki rad
  etadi (so'rovchiga ham xabar boradi; kuniga 20 ta so'rov, guruhda 200 ta
  kutilayotgan). Ovozsiz rejim — har a'zo o'zi uchun: turtki, e'lon, musobaqa
  va so'rov xabarlari kelmaydi (server trigger'i tashlab yuboradi), Telegram
  e'lonlaridan ham chiqariladi; rad etish xabari keladi. Sardorga: a'zo
  oynasida oxirgi 4 haftalik issiqlik xaritasi (to'liq / qisman / bajarilmagan
  / reja yo'q), Reyting → Statistikada "Odatlar holati" (oxirgi 14 kun oldingi
  14 kunga nisbatan; 40% dan past yoki 20 punktdan ko'p tushgan — "so'nmoqda")
  va Excel hisobot (shu/o'tgan hafta, shu/o'tgan oy; "A'zolar" va "Odatlar"
  varaqlari — bajarildi, rejada, %, kutilmoqda, rad etildi, faol kunlar;
  .xlsx o'z yozuvchimiz bilan, kutubxonasiz). Sinfda kuzatuvchilar hisobotga
  kirmaydi.
- **G11** (073): jamoalar musobaqasi — 2+ jamoa bo'lsa Reyting yorlig'ida
  (hafta / oy / umumiy): jamoa foizi a'zolar bajarilish foizining o'rtachasi
  (son emas, katta jamoa ustun bo'lmaydi; sinfda kuzatuvchilarsiz). Guruh
  nishonlari serverda hisoblanadi (guruh ochilganda, cron'siz): "Birga 30 /
  100 kun, bir yil" (kamida 2 a'zo), "100 / 1000 / 10 000 ta bajarilish",
  "Mukammal hafta" (tugagan haftada hafta boshidagi barcha ishtirokchilar har
  bir rejadagi odatni har kuni bajargan, kamida 2 kishi; oxirgi 4 hafta
  tekshiriladi, har hafta alohida sanaladi). Yangi nishon — a'zolarga
  bildirishnoma (har turdan eng yuqorisi; ovozsizlarga yo'q). Qulflangan
  nishonlarda progress. Statistikada guruh tendensiyasi: oxirgi 8 haftaning
  bajarilish foizi va o'tgan haftaga nisbatan o'zgarish.
- **G12** (074): lentadagi tasdiqlangan bajarilishga 140 belgigacha izoh
  (erkin chat emas: bir bajarilishga bir kishidan 5 ta, kuniga 50 ta).
  Bajarilish egasiga bildirishnoma — bir izohlovchidan bir marta. Muallif yoki
  sardor o'chiradi. Shikoyat: sardor shikoyati yoki 2 ta a'zo shikoyati izohni
  yashiradi (muallif va sardor ko'radi, sardor qaytaradi); birinchi shikoyatda
  sardorlarga xabar. Ovozli isbot: ilovada 90 soniyagacha yoziladi (Opus,
  32 kbit/s), rasm bilan bir xil ombor va tozalash; odatga "ovoz talab
  qilinsin" qo'yiladi. Lentada va tasdiqlash yorlig'ida tinglanadi.
- **G13** (075): Android push (FCM). Guruh bildirishnomasi yozilganda trigger
  pg_net orqali Vercel `/api/push` ni chaqiradi, u FCM HTTP v1 ga yuboradi
  (kutubxonasiz JWT). Matn qurilma tilida, faqat server funksiyalari yozgan
  bildirishnomalar (spam himoyasi), ovozsiz guruhdan yo'q. Firebase fayli
  bo'lmasa push o'chiq — ilova yiqilmaydi. Sozlash: `docs/push-setup.md`.
- **G14** (076): a'zolar limiti — bepul guruhda 30 a'zo (sardor bilan),
  asosiy sardorda Star faol bo'lsa 200. Cheklov group_members trigger'ida
  (barcha qo'shilish yo'llari, guruh qatori qulflanadi). To'la guruhga kod
  bilan kirmoqchi bo'lganga "guruh to'la", sardorga kuniga bir marta xabar
  (push ham). Star tugasa hech kim chiqarilmaydi — faqat yangi a'zo kirmaydi.
  Sardorlarga A'zolar yorlig'ida sig'im kartasi (80% dan ogohlantirish,
  egasiga "Star olish").
- **G15** (077): ota-ona ko'rinishi — rozilik: o'quvchi o'zi bir martalik kod
  yaratadi (10 belgi, 48 soat, yangisi eskisini bekor qiladi). Ota-ona
  Guruhlar → Oila'da kodni kiritadi; o'quvchiga xabar boradi (kod begonaga
  tushsa — uzadi). Ota-ona faqat farzandining sinf guruhlaridagi odatlar va
  uning belgilarini ko'radi (14 kun, bugungi holat); do'stlar guruhlari,
  lenta, izohlar, boshqa o'quvchilar — yo'q. Ikki tomon istalgan payt uzadi.
  Kod taxminidan himoya: kuniga 10 ta noto'g'ri urinish.
- **G16** (078): muassasa qatlami — direktor maktab yaratadi (3 tagacha),
  8 belgili maktab kodini o'qituvchilarga beradi. O'qituvchi sinf guruhi →
  A'zolar → "Maktab" kartasida kodni kiritib sinfini ulaydi (uning roziligi),
  istalgan payt uzadi; direktor ham uza oladi. Reyting (7/30 kun) faqat
  sinflar kesimida: o'rtacha bajarilish foizi (rejadagi odatlardan,
  sardorlarsiz), bugungi foiz, o'quvchilar soni. O'quvchi ismlari maktab
  darajasida ko'rinmaydi. Reytingni direktor va ulangan sinf sardorlari
  ko'radi. Kod taxminidan himoya: kuniga 10 ta noto'g'ri urinish.
