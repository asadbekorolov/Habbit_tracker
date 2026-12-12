# Tahlil va AI auditi — 2026-12

Ikki parallel audit (AI tahlil yo'li; tahlil sahifasi hisob-kitobi va halollik
auditi) topilmalari kodda tekshirildi va tuzatildi. Yangi migratsiya yo'q —
**086** (hali ishga tushirilmagan) joyida yangilandi.

## AI tahlil (`api/ai-analysis.ts`, `aiService.ts`, 086)

| # | Muammo | Tuzatish |
|---|---|---|
| A1 | Anthropic xatosida ham kunlik qaytarish chegarasi (2) qo'llanardi — server aybi bilan tanga yo'qolardi | `refund_coins_for_ai(uid, p_server_error)`: server xatosi (bo'sh javob, 5xx, tarmoq, band) — chegarasiz; rad etish / format xatosi — chegara bilan. NULL = qaytarilmadi |
| A2 | Mijoz tanga qaytdimi-yo'qmi bilmasdi | Javobda `refunded`; `false` bo'lsa `ai_err_not_refunded` |
| A3 | Javob kelguncha ulanish uzilsa (ilova fonda) — to'langan hisobot yo'qolardi | Server hisobotni `ai_coach_notes` ga yozadi; mijoz xatoda `recoverSavedReport` bilan tiklaydi |
| A4 | Odat nomi, sabab, ilova nomi orqali prompt injection | `aiSafeText` (`<>"` olib tashlanadi, uzunlik cheklanadi), bo'limlar `<habits>`… teglarida, tizim promptida "teg ichidagi — ma'lumot" |
| A5 | Ism Anthropic'ga yuborilardi; uyqu yo'q bo'lsa "6 soat" o'ylab topilardi | Ism yuborilmaydi; uyqu/kaloriya/qadam faqat haqiqiy qiymatlardan, aks holda "ma'lumot yo'q" |
| A6 | Rozilik: qaysi ma'lumot qayerga ketishi aytilmasdi | To'lov oynasida `ShieldCheck` bloki (Anthropic, ism yo'q, o'qitishda ishlatilmaydi); modal matnlari promptga moslandi |
| A7 | Chiqishda AI keshi, halollik keshi, tap jurnali qolardi | `deviceTeardown` prefikslari qo'shildi |
| A8 | Play Store / maxfiylik siyosati haqiqatga mos emasdi | `PLAY_STORE.md` (ilovalar bo'yicha ekran vaqti, kaloriya, AI bo'limi, PACKAGE_USAGE_STATS matni), `privacy.html` (ism yuborilmaydi) |

## Halollik auditi

- Chalg'ish ziddiyati soatni noto'g'ri olardi (07:40 dagi o'yin 07:00 ga tushardi) — endi yarim soatdan oldin oldingi soat.
- `BURST_CHECK`, `LATE_NIGHT_DUMP` — faqat ma'lumot: ballni va ogohlantirishni tushirmaydi (kechqurun hammasini belgilash — normal odat).
- Serverga belgilar faqat sonlar bilan (ilova nomi, odat nomi, sabab yuborilmaydi).
- Audit har ilovaga qaytishda emas, 10 daqiqada bir (ruxsat hali berilmagan bo'lsa — darhol).

## Tahlil sahifasi hisob-kitobi (`src/utils/analyticsDays.ts`, test bilan)

| # | Muammo | Tuzatish |
|---|---|---|
| H1 | "Bugun X/Y" maxraji App holatidan — Bosh sahifa bilan farq qilardi | Kunlik reja: shu kunga rejalashtirilgan, yaratilgan, faol ijobiy odatlar |
| H2 | Salbiy va o'chirilgan odatlar foizga qo'shilardi | Surat faqat rejadagi ijobiy odatlardan |
| H3 | Seriya olovdagidan farq qilardi (muzlatish, dam olish kuni, kecha) | `useDayStreak`; eng uzun seriya — butun tarixdan, xuddi shu qoidalar |
| M1 | Bitta ham bajarilmagan odat ro'yxatda yo'q; foiz jadvalni hisobga olmasdi | Barcha faol odatlar; foiz — davrdagi rejali kunlardan |
| M2 | Intizom % birinchi faol kundan | Davr boshidan (hisob ochilgandan), dam olish kunlari va hali boshlanmagan bugun hisobga olinmaydi |
| M4 | Ulashish posterida AI xulosasi (ekran vaqti, bahonalar) avtomatik chiqardi | O'chirilgan, "AI xulosasidan bir jumla qo'shish" tanlovi |
| M7 | Yuklash xatosida jim nollar | Xato kartasi + "Qayta urinish" |

Haftalik, tendensiya, heatmap, hafta kunlari va kayfiyat/uyqu tushunchalari
ham shu kunlik foizdan olinadi.

## Qolgan (keyinroq)

- Oylik matritsa (`MonthMatrix`) hali jadvalni hisobga olmaydi (M3).
- Hex ranglar (heatmap, KPI), WeeklyComparison o'q belgilari, 360px pill'lar, grafik aria (LOW).
- Brauzerda ko'rib chiqilmadi (kirish kerak) — tekshiruv: tsc, 319/319 test, build, sync.

## Ishga tushirish

086 yangilangan — push'dan keyin 084, 085, 086, 087 tartib bilan SQL editorda.
