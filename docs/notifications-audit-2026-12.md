# Bildirishnomalar va eslatmalar auditi — 2026-12

Ikki parallel audit (server va yetkazish yo'li; telefondagi eslatmalar va
qo'ng'iroqcha) topilmalari kodda tekshirildi va tuzatildi.
Migratsiya: **089**. Versiya: 1.1.7 (versionCode 10).

## Telefondagi eslatmalar

Eng jiddiy uchta xato o'rnatilgan plagin (`@capacitor/local-notifications`
8.3.0) kodidan tasdiqlandi, telefonda qayta tekshirish kerak.

| # | Muammo | Tuzatish |
|---|---|---|
| E1 | Kunlik va odat eslatmalari 24 soatda emas, **"qo'yilgan paytdan birinchi jiringlashgacha"** oralig'ida takrorlanardi (`at + every: 'day'` — plagin `every` ni e'tiborsiz qoldiradi). 20:50 da qo'yilgan 21:00 eslatmasi keyin har 10 daqiqada chiqardi | Jadval `on: { hour, minute, second: 0 }` — plagin keyingi kunni o'zi hisoblaydi |
| E2 | Telefon qayta yoqilgach eslatmalar ~15 soniya oralig'i bilan tiklanib, taxminan har daqiqada chiqardi | `on:` jadvali to'g'ri tiklanadi |
| E3 | Android 14+ da har bir `schedule()` chaqiruvi tushuntirishsiz "Budilnik va eslatmalar" tizim sozlamasini ochardi (har kirishda, har kelgan xabarda) | Aniq vaqt faqat ruxsat allaqachon berilgan bo'lsa so'raladi; berilmagan bo'lsa Sozlamalarda tushuntirish va tugma |
| E4 | Kunlik eslatma standart yoqilgan (21:00), Sozlamalar esa "o'chiq, 09:00" ko'rsatardi | Yagona standart (`readNotifPrefs`): yoqilgan, 21:00 |
| E5 | Sessiya tugasa yoki chiqilsa — barcha odat eslatmalari butunlay yo'qolardi | Vaqtlar qurilmada qoladi; faqat o'sha odat egasi kirganda qo'yiladi |
| E6 | Tizim eslatmalarni tashlab yuborsa (majburiy to'xtatish, batareya tejagich) — hech narsa qayta qo'ymasdi | `syncReminders` har ochilishda va ilovaga qaytilganda haqiqiy holat bilan solishtiradi |
| E7 | Odat eslatmasi dam kunlari ham jiringlardi | Hafta kunlari belgilangan odat — faqat o'sha kunlari |
| E8 | Til almashsa eslatma matni eski tilda qolardi; kanal nomlari inglizcha | Til imzoga kiradi; kanal nomlari tarjima qilingan va yangilanadi |
| E9 | Sozlamalardagi tugma haqiqiy ruxsatni kuzatmasdi, teskari ishlashi mumkin edi, tez bosishda aralashardi | Ko'rinib turgan holatdan hisoblanadi, band holati, ilovaga qaytilganda ruxsat qayta o'qiladi |
| E10 | Ruxsat rad etilgach faqat matn — sozlamalarga yo'l yo'q | "Telefon sozlamalarini ochish" tugmasi (mahalliy plagin usuli) |
| E11 | Ruxsat kirishdan oldin, tushuntirishsiz so'ralardi (uch joyda) | Birinchi ishga tushish oynasida (nima uchunligi bilan), keyin Sozlamalar / odat eslatmasida |
| E12 | Vebda tugma yonib, "sinov yuborildi", "saqlandi" deyilardi — hech narsa kelmasdi | Vebda o'chirilgan va tushuntirilgan; odat formasida yashirilgan |
| E13 | Eslatma bosilganda ilova oxirgi ekranda ochilardi | Tegishli sahifa (Bosh sahifa / Odatlar) |
| E14 | 05:00–06:59 eslatmasi "kun yakuni" matni bilan | 04:00 dan ertalabki matn |

## Qo'ng'iroqcha

| # | Muammo | Tuzatish |
|---|---|---|
| Q1 | Guruh xabari ilova ochiq paytda ikki marta chiqardi (push + mahalliy nusxa) | Push ishlasa mahalliy nusxa qo'yilmaydi |
| Q2 | Ro'yxat faqat bir marta yuklanardi; xato va yuklanish "bildirishnoma yo'q" bo'lib ko'rinardi | Ilovaga qaytilganda va ulanish tiklanganda qayta yuklanadi; yuklanish va xato holatlari |
| Q3 | "Hammasini tozalash" javob kutayotgan Telegram so'rovini ham o'chirardi — so'rovchi abadiy "kutilmoqda" | So'rovlar qoladi |
| Q4 | Ism yoki e'londagi `$&`, `$$` matnni buzardi | `split/join` (ilova va push) |
| Q5 | 40px tugmalar, so'zlarda `font-mono`, klaviatura bilan ochib bo'lmaydigan qatorlar | 44px, `role="button"`, Enter / Space |

## Server va push

| # | Muammo | Tuzatish |
|---|---|---|
| S1 | Izoh yozib-o'chirish va so'rov yuborib-qaytarib olish sikllari qabul qiluvchiga cheksiz bildirishnoma va push yuborardi (chegaralar faqat tirik qatorlarni sanagan) | 089 `_notification_guard`: bir xil xabar oralig'ida bir marta (izoh — soat, so'rov / chellenj / sinf — kun), bir manbadan soatiga 20 ta; hisob alohida jadvalda — ro'yxat tozalansa ham saqlanadi |
| S2 | Foydalanuvchi o'z bildirishnomasining barcha ustunlarini o'zgartira olardi: `pushed_at` ni bo'shatib o'ziga cheksiz push (server xarajati) | Faqat `is_read`; yozish huquqi olingan |
| S3 | Push vaqtinchalik xatoda butunlay yo'qolardi (qayta urinish, vaqt chegarasi, jurnal yo'q) | 8 soniya chegara, 401 / 429 / 5xx da bitta qayta urinish, Vercel jurnali, `maxDuration` 30 |
| S4 | O'lik tokenlar to'liq tozalanmasdi (regex FCM javobiga mos emas) | Javob JSON bo'yicha tasniflanadi (`classifyFcmError`, test bilan) |
| S5 | Sessiya tugagan / bloklangan holatda chiqilsa token serverda qolardi — eski foydalanuvchi pushlari kelaverardi | Token sessiyasiz o'chadi; qurilmada saqlanadi; oflayn bo'lsa keyingi ochilishda o'chiriladi; bloklashda qurilmalar o'chadi |
| S6 | Bildirishnomalar abadiy saqlanardi | 90 kundan eskisi o'chadi (ilova oxirgi 30 tasini ko'rsatadi) |
| S7 | Eskirgan push kunlar o'tib kelishi mumkin edi (standart muddat — 4 hafta) | Muddat — 1 kun |
| S8 | "Sizni kuzata boshladi" bosilsa o'z profilingiz ochilardi | Kuzatuvchi profili |
| S9 | Guruh nomidagi yo'nalish / boshqaruv belgilari push sarlavhasiga o'tardi; uzun matn emojini o'rtasidan kesardi | Tozalanadi; juftlik kesilmaydi |

## Tuzatilmagan (ongli)

- **Odat eslatmalari serverda saqlanmaydi**: ilova qayta o'rnatilsa yoki yangi telefonda yo'qoladi. Yechim — `habits.reminder_time` ustuni.
- **Bajarilgan odat ham eslatadi**; kunlik eslatma hamma odat bajarilgan bo'lsa ham keladi. Takrorlanuvchi jadvalda bitta kunni o'tkazib yuborish uchun mahalliy (Java) kod kerak.
- `/api/push` da sir kalit yo'q: begona so'rov bitta bo'sh baza so'roviga teng (id taxmin qilib bo'lmaydi, qabul qiluvchi qayta yoqa olmaydi). Yechim — Supabase Vault + sarlavha.
- `register_push_device` istalgan tokenni qabul qiladi (boshqa qurilma tokenini bilgan odam o'ziga o'tkazishi mumkin — token sir hisoblanadi).
- Har qabul qiluvchiga alohida HTTP chaqiruv (200 kishilik guruhda 200 ta).
- Rad etib-tasdiqlash va har xil nomli chellenj ochib-o'chirish — faqat soatlik chegara (20) bilan cheklangan.
- Izoh xabari takrori ism bo'yicha: bir guruhda bir xil ismli ikki kishi bir soatda — bitta xabar.
- Til qarzi: Telegram, taklif, fikr-mulohaza va admin xabarlari serverda o'zbekcha saqlanadi (ru/en — matndan tanib tarjima); Telegram boti faqat o'zbekcha.
- `group_nudges`, `group_code_attempts`, `social_notice_log` tozalanmaydi (kichik qatorlar).
- Eslatmalar telefon soati bo'yicha, ilova kuni esa Toshkent bo'yicha.
- Batareya tejagich haqida maslahat yo'q; `habit-reminders` va `habits` — ikki o'xshash kanal.
- Qo'ng'iroqcha ranglari hex bilan (yorug' mavzu qo'shilganda almashtirish kerak).

## Tekshirilmagan

Telefonda sinalmadi: eslatmalarning haqiqiy takrorlanishi, qayta yoqilgandan
keyingi holat, Android 14+ oqimi, ilova ochiq paytdagi push. Brauzerda faqat
modullar yuklanishi va veb holati tekshirildi (kirish kerak). FCM ning
haqiqiy xato javoblari bilan sinalmadi. Tekshiruv: tsc, 332/332 test, build,
sync, Java kompilyatsiyasi.

## Telefonda sinash

1. Sozlamalar → kunlik eslatmani 2–3 daqiqa keyinga qo'ying: bir marta keladi, 10 daqiqa ichida takrorlanmaydi.
2. Telefonni o'chirib yoqing: eslatmalar ketma-ket chiqmaydi.
3. Hafta kunlari belgilangan odatga eslatma: dam kuni kelmaydi.
4. Tilni almashtiring: keyingi eslatma yangi tilda.
5. Guruhda turtki: ilova ochiq paytda bitta bildirishnoma.
6. Tizim sozlamalarida bildirishnomani o'chiring → Sozlamalardagi tugma o'chiq, "Telefon sozlamalarini ochish" ishlaydi.
7. Chiqib qayta kiring: odat eslatmalari joyida.

## Ishga tushirish

Push'dan keyin SQL editorda: `089_notification_hardening.sql`. Vercel
`api/push` ni o'zi qayta joylaydi.
