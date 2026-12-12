# Sog'liq va ekran vaqti auditi — 2026-12

Ikki parallel audit (ma'lumot to'g'riligi / sinxron / xavfsizlik; Salomatlik
sahifasi ko'rinishi va mantiqi) topilmalari kodda tekshirildi va tuzatildi.
Migratsiya: **088**. Versiya: 1.1.6 (versionCode 9).

## Ma'lumot to'g'riligi va sinxron

| # | Muammo | Tuzatish |
|---|---|---|
| D1 | Fon sinxroni odatni **nomidagi so'z** bo'yicha belgilardi (10 000 qadam / 8 soat qat'iy): "Piyoda yurish 20 daqiqa" 12 000 "daqiqa" bilan bajarilgan bo'lardi, "Uyqudan oldin kitob" — har kuni | Faqat birligi "qadam" bo'lgan, bugunga rejalashtirilgan odat, o'z maqsadiga yetganda, navbat orqali (`stepHabitsToComplete`). Uyqu fonida belgilanmaydi |
| D2 | Avtomatik ekran vaqti / uyqu qo'lda kiritilgan qiymatni bosib ketardi, Salomatlik sahifasi esa qaytarib yozardi (ikki ekranda ikki raqam) | Ekran vaqti: ruxsat bor bo'lsa — faqat telefon ma'lumoti, sahifada tahrirlanmaydi. Uyqu / qadam: qo'lda kiritilgani sinxrondan himoyalangan, "Qo'lda" belgisi va "Avtomatikka qaytarish" |
| D3 | Qadamlar qurilmaning mahalliy yarim tunidan sanalardi, Toshkent sanasiga yozilardi | Oyna — Toshkent kuni (`readStepsForDay`), guruh tekshiruvida ham |
| D4 | Kun yakuni yo'q: ilova ertalab yopilsa qadamlar o'sha qiymatda qotardi | Kecha uchun yakuniy qadam va uyqu bir marta qayta o'qiladi (`readDayFinal`) |
| D5 | Sinxron ikkala ruxsatni talab qilardi: faqat qadam (yoki faqat uyqu) berilgan bo'lsa — hech narsa | Har ko'rsatkich alohida |
| D6 | Aralash manbalarda uyqu yo'qolardi (soat bosqichli 23–03 + telefon 03–07 = 4 soat) | `sleepMinutesFromSessions`: har sessiya alohida, ustma-ust qismi ikki marta sanalmaydi |
| D7 | `getHealthLog` xatoni yutardi: o'qilmasa 0 ko'rinib, keyingi saqlash haqiqiy qiymatni bosardi | Xato tashlanadi; sahifa ishonchli qiymat bo'lmaguncha tahrirni yopadi |
| D8 | Server chegarasi yo'q (uyqu 100 soat, manfiy ekran vaqti) | 088 trigger: oraliqqa keltiradi, kelajak sanasini rad etadi; mijozda ham (`parseHealthInput`) |
| D9 | `health_logs` repo'da ta'riflanmagan: ustun tiplari, tashqi kalit, siyosatlar noma'lum; hisob o'chirilganda qatorlar qolishi mumkin | 088: ustunlar kafolatlanadi (kasr tipiga kengaytiriladi), `user_id` → `ON DELETE CASCADE`, egasiz qatorlar tozalanadi, faqat "egasi" siyosati (`daily_notes`, `weekly_reflections` ham) |
| D10 | Qurilma kalitlari foydalanuvchisiz (`health_metrics_<sana>`); chiqishda `daily_note_unsynced_`, yangi belgilar qolardi | Kalitlarda uid; teardown ro'yxati to'ldirildi |

## Salomatlik sahifasi

| # | Muammo | Tuzatish |
|---|---|---|
| U1 | "Sinxronlandi" hech narsa o'qilmaganda ham chiqardi; ruxsat yo'q / Health Connect yo'q / veb — faqat nollar | `syncAndSave` holat qaytaradi; holat kartasi va tugma (Ruxsat berish / O'rnatish / Qayta urinish) |
| U2 | Tahrir oynasini ochib "Saqlash" bosish ko'rsatkichni kun bo'yi muzlatardi; bo'sh maydon qiymatni o'chirardi | O'zgarmagan yoki bo'sh — hech narsa yozilmaydi |
| U3 | Manfiy va cheksiz qiymatlar; "7,5" (vergul) ishlamasdi; har xato "saqlandi (offline)" | Oraliq tekshiruvi, vergul qabul qilinadi; oflayn va server rad etishi ajratilgan |
| U4 | "Belgilash": 7.5 soat 8 ga yaxlitlanib bajarilgan bo'lardi; ekran vaqti teskari; maqsadga yetmagan qiymat "bajarilmadi" yozardi | Yaxlitlamasdan solishtirish; ekran vaqti odatlarga bog'lanmaydi; yetmagan qiymat yozilmaydi |
| U5 | Fokusdagi qayta yuklash shu paytda bosilgan "+0.25 L" ni yo'qotardi; yarim tunda kechagi raqamlar bugunga yozilardi | Ketma-ketlik himoyasi, kutishdan keyin qayta o'qish; `useTashkentDay` |
| U6 | Yangilashda butun sahifa (sarlavha bilan) yo'qolardi; ortiqcha "O'zgarishlarni saqlash" tugmasi | Sahifa doim ko'rinadi, faqat belgi aylanadi; tugma olib tashlandi |
| U7 | "Chuqur uyqu" aslida umumiy uyqu | "Uyqu" |
| U8 | Grafik Shanbadan boshlanardi (kelajak kunlar bo'sh, o'tgan kunlar ko'rinmasdi) | So'nggi 7 kun, bugun oxirida |
| U9 | Bosiladigan `div`lar, progress va grafik aria yo'q, 40px tugmalar, "10,000" | Tugmalar, `progressbar`, `aria-pressed/expanded`, 44px, "10 000" |
| U10 | Kundalik kartasi: ruxsat rad etilgach "Ulash" hech narsa qilmasdi; "Ma'lumot yo'q" — tushuntirishsiz | Health Connect sozlamalari ochiladi, sababi aytiladi |
| U11 | Ruxsat oynasi matni qadamlar, serverda saqlash va ilovalar bo'yicha o'qishni aytmasdi | Matn to'ldirildi (uz/ru/en) |
| U12 | Kundalik: kun tez almashganda kech kelgan javob boshqa kunga tushardi; slayder `step` ishlamasdi | Ketma-ketlik himoyasi; `step` ulandi |

## Tuzatilmagan (ongli)

- **Guruh "Health Connect" tekshiruvi mijoz yuborgan songa ishonadi** (`log_group_habit`, 074): texnik bilimli a'zo RPC ni to'g'ridan-to'g'ri chaqirib, rasm talabini chetlab o'tishi mumkin. Server buni qurilma attestatsiyasisiz (Play Integrity) tekshira olmaydi. Yechim variantlari: Play Integrity; yoki "health" manbasini ham sardor tasodifiy tekshiruviga (15%) qo'shish.
- "Qo'lda" belgisi faqat qurilmada: qayta kirgach yoki boshqa qurilmada sinxron qo'lda kiritilgan qadam / uyquni yangilaydi.
- Ekran vaqti qurilma bo'yicha: ikki qurilmada — oxirgi yozgan yutadi.
- Uyqu oynasi kecha 18:00 — bugun 14:00: tungi smena / tushdan keyingi uyqu hisobga kirmaydi.
- `water_glasses` ustuni litr saqlaydi (nomi tarixiy); tahlil sahifasidagi "stakan" yig'indisi shu bilan mos emas.
- Ranglar (hex / slate sinflari) — ilova hozir faqat qorong'i mavzuda, yorug' mavzu qo'shilganda almashtirish kerak.
- Brauzerda ko'rib chiqilmadi (kirish kerak); Health Connect va UsageStats faqat telefonda sinaladi. Tekshiruv: tsc, 324/324 test, build, sync.

## Telefonda sinash

1. Salomatlik: ruxsat berilmagan holatda karta va "Ruxsat berish" tugmasi.
2. Qadamni qo'lda o'zgartirish → "Qo'lda" belgisi → "Avtomatikka qaytarish".
3. Ekran vaqti: ruxsat bor — avtomatik, bosilmaydi; Kundalikdagi karta bilan bir xil raqam.
4. Uyquga "7,5" yozish; 30 yozish — xato xabari.
5. Birligi "qadam" bo'lgan odat maqsadga yetganda o'zi belgilanishi.

## Ishga tushirish

Push'dan keyin SQL editorda: `088_health_logs_hardening.sql`.
