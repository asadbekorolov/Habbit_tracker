# Google Play'ga chiqarish — Play Console uchun tayyor javoblar

Ilova: **IDROK**, paket nomi `com.idrok.app` (`android/app/build.gradle`,
hozir `versionCode 12`, `versionName 1.1.9` — 3D personaj modellari va holatlari (yerga tegish, Profilda 3D), guruhlar 2.0, shaxsiy odatlar, iqtisod, kirish, tahlil, sog'liq va bildirishnoma auditlari, `idrok.tech`
domeni). Ushbu hujjatdagi inglizcha matnlarni
Play Console'ga to'g'ridan-to'g'ri nusxalash mumkin.

Muhim havolalar (Vercel'da ochiq):

| Nima | URL |
| --- | --- |
| Privacy policy | `https://idrok.tech/privacy.html` |
| Account deletion | `https://idrok.tech/delete-account.html` |

Eski `habit-tracker-asadbek.vercel.app` manzillari ham ishlashda davom etadi.

---

## 0. Chiqarishdan oldin

- [ ] Yangi **shaxsiy** developer hisoblari uchun: production'dan oldin
      **yopiq test (closed testing)** — kamida 12 ta tester, 14 kun. Avval
      Internal testing, keyin Closed testing trekidan boshlang.
- [ ] Reliz `bundleRelease` (AAB) bilan, mavjud `release-key.keystore` orqali
      imzolanadi (Play App Signing yoqiladi).
- [ ] Ilovada tanga **sotib olish yo'q** (faqat ishlanadi) —
      `src/utils/platformPolicy.ts`. Click/Payme faqat veb-versiyada.
- [ ] Reviewer uchun test hisob (pastda, "App access").
- [ ] Har yangi yuklashda `versionCode` bittaga oshadi (Play bir xil raqamni
      qabul qilmaydi).

### 1.1.9 (versionCode 12; 1.1.8 — 11; 1.1.7 — 10; 1.1.6 — 9; 1.1.5 — 8; 1.1.4 — 7; 1.1.3 — 6; 1.1.2 — 5) — nima o'zgardi va Console'da nimani yangilash kerak

Yangi: guruh isbotlari (kamera rasmi, **ovoz** — `RECORD_AUDIO`), izohlar,
**push-bildirishnomalar** (Firebase Cloud Messaging), sinf rejimi, ota-ona
ko'rinishi, maktab qatlami.

- [ ] **Data safety** — 5-bo'limdagi jadval yangilandi: *Audio → Voice or sound
      recordings*, *Photos*, *Messages → Other in-app messages*, *Device or other
      IDs* qo'shildi.
- [ ] **Privacy policy** sahifasi yangilangan (2026-12-10) — URL o'sha.
- [ ] **Target audience** — o'zgarmaydi (13+). Sinf/ota-ona funksiyasi
      maktab o'quvchilari (13+) uchun; 13 yoshdan kichiklarni tanlamang.
- [ ] Release notes (pastda, 10-bo'lim).

---

## 1. App content → Privacy policy

`https://idrok.tech/privacy.html`

## 2. App content → App access

"All or some functionality is restricted" — ilova kirishni talab qiladi.
Reviewer uchun **alohida test hisob** yarating (email + parol) va faqat Play
Console'ga yozing (repoga emas):

> Sign in on the login screen with the email and password below. Health
> Connect and Usage access are optional; the app works without them.

## 3. App content → Ads

**No**, the app does not contain ads.

## 4. App content → Target audience

13+ (13–15, 16–17, 18+). 13 yoshdan kichiklarni tanlamang — bu Families
siyosatini yoqadi.

## 5. App content → Data safety

Umumiy savollar:

- Does your app collect or share any of the required user data types? **Yes**
- Is all of the user data collected by your app encrypted in transit? **Yes**
- Do you provide a way for users to request that their data is deleted? **Yes**
  (in-app: Settings → Privacy & account → Delete account; web: delete-account URL)

Xizmat ko'rsatuvchilar (Supabase, Vercel, Anthropic) sizning nomingizdan
ishlov beradi — Google ta'rifiga ko'ra bu **"sharing" emas**. Shu sabab
quyidagilarning barchasi: **Collected = Yes, Shared = No**.

| Kategoriya → tur | Majburiy? | Maqsad |
| --- | --- | --- |
| Personal info → Name | Required | App functionality, Account management |
| Personal info → Email address | Required | Account management |
| Personal info → User IDs | Required | App functionality, Account management |
| Personal info → Phone number | Optional | App functionality |
| Personal info → Other info (bio, Telegram/Instagram handle, birth date) | Optional | App functionality, Personalization |
| Health and fitness → Health info (sleep duration, height, weight, calories) | Optional | App functionality, Personalization |
| Health and fitness → Fitness info (steps) | Optional | App functionality, Personalization |
| Financial info → Purchase history (store items bought with coins) | Required* | App functionality |
| Photos and videos → Photos (profile photo) | Optional | App functionality |
| App activity → App interactions (screens opened) | Required | Analytics |
| App activity → Other user-generated content (journal notes, "not done" reasons, feedback) | Optional | App functionality, Personalization |
| App activity → Other actions (daily total screen time) | Optional | App functionality, Personalization |
| App activity → Installed apps (per-app screen time: app name + minutes, only inside an AI analysis the user requests) | Optional | App functionality, Personalization |
| Photos and videos → Photos (group proof photos taken with the in-app camera) | Optional | App functionality |
| Audio → Voice or sound recordings (voice proofs, up to 90 s) | Optional | App functionality |
| Messages → Other in-app messages (comments on group check-ins) | Optional | App functionality |
| Device or other IDs (push notification token) | Optional | App functionality |

\* Faqat do'konda tanga sarflanganda yoziladi.

Yig'ilmaydi: Location, Contacts, Emails / SMS, Calendar, Music files, Files,
Web browsing, App info and performance (crash logs).

> **AI tahlil (Anthropic):** foydalanuvchi "AI tahlil" ni o'zi bosib, to'lov
> oynasida qaysi ma'lumot yuborilishini ko'rgandan keyin — odatlar, "bajarilmadi"
> sabablari, o'rtacha uyqu/kaloriya/qadam, ilovalar bo'yicha ekran vaqti (nom +
> daqiqa) va halollik auditi natijalari Vercel orqali Anthropic'ga yuboriladi
> (ism yuborilmaydi). Anthropic — xizmat ko'rsatuvchi (data processor), API
> ma'lumotini modelni o'qitishda ishlatmaydi: **Shared = No**, lekin bu turlar
> **Collected = Yes** deb belgilanadi. Hisobot `ai_coach_notes` da saqlanadi.

> Push token va bildirishnoma matni Google'ga (FCM) yetkazish uchun beriladi —
> bu ham xizmat ko'rsatuvchi, **Shared = No**. Isbot rasmlari va ovozlar faqat
> shu guruh a'zolariga ko'rinadi va ~14 kundan keyin o'chiriladi; Play'ning
> "ephemeral" ta'rifiga to'g'ri kelmaydi — **Processed ephemerally = No**.
> Ota-ona o'quvchining sinf guruhlaridagi xulosasini ko'radi (o'quvchi
> kodi bilan) — bu ilova foydalanuvchilari orasida, uchinchi tomon emas.

> Ekran vaqti: serverda kunlik **jami daqiqa** saqlanadi; halollik auditi
> belgilari serverga faqat sonlar bilan (ilova nomisiz) yoziladi (2026-12).
> Ilovalar bo'yicha ro'yxat faqat foydalanuvchi so'ragan AI tahlil ichida
> Anthropic'ga ketadi va serverda saqlanmaydi.

## 6. App content → Health apps (Health Connect)

Health features: **Activity and fitness**, **Sleep management**.

`android.permission.health.READ_STEPS`:

> IDROK is a habit tracker. It reads the daily step count to show it on the
> Health screen and in the daily summary, and to include the user's average
> steps in the personal habit analysis the user requests. Data is read only,
> never written, never used for advertising and never sold.

`android.permission.health.READ_SLEEP`:

> IDROK reads last night's sleep duration to fill in the user's daily card
> automatically (instead of manual entry) and to show how sleep relates to
> the user's habit completion in their personal analysis. Data is read only,
> never written, never used for advertising and never sold.

## 7. Sensitive permissions (agar Play Console so'rasa)

`PACKAGE_USAGE_STATS` (Usage access) — foydalanuvchi o'zi Android
sozlamalarida yoqadi; ilova oldin tushuntirish kartasini ko'rsatadi
(`AutoMetricsCard`):

> The app shows the user's total daily screen time next to their habits so
> they can reduce phone use, which is a core goal of the habit tracker. The
> total is calculated on the device; only one number per day (minutes) is
> stored on our servers. Per-app usage (app name and minutes) stays on the
> device, except when the user explicitly requests a paid AI analysis: the
> confirmation screen discloses that per-app screen time is sent to our AI
> provider (Anthropic) to generate that one report, and it is not stored.
> The feature is optional and the user grants access manually in system
> settings.

`SCHEDULE_EXACT_ALARM` — odat eslatmalari belgilangan vaqtda kelishi uchun
(foydalanuvchi o'zi tanlagan soat). Android 14+ da foydalanuvchi ruxsat beradi.

`RECORD_AUDIO` — Console alohida deklaratsiya so'ramaydi, lekin Data safety'da
Audio belgilangan bo'lishi shart. Tavsif (kerak bo'lsa):

> The microphone is used only while the user holds the record button to add
> a short voice proof (up to 90 seconds) to a group habit check-in. The
> recording is visible only to members of that group and is deleted after
> about 14 days.

`POST_NOTIFICATIONS` — eslatmalar va guruh bildirishnomalari; Android 13+ da
foydalanuvchi ruxsat beradi.

## 8. App content → Financial features

**My app doesn't provide any financial features.** (Tanga — ilova ichidagi
o'yin valyutasi, faqat ishlanadi.)

## 9. Store listing (qisqa)

- Short description (80): *Build habits with streaks, a daily routine and
  personal AI insights.*
- Kategoriya: Health & Fitness yoki Productivity.
- Skrinshotlar: Bosh sahifa, Kundalik, Tahlil (AI Tahlil), Guruhlar, Profil.

## 10. Release notes — 1.1.0

```
<uz-UZ>
Guruhlar yangilandi: rasm va ovozli isbot, izohlar, musobaqalar,
push-bildirishnomalar, sinf rejimi, ota-ona ko'rinishi va maktab paneli.
</uz-UZ>
<ru-RU>
Обновлены группы: фото- и голосовые подтверждения, комментарии, челленджи,
push-уведомления, режим класса, кабинет родителя и панель школы.
</ru-RU>
<en-US>
Groups update: photo and voice proofs, comments, challenges, push
notifications, class mode, parent view and a school dashboard.
</en-US>
```

---

## Keyinroq: tanga sotish (B variant)

Foydalanuvchilar tanga sotib olishga tayyor ekani ko'rinsa — Google Play
Billing (consumable mahsulotlar) + serverda xaridni Google Play Developer API
orqali tekshirish + `credit_payment` ga o'xshash RPC. O'zbekiston merchant
ro'yxatdan o'tishni qo'llab-quvvatlaydi (to'lov USD, O'zbekiston QQS — sizning
javobgarligingizda). Yoqish nuqtasi: `src/utils/platformPolicy.ts`.
