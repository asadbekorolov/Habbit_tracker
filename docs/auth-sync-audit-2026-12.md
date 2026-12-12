# Kirish va sinxron auditi — 2026-12 (migratsiya 084)

Kirish, ro'yxatdan o'tish, parolni tiklash, chiqish, akkauntni o'chirish,
oflayn kesh va qurilmadagi ma'lumotlar tekshirildi; har bir topilma kodda
tasdiqlangan.

## Tuzatildi

| # | Muammo | Tuzatish |
|---|---|---|
| 1 | Ilovada parolni tiklash havolasi saytga ochilardi (Android'da WebView manzili `https://localhost`); ilovaga kelsa ham yangi parolsiz ichkariga kiritardi | `Capacitor.isNativePlatform()`; tiklash holati sessiyadan **oldin** belgilanadi; holat saqlanadi (ilova yopilsa ham); "Bekor qilish va chiqish"; eskirgan havola xabari |
| 2 | Email bilan "ali_7" kabi nom tanlaganlar har kirishda chiqarib yuborilardi | `registration_completed` email ro'yxatida ham; yagona qoida `src/utils/registration.ts` (nom shakli faqat eski Google akkauntlari uchun) |
| 3 | Oflaynda/server xatosida profil yo'qolib, Google "yakunlash" oynasi mavjud profil ustidan yozardi | Xatoda keshdagi profil qoladi; yakunlash oynasi faqat server "profil yo'q" desa |
| 4 | Guruhda belgi tasdiqlagan admin akkauntini o'chira olmasdi (FK) | 084: qoidasiz FK'lar `ON DELETE SET NULL` |
| 5 | Chiqishda oldingi foydalanuvchining eslatmalari, vidjeti, push tokeni, salomatlik qiymatlari qurilmada qolardi (keyingi foydalanuvchiga ko'rinardi / uning hisobiga yozilardi) | `teardownUserDevice()` — chiqish tugmasi **va** har qanday `SIGNED_OUT` (sessiya tugashi, bloklash): push (FCM token bekor), barcha mahalliy bildirishnomalar, vidjet, kesh, foydalanuvchi kalitlari |
| 6 | Bloklangan foydalanuvchi mavjud sessiya bilan ishlashda davom etardi | Profil yangilanganda chiqariladi |
| 7 | `/reset-password` dan keyin bo'sh ekran | `*` → `/` yo'nalishi; tiklashdan so'ng Bosh sahifa |
| 8 | Ilova yopiq bo'lganda bosilgan kirish havolasi yo'qolardi | `getLaunchUrl()` |
| 9 | Inglizcha server xatolari ("rate limit", "Google Native: …", parol o'zgartirish) | Tarjima: `auth_err_rate_limited`, `auth_err_google`, `friendlyError` |
| 10 | Kirish maydonlarida yorliq/avtoto'ldirish yo'q; OTP maydoni yorliqsiz | `htmlFor`/`id`, `autoComplete` (email, current/new-password, one-time-code) |
| 11 | Service worker birinchi o'rnatishda sahifani qayta yuklardi (OAuth qaytishi uzilishi mumkin); ilovada keraksiz | Birinchi o'rnatishda yuklanmaydi; ilovada o'chiriladi; kesh `tracker-v2` |
| 12 | Kunlik kalitlar (salomatlik, ekran vaqti) cheksiz to'planardi | 14 kundan eskilari o'chiriladi |

Eslatma: chiqishdan keyin odat eslatmalari (qurilmada saqlanadi) qayta
yoqilishi kerak; kunlik va reja eslatmalari kirishda o'zi tiklanadi.

## Qoldi
- Oflayn kundalik yozuvi faqat o'sha sana ochilganda qayta yuboriladi.
- Salomatlik avto-to'ldirish odat navbatini chetlab o'tadi (`healthSyncService.ts`).
- Foydalanuvchi nomi tekshiruvi — tekshir-keyin-yoz poygasi (DB unikal cheklovi bor).
- Akkaunt o'chirishda fayllar RPC'dan oldin o'chiriladi (084 dan keyin RPC xatosi kam).
- Vidjet faqat Bosh sahifadan yangilanadi.
