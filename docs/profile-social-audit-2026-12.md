# Profil va ijtimoiy auditi — 2026-12 (migratsiya 085)

Profil, ochiq profil oynasi, obunalar, bildirishnomalar, avatar, Telegram va
fikr-mulohaza tekshirildi (server + ilova); har bir topilma kodda tasdiqlangan.

## Tuzatildi

### Server — `supabase/migrations/085_profile_privacy.sql`, test `tests/db/085-profile-privacy.test.mjs`
| # | Muammo | Tuzatish |
|---|---|---|
| 1 | `profiles` jadvali hammaga ochiq edi (`USING (true)`): yopiq profillar — jumladan 16 yoshgacha (har doim yopiq) — to'liq ismi, rasmi, bio va Instagram'i bilan ro'yxatlab olinardi | Yopiq profil qatorini faqat o'zi, admin, guruhdosh, ota-ona bog'lanishi va o'zi obuna bo'lgan odam ko'radi; begonaga `get_profile_card` (faqat username, rang, ramka) |
| 2 | Yopiq profil obunalari begonaga ko'rinardi; obunachini olib tashlab bo'lmasdi | `followers_select` cheklandi; `followers_remove_follower` |
| 3 | `get_telegram_contact` 16 yoshgachaning Telegram nomini berardi | Yoshlarga — hech kimga; yopiq profil — faqat tasdiqlangan so'rov bilan; yoshlarda `telegram_private` majburiy |
| 4 | Yosh foydalanuvchi tug'ilgan yilini o'chirib profilini ochardi | Trigger eski qiymatni saqlaydi (admin tuzatadi) |
| 5 | `avatar_url` ga istalgan manzil (kuzatuv piksel) | Faqat o'z `avatars/<id>/` papkasi yoki Google rasmi |
| 6 | `avatars` omborida siyosat yo'q edi (legacy: istalgan joyga, istalgan fayl) | 2 MB, jpg/png/webp, faqat o'z papkasiga yozish/o'chirish |
| 7 | Ism uzunligi cheksiz; fikr-mulohaza spam | 60 belgi (NOT VALID); kuniga 10 ta fikr |
| 8 | Telegram'ni guruh chatiga ulash mumkin edi (guruhdagilar odatni belgilardi) | Faqat shaxsiy chat (`api/telegram.ts`) |

### Ilova
- Ochiq profil oynasi: yopiq profilda faqat avatar va @username (ism, bio, Instagram, daraja, obunalar, solishtirish yashirin).
- Telefon rasmi kesilgach 2 MB dan oshib saqlanmasdi — kesim 512 px gacha kichraytiriladi.
- Eski avatar fayli yangisi saqlangach ombordan o'chiriladi; kesish xatosida xabar.
- Bildirishnomalar (Telegram, taklif, fikr-mulohaza) ru/en foydalanuvchiga o'zbekcha chiqardi — `utils/notifText.ts`; realtime ro'yxat 50 ta bilan cheklandi.
- Obuna/obunani bekor qilish profil sonlari va ro'yxatlarni darhol yangilaydi; ro'yxat xatosi "obunachi yo'q" emas, qayta urinish.
- Profilni tahrirlashdan qaytish tarixga qo'shilmaydi (Android "Orqaga" tahrirga qaytarmaydi).
- Xato matnlari (`friendlyError`), ism 60 belgi, yutuqlar rangi mavzu o'zgaruvchilarida.

## Qoldi
- Saqlanmagan o'zgarishlar tahrirdan chiqishda ogohlantirilmaydi.
- Foydalanuvchini bloklash / shikoyat qilish yo'q.
- `notifications` uchun eski o'qilganlarni tozalash jadvali yo'q.
- `username` katta-kichik harf bo'yicha unikal emas (ilova kichik harfga majburlaydi).
- Ochiq profil oynasining yopiq ko'rinishi 360px da vizual tekshirilmagan.
