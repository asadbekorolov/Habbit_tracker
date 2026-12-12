# Maktab va oila auditi — 2026-12 (migratsiya 087)

Sinf rejimi (070), ota-ona bog'lanishi (077), maktablar (078) va ularning ilova
qismi (`src/features/school`, `src/features/family`, guruhdagi `SchoolCard`)
tekshirildi. Har bir topilma kodda tasdiqlangan.

## Tuzatildi

### Server — `supabase/migrations/087_school_family_hardening.sql`, test `tests/db/087-school-family-hardening.test.mjs`
| # | Muammo | Tuzatish |
|---|---|---|
| 1 | Guruh taklif kodi (8 belgi) cheksiz taxmin qilinardi: skript bilan tasodifiy sinfga kirib, 16 yoshgacha sinfdoshlarning yopiq profillarini (ism, bio, Instagram) va guruh lentasini ko'rish mumkin edi | Noto'g'ri urinishlar `group_code_attempts` ga yoziladi, kuniga 20 ta; noto'g'ri kod — `invalid` holati (xato emas, shunda urinish saqlanadi). Eski `join_group` ham shu chegarada |
| 2 | Ota-ona bog'lanishi farzandning to'liq profilini, obunalari va yutuqlarini ochardi (077 rejasiga zid: "faqat sinf natijalari") | `_can_see_private_profile` dan ota-ona sharti olib tashlandi; ota-ona hisobotni `guardian_child_report` orqali ko'radi |
| 3 | 16 yoshgacha bo'lgan ham ota-ona bo'lib ulanardi; bir vaqtda bir nechta kod bilan 10 farzand chegarasidan o'tish mumkin edi | `minor_guardian` xatosi; chegaralar qulf ostida tekshiriladi |
| 4 | Yordamchi sardor ham sinfni maktabga ulardi; maktab kodi bilan soxta sinflar ochib, maktabni 200 sinfgacha to'ldirib, haqiqiy o'qituvchilarni bloklash mumkin edi | Ulash — faqat sinf egasi; bitta o'qituvchi bir maktabga 10 tagacha sinf (`teacher_class_limit`) |
| 5 | Maktab reytingida 1–2 kishilik sinf foizi bitta o'quvchining natijasini ochib qo'yardi | 3 kishidan kam begona sinfda foiz berilmaydi (`hidden`) |
| 6 | Yangi jadvallarda standart ortiqcha huquqlar (TRUNCATE, ...) | `REVOKE ALL`, faqat `SELECT` (RLS bilan) |

### Ilova
| # | Fayl | Tuzatish |
|---|---|---|
| 7 | `useSchool.ts`, `SchoolPage.tsx` | Maktab almashganda eskisining nomi va kodi qolib ketardi (noto'g'ri kod ulashilishi mumkin edi) — tozalanadi; yangi maktab yaratilgach boshqa maktab bir lahza yuklanmaydi; ikki marta bosish ref bilan to'siladi |
| 8 | `App.tsx` | Tizimga kirmagan ota-ona `/family?code=...` havolasini ochsa, kod kirishdan keyin yo'qolardi — endi kirgach shu sahifaga qaytadi |
| 9 | `SchoolCard.tsx` | Yuklash xatosi "maktab yo'q" deb ko'rinib, qayta ulashga undardi (kunlik limit sarflanardi) — endi xato va "Qayta urinish"; ulash formasi faqat sinf egasiga |
| 10 | `SchoolPage.tsx` | O'qituvchi o'z sinfini maktab sahifasidan ham uza oladi; kichik sinfda "foiz yashirin" belgisi; raqamlar formatlandi; progress `role="progressbar"` |
| 11 | `FamilyPage.tsx`, `useFamily.ts` | Ota-ona ulangach ishlatilgan kod yashirinadi; boshqa tomon uzgan bog'lanishda ro'yxat yangilanadi; ranglar mavzu o'zgaruvchilariga o'tdi; kun sanalari o'qiladigan ko'rinishda |
| 12 | Hammasi | Tugmalar 44 px (`h-11`/`w-11`); uzish tugmalarida tasdiq holati va ism ekran o'quvchiga aytiladi; yangi xato kodlari uch tilda |

## Tekshirildi, to'g'ri
- Barcha RPC'lar `auth.uid()` ishlatadi, `search_path` o'rnatilgan, anon'ga yopiq; ichki yordamchilar mijozga yopiq.
- Ota-ona kodi: 40 bit, 48 soat, bir martalik, noto'g'ri urinish kuniga 10 ta; o'quvchi istalgan payt uzadi va kim ulanganini bildirishnomada ko'radi.
- `guardian_child_report`: faqat farzand a'zo bo'lgan sinflar, faqat uning o'z belgilari (shaxsiy odat, salomatlik, Telegram yo'q); Toshkent sanasi.
- Maktab: reyting faqat egasi va ulangan sinf sardorlariga; kod faqat egasiga; o'quvchi ismlari yo'q.
- Hisob o'chirilganda bog'lanishlar o'chadi; maktab o'chsa sinflar qoladi.

## Qoldi
- Sinf guruhi standart holatda "ochiq" (kod bilan darhol kiriladi). Endi taxmin qilish chegaralangan; xohlasangiz sinf uchun standartni "so'rov orqali" qilish mumkin (o'qituvchi har o'quvchini tasdiqlaydi).
- Guruh kodini 10–12 belgiga uzaytirish (eski kodlar ishlashda davom etadi).
- Ota-ona bildirishnomasida display name o'rniga username ham ko'rsatish (soxta "Ona" nomi).
- `/school` va `/family` hamma uchun ochiq (rol yoki yosh darvozasi yo'q) — ota-ona nazorati rejasi bilan birga hal qilish.
- Ota-ona hisobot ko'rinishi URL'da emas (Android "orqaga" sahifadan chiqadi).
- 360 px'da harness bilan ko'rilmadi (o'zgarishlar faqat tugma o'lchamlari va ranglar).

## Foydalanuvchi uchun
Push'dan keyin Supabase SQL editorida **084, 085, 086, 087** ni tartib bilan ishga tushiring.
