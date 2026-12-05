# UI/UX tekshiruvi — 2026-12-05

Butun ilova kodi uch qismga bo'lib ko'rib chiqildi (~130 topilma). Quyida — muhimligi
bo'yicha to'lqinlarga bo'lingan ro'yxat. Har bandda: fayl — muammo — yechim.

## 1-to'lqin. Ma'lumot yo'qoladi yoki foydalanuvchi aldanadi (eng muhim)

| # | Joy | Muammo | Yechim |
|---|-----|--------|--------|
| 1 | `features/habits/HabitsManager.tsx:174-184, 649-658` | Odatlar ro'yxatidagi savatcha odatni va butun tarixini bir bosishda o'chiradi — tasdiq ham, qaytarish ham yo'q | Tasdiq yoki 5 s "Qaytarish" toasti, tugma 40px |
| 2 | `features/habits/HealthPage.tsx:200-285` | Bitta qo'lda kiritish (+0.25 L suv) o'sha kun oxirigacha Health Connect sinxronini o'chiradi — qadamlar yangilanmay qoladi | "Qo'lda" belgisi har bir ko'rsatkich uchun alohida |
| 3 | `features/habits/NumericMetrics.tsx:40-43` | Saqlash xato bo'lsa "Mahalliy saqlandi" deydi, aslida hech qayerga saqlanmaydi | Xato toasti, qiymat saqlanmagan bo'lib qoladi |
| 4 | `components/BiometricsOnboardingModal.tsx:146-171` | Saqlash xato bo'lsa ham "saqlandi" bo'lib yopiladi; X bosilsa ham abadiy "tugatildi" deb belgilanadi | Xatoni ko'rsatish, bayroqni faqat muvaffaqiyatda qo'yish |
| 5 | `features/dashboard/Dashboard.tsx:103-110` | Odat qo'shish xato bo'lsa oyna baribir yopiladi — foydalanuvchi qo'shildi deb o'ylaydi | Xatoni oynaga qaytarish, muvaffaqiyat toasti |
| 6 | `features/groups/GroupsPage.tsx:281-282` | Har bir guruh kartasida soxta raqamlar: "x/20 A'ZO", "BUGUN 65%" | Haqiqiy qiymat yoki olib tashlash |
| 7 | Guruhlar: chiqish, a'zoni chiqarish, odat/jamoani o'chirish; `NotificationBell` "Hammasini tozalash" | Hammasi bir bosishda, tasdiqsiz | Ikki bosqichli tasdiq |
| 8 | `features/analytics/components/AiInsights.tsx:73-106`, `PremiumAiModal.tsx` | Pullik (200 tanga) AI tahlil tasdiqsiz boshlanadi; tez ikki bosilsa ikki marta yechiladi | Hamma yo'l tasdiq oynasidan, darhol "band" holati |
| 9 | `App.tsx:640` va `:836` | LevelUpToast ikki marta chiziladi (ikki oyna, ikki konfetti); har qayta chizilishda konfetti qayta otiladi; va'da qilingan "+50 tanga / 100% HP" aslida berilmaydi | Bitta joyda, useCallback, soxta mukofotlarni olib tashlash |
| 10 | `main.tsx:46-61` | Xato ekrani foydalanuvchiga xom stack trace ko'rsatadi, "keshni tozalang" deydi-yu tugma yo'q | Stack faqat dev'da, "Tozalab qayta yuklash" tugmasi, 3 tilda |

## 2-to'lqin. Noto'g'ri raqamlar va buzilgan ekranlar

- **Tahlil filtrlari** (`useAnalyticsData.tsx:51-54, 186, 576-619`): haftalik filtrda o'tgan hafta doim 0 ("↑ +100%"), odat foizi 30 kunga bo'linadi — haftada hamma "zaif", yillikda "340%". Ulashish posteri oy nomi bilan, raqamlar esa boshqa davrdan.
- **Jurnal oyna sakrashi** (`JournalPage.tsx:39-44`): kunni tanlash har safar popup ochadi; sahifada ikkita hafta navigatori.
- **Kayfiyat yozuvlari** (`DailyNotes.tsx:190-221`): 375px'da "НОРМАЛЬНО", "Juda yomon" sig'maydi.
- **Parolni tiklash sahifasi** (`ResetPasswordPage.tsx`): `duo-*` klasslari hech qayerda yo'q — sahifa umuman bezatilmagan.
- **Guruh odatini tahrirlash** (`AddGroupHabitModal.tsx:28-36`): oyna eski/bo'sh forma bilan ochiladi.
- **Ommaviy guruhlar** yorlig'i yangi guruh topmaydi; guruh kartasining faqat 36px strelkasi bosiladi.
- **Odatlarni tartiblash**: faqat sichqoncha drag — Android'da ishlamaydi.
- **Bosh sahifa tartibi**: bugungi odatlar ~550px pastda (avatar 288px, maslahat kartasi va h.k. undan oldin).
- **WeekNavigator foizi** hafta kunlari jadvalini hisobga olmaydi — hammasi bajarilgan kun <100%.
- **Android "orqaga" tugmasi** bir nechta oynani yopmaydi (do'kon tasdig'i, paketlar, jamoa oynalari, StreakOverlay).

## 3-to'lqin. Tarjima (ru/en foydalanuvchilar aralash tilni ko'radi)

Butunlay o'zbekcha qolgan joylar: nishon nomlari va tavsiflari (`utils/badges.ts`), daraja nomlari
(`utils/levels.ts`), Guide oynasi, LevelUp oynasi, tana parametrlari oynasi, reyting davr
yorliqlari, ramka nomlari, Edit Profile, tahlil filtrlari va KPI'lar, AI kartalar, Health sahifasi
birliklari, QuickLog ("DAQ", "MAKSIMAL"), AddHabitModal ("ODDIY", "SONI", "VAQT"), xato ekrani,
kirishdan oldin til tanlash yo'q.

## 4-to'lqin. Yagona ko'rinish (dizayn tizimi)

- 8 xil oyna/sheet uslubi (fon, z-index, radius, safe-area har xil) → bitta `Sheet` komponenti.
- 3 xil karta uslubi bitta ekranda; `#4ADE80`, `#161B22` qo'lda yozilgan → foydalanuvchi tanlagan rang e'tiborsiz → tema o'zgaruvchilari.
- Ikki xil toast tizimi (sonner yuqorida, tabriklar pastda), PWA banneri dockka yopishgan.
- `font-mono` jumlalarda (~25 joy) → faqat raqamlarda.
- Kichik bosish maydonlari (20–36px) → kamida 40px.
- Dock `env(safe-area-inset-bottom)` hisobga olmaydi.
- Ikki xil qora fon (`#090D16` va `#0B0F17`), shriftlar internetdan yuklanadi (oflaynda tushmaydi).

## 5-to'lqin. Tozalash

O'lik kod: `MinimalDashboardHeader`, `DailyQuestsCard`, `QuickLogMinutesModal`, `RegisterPage`,
`CoinShopModal`, App'dagi AddHabitModal bloki, ikki xil FeedbackModal.
