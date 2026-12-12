# IDROK — qilingan ishlar va loyiha holati (topshirish hujjati)

> Bu hujjat loyihada ishlaydigan keyingi yordamchi (AI yoki dasturchi) uchun.
> Avval shuni to'liq o'qing — qoidalar, joriy holat va qilinmagan ishlar shu yerda.
> Sana: 2026-12-04. Oxirgi kod commiti: `09b96e8` (`main` = `idrok/refactor`).

---

## 1. Loyiha haqida

**IDROK** — odat kuzatuvchi ilova (Android + veb). Foydalanuvchi o'zbek tilida
yozadi; barcha javoblar va hisobotlar **o'zbekcha**.

| | |
| --- | --- |
| Repo | `github.com/asadbekorolov/Habbit_tracker` (ochiq) |
| Mahalliy papka | `C:\Users\asadb\Downloads\Habbit_tracker-main\Habbit_tracker-main` (OneDrive'dagi nusxa ESKI — ishlatmang) |
| Branch'lar | `idrok/refactor` (ish), `main` (Vercel prod). Har ishdan keyin `main` fast-forward qilinadi |
| Frontend | React 18, TypeScript strict, Vite 6, Tailwind 4, framer-motion, lucide-react, React Query, react-router 7 |
| Mobil | Capacitor 8 (Android, Java). Paket `com.idrok.app`. Plaginlar `MainActivity` da `super.onCreate` dan oldin ro'yxatga olinadi |
| Backend | Supabase (Postgres + RLS + SECURITY DEFINER RPC'lar + ustun huquqlari). Loyiha `kiwrqzetpyobaemrsquq`, region `eu-central-1` (Frankfurt), pooler `aws-1-eu-central-1.pooler.supabase.com:5432` |
| Server funksiyalar | Vercel `api/` (AI tahlil — Anthropic SDK, model `claude-opus-5-5`, tuzilgan javob; Click/Payme to'lovlari; Telegram bot) |
| Veb | `https://habit-tracker-asadbek.vercel.app` |
| Admin | faqat `asadbekorolov0@gmail.com` (051: `is_admin` trigger orqali email'ga bog'langan) |

### Qat'iy qoidalar (foydalanuvchi talabi)
- **Dizayn:** faqat dark mode, fon `#090d16`; squircle kartalar `rounded-2xl` / `rounded-3xl`; zumrad aksent `#10b981`; raqam va vaqtlar `font-mono` (Geist Mono).
- **Ikonkalar:** faqat `lucide-react` SVG. **Emoji umuman yo'q** (UI'da ham, bildirishnomalarda ham).
- **Tarjima:** har bir yangi/o'zgargan matn `uz / ru / en` lug'atlarida, `t('kalit')` orqali (`src/i18n/*.ts`).
- **Vaqt:** Toshkent vaqti — `src/utils/date` (`getTashkentToday` va h.k.), serverda `tashkent_today()`.
- **Ma'lumot:** React Query kesh, odat belgilari `habitSyncQueue` orqali (offlayn navbat).
- **Har bir modal:** `useScrollLock(isOpen)` + Android "Orqaga" tugmasi uchun yopish tugmasida `data-modal-close-trigger` (global `useHardwareBackButton` DOM'dagi oxirgi trigger'ni bosadi; shuning uchun ichki modallar `createPortal(…, document.body)` bilan).
- **Ish tartibi:** har qadam — alohida commit (o'zbekcha xabar). Keyin `npm run typecheck`, `npm test`, `npm run build && npx cap sync android`, APK: `JAVA_HOME="C:\Program Files\Android\Android Studio\jbr"` bilan `android\gradlew.bat assembleDebug`. Push — faqat foydalanuvchi aytganda.
- **TEGMANG:** `android/app/release-key.keystore` va imzo sozlamalari; `.env` ga yozmang; maxfiy kalit/parolni commit qilmang. `android/app/capacitor.build.gradle` va `android/capacitor.settings.gradle` dagi o'zgarishlar faqat qator oxiri (CRLF) — commit qilinmaydi.

---

## 2. Migratsiyalar va baza (MUHIM — yangi tartib)

Endi bazaga o'zgarish **faqat** `supabase/migrations/NNN_nom.sql` orqali va
**jurnal bilan** kiradi. SQL Editor'da qo'lda ishga tushirish shart emas.
To'liq qo'llanma: `supabase/MIGRATIONS.md`.

- **Jurnal:** `app_meta.schema_migrations` (anon/authenticated uchun yopiq). Prod bazada **002–056 `adopt` qilingan** (55 ta, SQL qayta ishga tushirilmagan). **057–059** CI orqali qo'llangan. Keyingi migratsiyalar ham `main` ga push'dan keyin CI `migrate` job orqali qo'llanadi (`production` environment tasdig'i yoqilgan bo'lsa — GitHub Actions'da "Review deployments" tasdig'idan keyin). Tekshirish: `npm run db:status`.
- **Buyruqlar:** `npm run db:status` · `npm run db:migrate` (`-- --dry-run`) · `npm run db:adopt -- --through NNN` (faqat bir martalik edi, bajarilgan).
- **Ulanish:** `SUPABASE_DB_URL` muhit o'zgaruvchisi (Session pooler). TLS Supabase CA bilan to'liq tekshiriladi: `supabase/certs/prod-ca-2021.crt` (ommaviy sertifikat, commit qilingan).
- **CI** (`.github/workflows/ci.yml`): har push/PR'da `typecheck`, `npm test`, `build`. `main` ga push'da `migrate` job kutilayotgan migratsiyalarni qo'llaydi — GitHub'da `SUPABASE_DB_URL` secret va `DB_AUTO_MIGRATE=true` o'zgaruvchisi **o'rnatilgan**, `production` environment (ixtiyoriy tasdiq) bilan.
- **Yangi migratsiya qoidasi:** keyingi raqam `060_…`; `BEGIN; … COMMIT;`; qayta ishga tushirishga chidamli (`IF NOT EXISTS`, `CREATE OR REPLACE`, qaytish turi o'zgarsa avval `DROP FUNCTION IF EXISTS`); test `tests/db/060-….test.mjs`. Qo'llangan faylni tahrirlamang — yangi raqam qo'shing.
- **Tartib:** avval baza, keyin kod (Vercel `main` ni parallel deploy qiladi).
- Repoda `001` yo'q; 002–046 jonli bazada qo'lda qo'llangan. To'liq sxema: `npm run db:baseline` (`supabase/baseline/`).

### Testlar
- `npm test` = unit (`tests/*.test.ts`) + migratsiya testlari (`tests/db/*.test.mjs`, PGlite — xotiradagi Postgres). Hozir **140/140**.
- `tests/db/harness.mjs` — umumiy vositalar; `tests/db/legacy-schema.sql` — Supabase muhiti yaqinlashuvi + 047 dan oldingi sxema.
- `tests/db/chain.test.mjs` — nomlar qoidasi va 047+ har biri ketma-ket 2 marta qo'llanishi.
- `tests/db/migrator.test.mjs` — ishga tushirgich (adopt, xato, tartib, checksum, huquqlar).
- Pure modullar `.ts` kengaytma bilan import qilinadi (`node --test`).

---

## 3. Bajarilgan ishlar (xronologik)

### 3.1. Oldingi bosqichlar (qisqacha)
UI/UX audit va tuzatishlar (yagona odat kartasi, dock ostida kontent, atamalar,
ikonkalar), odat tafsilotlari oynasi + zanjirni muzlatish RPC (050), `+` tezkor
menyu, "Bilasizmi?" maslahatlar, Profil "Barcha bo'limlar", Lenta olib
tashlandi, admin faqat bitta email (051), hafta kunlari (052) va aqlli zanjir,
odat tahlili ("soat nechada", 053 `completed_at`), Android bosh ekran vidjeti
"IDROK — Bugungi odatlar" (native `IdrokWidgetProvider`), Kundalik hafta
navigatori, Android "Orqaga" — haqiqiy sahifalar tarixi (LIFO, `utils/navStack`),
Sozlamalar qayta qurildi, personaj (vaqtinchalik video `CharacterVideo`),
`PageHeader`, React #310 va AI tahlil tuzatishlari.

### 3.2. "Bajarilmadi" sababi va zanjir — `4c84b64`
Migratsiya 054 (`habit_logs.fail_reason`, `set_habit_fail_reason` RPC, 500 belgi,
done bo'lsa NULL). Bosh sahifada ✓/✕; ✕ — sabab oynasi (`HabitFailReasonModal`) +
muzlatish taklifi; zanjir ko'zga tashlanadi.

### 3.3. AI tahlil — foydalanuvchining "raqamli aksi" — `1ea4446`
`src/utils/aiTwin.ts` (uzilgan zanjirlar, sabablar formati), AI'ga 30 kunlik
sabablar va uzilgan zanjirlar yuboriladi; `api/ai-analysis.ts` prompti "sen"
murojaatida, sabablarni guruhlaydi, foydalanuvchi iborasini keltiradi, sabab
matnini buyruq emas — ma'lumot deb biladi. Natija: kuchli tomonlar / zaif
nuqtalar va sabablar / 3 aniq harakat.

### 3.4. Avtomatik uyqu va ekran vaqti — `003fe5a`
Native `IdrokScreenTimePlugin` (UsageStatsManager, `PACKAGE_USAGE_STATS`,
faqat kunlik jami daqiqa), Health Connect'dan o'tgan tun uyqusi
(`utils/autoMetrics.ts`), `services/autoMetricsService.ts` — `health_logs` ga
yozadi (ochilish/qaytish/fon). Kundalikdagi qo'lda slayderlar o'rniga
`AutoMetricsCard`.

### 3.5. Profil, pastki panel, a'zolar — `09f7247`
Dumaloq avatar; sozlanadigan dock (`utils/dockConfig.ts`, 3 tagacha bo'lim,
Asosiy va Profil doim); guruh/reytingda to'liq ism (`utils/publicName.ts`);
migratsiya 055 `get_public_profile_stats` (faqat yig'ma raqamlar, yopiq profil);
boy `PublicProfileModal`.

### 3.6. Telefon sinovidan keyingi 4 ta UI tuzatish
- `b609c35` — Bosh sahifadan "Kun jarayoni / Bugungi odatlar" ichki kartasi olib tashlandi (native vidjet saqlangan).
- `db82177` — `CustomTimePickerModal` qayta yozildi (Soat 00–23 / Daqiqa 00–59 scroll-snap ustunlari, o'qlar, 07/09/13/21 tezkor, Bekor/Tozalash/O'rnatish, portal). Barcha `<input type="time">` almashtirildi.
- `ec2c020` — AI natija sarlavhasi "AI Tahlil"; `CharacterVideo` `variant: 'full' | 'closeup'` (closeup: `object-top scale-[1.85] origin-top`).
- `6449680` — Tahlil sahifasi sarlavhasi ixcham: avatar yo'q, "Tahlil" + Shaxsiy/Reyting.

### 3.7. Sabab matni, bezaklar, fikr-takliflar
- `63bd548` — sabab placeholder'i neytral ("Bugun rejam o'zgarib…"), uz/ru/en.
- `f71cee1` — **Bezaklar (056, 1-qism):** `coin_purchases.expires_at` (trigger), narxlar Bronza 300 / Kumush 600 / Oltin 1000 / Yaltiroq ism 800, muddat **20 kun**; yechish muddatni kuydirmaydi; `equip_cosmetic('glow', …)`; faol bezakni qayta sotib bo'lmaydi (`already_active`); muddat tugagach "Yana sotib olish"; reyting va `cleanup_expired_frame` `expires_at` bo'yicha. Frontend `utils/cosmetics.ts` (narxlar test orqali 056 bilan solishtiriladi).
- `0b60222` — **Fikr-takliflar (056, 2-qism):** `user_feedback` yagona jadval (`type`: bug/suggestion/question/feedback, `is_read`, `read_at`); RLS — faqat admin o'qiydi/belgilaydi/o'chiradi; `AFTER INSERT` trigger adminga "Yangi fikr va taklif" bildirishnomasi (`link: admin?tab=feedback`); RPC `get_all_feedback` (to'liq ism, email, tur), `set_feedback_read`, `delete_feedback`, `reply_to_feedback` (emoji'siz). Admin panelda "Fikr va takliflar" tabi: o'qilmaganlar badge'i, filtr, belgilash, tasdiqli o'chirish. Fikr oynalarida Xatolik/Taklif/Savol tanlovi.

### 3.8. Migratsiya infratuzilmasi
- `4ebb907` — PGlite testlari repoga ko'chirildi; **041 tuzatildi** (toza bazada "cannot change return type" xatosi — endi avval `DROP FUNCTION`).
- `40fe78c` — `scripts/db-migrate.mjs` + `scripts/lib/migrator.mjs` (jurnal, checksum CRLF'siz, advisory lock, xatoda ROLLBACK, tartib himoyasi, jurnal bo'sh bo'lsa `up` ishlamaydi, `status` 047–056 izlaridan `--through` taklif qiladi); GitHub Actions CI.
- `4100818`, `6b53ef4` — Supabase CA bilan TLS (`scripts/lib/pgSsl.mjs`, `DB_SSL_CA`).
- Prod bazada `adopt --through 056` bajarildi (oldin 056 ning har bir qismi faqat o'qib tekshirildi).

### 3.9. Google Play tayyorgarligi (A variant)
- `f6225c1` — **Android/iOS ilovada tanga SOTIB OLISH yo'q** (Google Play: raqamli narsa faqat Play Billing orqali; Click/Payme'ga yo'naltirish ham, "vebda sotib oling" havolasi ham taqiqlangan). Ilovada "Tanga qanday ishlanadi" kartasi. Veb-versiyada Click/Payme qoladi. Bitta qaror nuqtasi: `src/utils/platformPolicy.ts` (`canBuyCoins(platform)`).
- `9404871` — `public/privacy.html` va `public/delete-account.html` (uz/ru/en, dark). `DeleteAccountModal` avval hech qayerdan ochilmasdi — endi **Sozlamalar → Maxfiylik va hisob → Akkauntni o'chirish**; yonida siyosat havolasi; kirish sahifasi pastida havola (`utils/openPublicPage.ts`).
- `3bfc073` — `docs/PLAY_STORE.md`: Data safety jadvali, Health apps (READ_STEPS / READ_SLEEP) asoslari, usage access izohi, app access, target audience 13+, yopiq test talabi.

### 3.10. Vercel deployi tiklandi — `4e63a43`
2026-09-07 dan beri **barcha** Vercel deploylari `npm install` bosqichida
`ERESOLVE` bilan yiqilgan (`@codetrix-studio/capacitor-google-auth` peer
`@capacitor/core@^6`, loyihada 8). Prod veb va `api/` (AI tahlil) avgust
kodida qolgan, yangi baza bilan mos emas edi ("permission denied for table
profiles", AI "Server bilan bog'lanib bo'lmadi"). Yechim: `.npmrc`
(`legacy-peer-deps=true`). Deploy holatini GitHub Deployments API'dan tekshirish
mumkin (Vercel statusi commit'ga yoziladi).

### 3.11. Narx muvozanati va tozalash
- `efa5b8c` — **057:** narxlar Bronza **150** / Kumush **300** / Yaltiroq ism **400** / Oltin **600** (20 kun); 039 admin statistikasi faol ramkalarni `expires_at > now()` bo'yicha sanaydi; `get_effective_cosmetics(uuid[])` — boshqa foydalanuvchilarning faqat amaldagi ramka/yaltirashi (ommaviy profil oynasi shundan foydalanadi; guruh ro'yxatlarining o'zida bezak ko'rsatilmaydi). `tests/cosmetics.test.ts` frontend narxlarini eng oxirgi migratsiya bilan solishtiradi.
- `0930f42` — `[DEBUG ROUTINES]` loglari olib tashlandi; `src/services/*` dagi xato matnlari `svc_* / ai_err_* / sync_*` kalitlariga o'tdi (`src/utils/serviceT.ts` — React'dan tashqarida `st()`); `habitSyncQueueCore` tarjimani `deps.translate` orqali oladi; eski `get_leaderboard()` / `get_user_rank_efficiency` zaxiralari olib tashlandi.

---

### 3.12. Xavfsizlik yangilanishi — `afffc57`
Capacitor 8.5.0 → **8.5.1** (critical GHSA-rvm3-566m-v7fv: ichki HTTP proxy
orqali ilova manzilida tashqi kontent). `npm audit fix` — production
paketlarida 0 zaiflik. Vite 6.3.5 → 6.4.4 (dev server; qolgan bitta
"moderate" faqat Vite 7 bilan yopiladi). `versionCode 2`, `versionName 1.0.1`.
AI tahlildagi "tanga yechilmadi" xatosi: Vercel'dagi `SUPABASE_SERVICE_ROLE_KEY`
noto'g'ri edi — foydalanuvchi almashtirdi, AI tahlil jonli serverda ishlaydi.

### 3.13. Taklif tizimi va ulashish posteri
- `c80e72e` — **058:** `profiles.referral_code` (7 belgi, 0/O/1/I/L yo'q,
  unikal; mavjudlarga berildi, yangilariga BEFORE INSERT trigger) va
  `referred_by` — mijoz o'qiy/yoza olmaydi; `referral_rewards` (RLS, mijozga
  huquq yo'q, `referred_id UNIQUE`); `apply_referral_code(p_code)` — o'zini,
  ikkinchi marta, 48 soatdan eski akkaunt, o'zaro (A↔B) va bloklangan
  foydalanuvchi kodi rad etiladi; do'st **+50**, taklif qiluvchi **+100**
  tanga va bildirishnoma (`link: profile:<do'st id>`); taklif qiluvchi
  sutkada ko'pi bilan **10** marta mukofot oladi (keyin 0, do'st baribir +50).
  `get_my_referral_info()` — kod, `can_apply`, muddat, taklif qilinganlar
  soni, ishlangan tangalar.
- `604f9ea` — `?ref=KOD` `main.tsx` da saqlanadi (`utils/referral.ts`), kirgach
  `useReferralAutoApply` qo'llaydi (tarmoq xatosida keyin qayta urinadi).
  Profil: `InviteFriendsCard` → `InviteFriendsModal` (nusxalash, ulashish,
  Telegram, statistika, 48 soat ichida kodni qo'lda kiritish).
  `utils/share.ts` — umumiy ulashish yordamchilari.
- `4d0e0a4` — `ShareAnalyticsModal` + `AnalyticsPoster`: Story 9:16
  (1080x1920) va Post 1:1 (1080x1080) PNG. Telegram tugmasi natija va taklif
  havolasini matn sifatida yuboradi (Telegram'ning ochiq ulashish havolasi
  rasm qabul qilmaydi); Ulashish — PNG; Rasmni saqlash — Documents/IDROK,
  bo'lmasa ulashish oynasi. Personaj — `idle-poster.jpg` statik kadri.
  Shriftlar `utils/posterFonts.ts` orqali PNG ichiga joylanadi.

### 3.14. Odatlar to'plamini ulashish
- `30cd996` — **059:** `habit_packs` (kod, muallif, sarlavha 1–80, `items`
  1–30 ta, `imports_count`; RLS — egasi o'zinikini ko'radi/o'chiradi, yaratish
  faqat RPC orqali) va `habit_pack_imports` (mijozga yopiq). `items` — faqat
  sozlamalar: `name, emoji, type, target_value, unit, days_of_week,
  scheduled_start, scheduled_end` (bazada `title/category/habit_type`
  ustunlari yo'q — haqiqiy ustunlar ishlatildi; `description`, loglar,
  zanjirlar, id'lar kiritilmaydi). `create_habit_pack(p_title, p_habit_ids)` —
  faqat o'z odatlari (`habit_not_owned`), kuniga 20 ta to'plam;
  `get_habit_pack(p_code)` — sarlavha, muallif ommaviy ismi (to'liq ism →
  display_name → @username; alohida `get_public_name` funksiyasi yo'q),
  odatlar, `is_own`; `import_habit_pack(p_code, p_selected_indices)` —
  0 dan boshlanuvchi indekslar yoki NULL (hammasi), yangi mustaqil odatlar,
  o'z to'plami rad etiladi (`own_pack`), `imports_count` har foydalanuvchi
  uchun bir marta oshadi.
- `17bb4bd` — Odatlar sahifasida "Odatlarni ulashish" → `ShareHabitsModal`
  (salbiy odatlar sukut bo'yicha belgilanmagan; havola
  `?pack=KOD&ref=TAKLIF_KODI`). `?pack` `main.tsx` da saqlanadi
  (`utils/habitPack.ts`), kirgach `HabitPackImportGate` →
  `ImportHabitPackModal` (hammasi yoki tanlanganlari, keyin `habits` keshi
  yangilanadi).
- `347bc55` — Ilova ichida "Kod orqali olish" (`KeyRound`) →
  `EnterPackCodeModal`: kod avval `get_habit_pack` bilan tekshiriladi (xato
  oynaning o'zida), topilsa `ImportHabitPackModal` ochiladi. Brauzerga o'tish
  shart emas.
- `9d2263a` — `versionName 1.0.2`, `versionCode 2`. Telefonda tasdiqlangan:
  9:16 / 1:1 posterlar, ramka, yaltiroq ism va PNG eksporti.

### 3.15. Telefon sinovidan keyingi 3 ta UI tuzatish

- `b5945ec` — `PublicProfileModal`: yuqoridagi takroriy "Telegram orqali bog'lanish" tugmasi olib tashlandi; faqat pastdagi ("Kuzatilmoqda" ostidagi) Telegram tugmasi qoldi.
- `d287ccc` — `HabitsManager`: "+ + Yangi odat"dagi ortiqcha `+` olib tashlandi; 4 tugma `grid-cols-2 gap-2.5` panjarada (Yangi odat / Paket, Odatlarni ulashish / Kod orqali olish). Matnlar `t()` orqali; 360px'da uchala tilda sig'adi (ruscha "Поделиться привычками" ikki qatorga o'raladi). Odat bo'lmasa ulashish tugmasi o'chirilgan holatda.
- `7b0bf82` — `InviteFriendsModal`: kartadagi xom `habit-tracker-asadbek.vercel.app/?ref=...` qatori olib tashlandi; havola "Ulashish" va "Telegram" matnida yuborilishda davom etadi.

### 3.16. `.uz` domenga tayyorgarlik — `1d1441f`

- Sayt manzili bitta joyda: `src/config/site.ts`.
  - `SITE_URL` — taklif va to'plam havolalari, poster;
  - `API_SITE_URL` — ilovadan `/api` chaqiruvlari, ataylab vercel.app'da qoladi, chunki o'rnatilgan eski versiyalar ham shu manzilga murojaat qiladi.
- `privacy.html` va `delete-account.html` nisbiy havolalarda — istalgan domenda ishlaydi.
- Testlar manzilni qattiq yozmaydi (141/141).
- Domen olingach bosqichma-bosqich tartib: `docs/DOMAIN.md` (Vercel, Supabase Auth Redirect URLs, `APP_PUBLIC_URL`, bitta qator kod, `versionCode` oshirish).
- Muhim: vercel.app'ni yangi domenga redirect qilmaslik kerak.

### 3.17. To'plam ilovada ochiladi — `603eb8a`

- **.idrok fayl.** Ulashish oynasida (faqat ilovada) "IDROK fayli sifatida yuborish" tugmasi bor. U `<nom>.idrok` faylini yaratadi: ichida JSON — format, kod, nom, taklif kodi, havola.
- **Faylni ochish.** Manifest `.idrok` faylni ikki yo'l bilan taniydi: fayl nomi yo'lda bo'lsa (`pathPattern`), yoki fayl `application/octet-stream` turida kelsa.
  - `IncomingPackLinks` faylni `Filesystem.readFile` bilan o'qiydi va undan faqat kodni oladi; to'plamning o'zi serverdan (`get_habit_pack`) yuklanadi.
- **Havola formati.** Havolalar endi `/p/KOD?ref=X` ko'rinishida; eski `?pack=KOD` havolalar ham ishlaydi.
  - `/p/` yo'li uchun App Links yoqilgan (`autoVerify`).
  - `public/.well-known/assetlinks.json` ichida hozircha faqat upload kaliti barmoq izi bor: `98:3A:…:FC:28`.
- **Maxsus sxema va banner.**
  - `idrok://pack/KOD` sxemasi ilovani ochadi.
  - Vebda, Android brauzerida "IDROK ilovasida ochish" banneri chiqadi (`intent://` havola).
- **Ilova ochiq paytida.** Kelgan kod hodisa orqali uzatiladi: qabul qilish oynasi va taklif kodini qo'llash darhol ishlaydi.
- **Hali qilinmagan:**
  1. Play Console → App integrity'dagi **App signing key** SHA-256 barmoq izini `assetlinks.json` ga qo'shish. Busiz Play'dan o'rnatilgan ilovada App Links tasdiqlanmaydi.
  2. Debug APK boshqa kalit bilan imzolangan, shuning uchun unda App Links ishlamaydi. `.idrok` fayl, banner va kod kiritish esa ishlaydi.
  3. Telegram faylni qanday turda va qaysi yo'l bilan uzatishi telefonda tekshirilmagan.
  4. `.idrok` va `application/octet-stream` filtrlari tufayli IDROK boshqa noma'lum fayllar uchun ham "Ochish" ro'yxatida chiqishi mumkin. Bunday fayl ochilsa, ilova "IDROK to'plami emas" xabarini ko'rsatadi.

### 3.18. 2D qatlamli personaj va kiyimlar — `277196a`…`0e993e2`

Video personaj (`idle.mp4`) o'rniga kod bilan chiziladigan SVG personaj. To'liq tavsif: `docs/CHARACTER_2D.md`.
- **Dvigatel** (`components/character/IdrokCharacter2D.tsx`) 4 qatlamdan iborat:
  1. aura va poydevor (g'alabada 900 ms halqa);
  2. tana — jins va BMI qomati;
  3. kiyim slotlari (`head` / `top` / `bottom` / `shoes`), bo'sh slotda asosiy sport kiyimi;
  4. holat — `idle`, `shoe_tie` (navbatdagi odat sport bo'lsa), `morning_stretch` (05–09), `resting` (22–05), `celebrate` (odat belgilanganda).
- **Kiyim pozaga moslashadi.** Hamma qism bitta skeletga (ikki bo'g'inli IK, `utils/characterRig.ts`) chiziladi, shuning uchun kiyim har pozada tanaga yopishadi.
- **Tayyor rasmlar.** `public/assets/character/2d/manifest.json` ga yozilgan PNG/WebP qatlamlar SVG o'rniga chiziladi. Hozir manifest bo'sh, ya'ni hammasi SVG.
- **Qayerda ishlatiladi:** Bosh sahifa (`HeroCharacterStage`), Profil, Jurnal (`MiniPipAvatar`), AI tahlil (bust), ulashish posteri.
- **060 migratsiya (server):**
  - `profiles.gender` — faqat o'zi ko'radi;
  - `wearable_items` — 10 ta kiyim, narxlari 100–350;
  - `user_wearables` (kiyimlar doimiy) va `user_loadout`;
  - RPC: `get_my_wearables`, `purchase_wearable`, `equip_wearable`.
- **Do'kon → "Kiyimlar".** Jonli personaj, slotlar, sinab ko'rish, sotib olish va kiyish/yechish. `?tab=wearables` havolasi bu bo'limni ochadi; Bosh sahifa va Profildagi kiyim tugmasi shu havolaga olib boradi.
- **Darhol yangilanish.** Kiyimlar React Query keshida (`['wearables', uid]`). Kiyish optimistik: server xato bersa, avvalgi holat qaytariladi.
- **Jins.** "Shaxsiy parametrlar" oynasida tanlanadi (Erkak/Ayol). Alohida so'rov bilan yoziladi, shuning uchun 060 qo'llanmagan bo'lsa ham bo'y va vazn saqlanadi.
- **Hali qilinmagan:**
  1. 060 prod bazaga qo'llangan (2026-11-30). Kiyimlar bo'limi hozir yashirin (3.19).
  2. Telefonda sinalmagan: animatsiyalar tezligi, kichik ekranda kiyim eskizlari, jins tanlovi.
  3. Boshqa foydalanuvchilarning personaji (ommaviy profil) ko'rsatilmaydi — `user_loadout` faqat egasiga ochiq.

### 3.19. Personaj — jins va BMI rasmi — `141553c`, `76c6a68`

- **Rasmlar.** Foydalanuvchi bergan ikkita Gemini sprite sheet'i (erkak va ayol, 2 qator × 9 figura) `scripts/slice-characters.mjs` bilan kesildi. Natija — 36 ta shaffof WebP: `public/assets/character/<male|female>/bmi_18.webp … bmi_35.webp`, jami ~756 KB, har biri 311×699.
- **Formula.** `bmiStep = min(35, max(18, floor(bmi)))`, `bmi` yaxlitlanmagan holda olinadi. Rasm yo'li `characterSpriteSrc(jins, bmi)` (`utils/characterAssets.ts`). Jins tanlanmagan bo'lsa — `male`.
- **Profil — shohsupa.** To'liq bo'yli personaj, zumrad nur, poydevor, `animate-breathe` (3.5 s). Ostida `BMI: 22.2 • Normal vazn`. Vazn o'zgarsa, `CharacterSprite` rasmni 300 ms da silliq almashtiradi.
- **Mini-PIP.** Rasmning yuqori qismi (yuz va yelka). Rasm yuklanguncha yoki xato bo'lsa — SVG siluet.
- **Bosh sahifa.** Katta personaj kartasi (`HeroCharacterStage`) olib tashlandi. O'rnida ixcham qator: Mini-PIP va navbatdagi odat.
- **AI tahlil va ulashish posteri** ham shu rasmni ko'rsatadi.
- **Jins tanlagich.** "Shaxsiy parametrlar" oynasida `Mars` / `Venus` ikonkalari qo'shildi.
- **Kiyimlar bo'limi yashirin.** Sotib olingan kiyim Profil va Mini-PIP rasmida ko'rinmaydi, shuning uchun Do'kon → "Kiyimlar" vaqtincha yashirildi (`src/config/features.ts`: `WARDROBE_ENABLED = false`). 060 migratsiya, RPC'lar, `WardrobeSection` va SVG Paper-Doll dvigateli (3.18) saqlangan. Kiyim qatlamlari rasmga moslab chizilgach, bayroqni `true` qilish kifoya. `?tab=wearables` havolasi hozir "Hammasi" bo'limini ochadi.
- Telefonda hali sinalmagan.

### 3.20. Personaj rasmi telefonda chiqmagan edi — tuzatildi

- **Belgi.** Debug APK'da Profil va Mini-PIP'da rasm o'rniga SVG siluet qolib ketardi; `BMI` yozuvi esa to'g'ri edi.
- **Sabab** — `CharacterSprite` dagi poyga xatosi:
  - rasm keshdan tez yuklansa, `onLoad` mount effektidan oldin ishlardi;
  - effekt "yuklandi" belgisini qayta `false` qilardi va rasm boshqa yuklanmasdi.
  - Fayllarning o'zi APK ichida bor edi (36 ta).
- **Tuzatish:**
  - holat endi "qaysi src yuklandi" ko'rinishida saqlanadi;
  - `complete` holati layout effektda tekshiriladi;
  - xato bo'lsa, `console.warn` URL bilan yoziladi.
- **Rasmlar ko'chirildi.** Ular `public/` dan `src/assets/character/` ga ko'chirildi va `import.meta.glob` (`utils/characterSprites.ts`) orqali ulanadi. Endi URL'lar hash'li, kesh muammosi bo'lmaydi.

### 3.21. Halollik auditi va telefon nazorati (Integrity & Screen-Time Audit)

- **Native.** Mavjud `IdrokScreenTime` plaginiga yangi metod qo'shildi: `getDailyAppUsage({ startMs, endMs?, limit? })`. U har bir ilova uchun nomi, daqiqalari, o'yinmi-yo'qligi va soatlar kesimidagi daqiqalarni qaytaradi. Yangi plagin yozilmadi.
  - `PACKAGE_USAGE_STATS` ruxsati oldindan bor edi.
  - Manifestga ishga tushiriladigan ilovalar uchun `<queries>` qo'shildi — ilova nomi va turini o'qish uchun. `QUERY_ALL_PACKAGES` kerak emas.
- **Bosish jurnali** (`services/tapJournal.ts`). Har bosish navbatga tushgan zahoti (`habitSyncQueue.onEnqueue`) qurilmada yoziladi. Shuning uchun oflayn navbat belgilarni keyin birdaniga yuborsa ham "yoppasiga belgilash" noto'g'ri chiqmaydi. Eski oflayn belgilarni ko'chirish jurnalga yozilmaydi.
- **Qoidalar** (`utils/integrityRules.ts`, testlar — `tests/integrityAudit.test.ts`):
  - `BURST_CHECK` — 10 soniyada 3+ turli odat "bajarildi";
  - `LATE_NIGHT_DUMP` — 23:45–23:59 da 2+ odat;
  - `DISTRACTION_CONFLICT` — belgilangan soatda Instagram, TikTok, YouTube va boshqa chalg'ituvchi ilovalar yoki o'yinlarda 25+ daqiqa (salbiy odatlar tekshirilmaydi);
  - `SCREEN_TIME_EXCUSE` — chalg'ituvchi ilovalarda kuniga 90+ daqiqa bo'lgan kunda sport yoki o'qish odati bajarilmagan yoki "vaqt bo'lmadi" degan sabab yozilgan.
  - Halollik indeksi: 7 kunlik "bajarildi" belgilaridan shubhalilar ulushi ayiriladi, har ekran vaqti bahonasi uchun yana −5.
  - Ogohlantirish: indeks 75% dan past yoki 3+ flag.
- **061 migratsiya** — `habit_audit_flags` jadvali:
  - mijoz faqat o'qiydi; INSERT, UPDATE va DELETE yopiq;
  - flaglar `report_audit_flags(jsonb)` orqali qo'shiladi. U turi, sanasi (oxirgi 7 kun), kalit, odat egaligi va hajmini tekshiradi, bir xil kalit ikki marta yozilmaydi.
- **Tahlil sahifasi.** "Halollik indeksi" kartasi qo'shildi: indeks, flaglar turi bo'yicha, oxirgi 3 ta flag. Ruxsat bo'lmasa "Telefon nazoratini yoqish" tugmasi, ruxsat bo'lsa bugungi top-3 ilova. Ogohlantirishda AI tahlil sarlavhasidagi personaj kartasi qizil nurda chiqadi.
- **AI.**
  - Payload'ga ilovalar va daqiqalar (bugun, kecha, o'tgan kun; top-5), Halollik indeksi va flaglar qo'shildi.
  - `api/ai-analysis.ts` system prompti "qattiqqo'l va xolis raqamli aks" ohangiga o'tdi: bahonani ekran vaqti bilan yuzma-yuz qo'yadi. Haqorat va shaxsiyatga tegish taqiqlangan, flag "dalil, hukm emas", emoji yo'q.
- **Maxfiylik.** `privacy.html` (uz/ru/en) yangilandi. Avval "ilovalar ro'yxati hech qayerga yuborilmaydi" deyilgan edi. Endi: ilovalar bo'yicha daqiqalar qurilmada o'qiladi, flag tafsilotlari serverda saqlanadi, AI tahliliga top ilovalar nomi va daqiqalari yuboriladi.
- **Hali qilinmagan:**
  1. Play Console → Data safety'ni yangilash. "App activity / App interactions" va "Other user-generated content" yig'iladi va Anthropic'ka (AI) uzatiladi — faqat foydalanuvchi so'raganda.
  2. Telefonda sinash: ruxsat oynasi, ilova nomlari (ba'zi qurilmalarda paket nomi chiqishi mumkin — tanish ilovalar uchun JS nom qo'yadi), soatlar kesimi.
  3. Flaglar qurilmada hisoblanadi — qurilma ularni yubormasa server bilmaydi. Bu o'z-o'zini tahlil vositasi, mukofot bilan bog'liq emas.

### 3.22. 3D avatar (VRM), kuchlar va soatlik skillar

To'liq tavsif: `docs/AVATAR_3D.md`.
- **Format.** Foydalanuvchi "o'yindagidek avatar" so'radi — 3D, anime, keyinchalik janglar. Shuning uchun format **VRM 1.0** tanlandi (VRoid Studio'da yaratiladi). Chizish: `three.js` 0.187 va `@pixiv/three-vrm` 3.5.5, versiyalar aniq qotirilgan.
- **Dvigatel** (`src/features/avatar3d/`):
  - `clips.ts` — kalit kadrli animatsiyalar: idle, stretch, rest, pushup, run, guard, celebrate, wave, punch, hit;
  - `AvatarScene.ts` — sahna, silliq o'tish, VRM yuz ifodalari va ko'z qisish, BMI bo'yicha tana;
  - `mannequin.ts` — VRM bo'lmaganda zaxira manekan, skeleti VRM bilan bir xil;
  - `AvatarStage.tsx` — Bosh sahifa kartasi.
  - `three.js` alohida chunk'da (~782 KB), ekrandan chiqsa to'xtaydi, WebGL bo'lmasa rasm ko'rinadi.
- **Bosh sahifa.** Katta 3D sahna qaytdi:
  - holat vaqt va navbatdagi odatga qarab;
  - odat belgilansa — g'alaba;
  - bosilsa — qo'l silkitish yoki zarba;
  - pastda 4 kuch va Quvvat; bosilsa — Do'kon → Skillar.
  - Profil va Mini-PIP hali jins + BMI rasmida.
- **062 migratsiya:**
  - `_habit_stat_kind` — odat nomidan kuch turi (mijozdagi nusxa `utils/characterStats.ts`, test ikkalasini solishtiradi);
  - `_character_stats(uid)` — faqat server: odatlar (30 kun), daraja, kiyim bonusi va faol skillar;
  - `get_character_stats()` va `purchase_skill(id)` — 12 ta skill, soatlik; har kuchga faol bonus ≤ +15 (`skill_cap`);
  - `wearable_items.stat_bonus` qo'shildi.
- **Do'kon → "Skillar".** Har kuch: asosiy, kiyim, skill bonusi, qolgan vaqt, sotib olish tugmalari.
- **Hali qilinmagan:**
  1. VRoid modellar (`src/assets/avatars/male.vrm`, `female.vrm`) — foydalanuvchi yaratadi. Shu paytgacha manekan ko'rinadi.
  2. Telefonda sinalmagan: 3D tezligi, batareya, kuchsiz qurilmalar.
  3. Kiyimlar 3D modelda yo'q, shuning uchun Kiyimlar bo'limi hali yashirin. Janglar keyingi bosqichda.

### 3.23. Guruhlar 2.0 (G4–G16) va audit — `docs/groups-vision-2026-12.md`

- 13 bosqichda guruhlar to'liq qayta qurildi: lenta, reaksiya, turtki, e'lon (067);
  rasmli isbot va tasdiqlash rejimlari (068); musobaqalar (069); sinf rejimi va
  voyaga yetmaganlar himoyasi (070); taymer va Health Connect (071); qo'shilish
  so'rovi, ovozsiz rejim, hisobot (072); jamoalar musobaqasi va nishonlar (073);
  izohlar va ovozli isbot (074); Android push / FCM (075, `docs/push-setup.md`);
  a'zolar limiti 30/200 Star (076); ota-ona ko'rinishi `/family` (077); maktab
  qatlami `/school` (078); audit tuzatishlari (079, 080, `docs/groups-audit-2026-12.md`
  2-qism); shaxsiy odatlar auditi (082, `docs/habits-audit-2026-12.md`); iqtisod auditi (083, `docs/economy-audit-2026-12.md`); kirish va sinxron auditi (084, `docs/auth-sync-audit-2026-12.md`); profil va ijtimoiy maxfiylik (085, `docs/profile-social-audit-2026-12.md`); admin va xavfsizlik (086, `docs/admin-security-audit-2026-12.md`); maktab va oila (087, `docs/school-family-audit-2026-12.md`); tahlil va AI (086 yangilandi, `docs/analytics-ai-audit-2026-12.md`); sog'liq va ekran vaqti (088, `docs/health-audit-2026-12.md`); bildirishnomalar va eslatmalar (089, `docs/notifications-audit-2026-12.md`).
- Migratsiyalar 063–089 foydalanuvchi tomonidan Supabase SQL editorida qo'lda
  ishga tushiriladi (push'dan keyin). `android/app/google-services.json` — git'da
  yo'q (ataylab), push uchun kerak.

## 4. Joriy holat

- Kod: `main` = `idrok/refactor`, oxirgi kod commiti `09b96e8`. Testlar **185/185**, typecheck 0 xato.
- Vercel: deploy yana ishlaydi (`4e63a43` dan beri). `privacy.html` va `delete-account.html` ochiq, `/api/ai-analysis` javob beradi.
- Prod baza: 002–062 qo'llangan va jurnalda (060–061 — 2026-11-30, 062 — 2026-12-04, CI `migrate` job; `get_character_stats` va `purchase_skill` mavjud, anon uchun yopiq). Ilova `kiwrqzetpyobaemrsquq` loyihasiga ulangan (`ccjtciguxjogeadmstnd` — boshqa, bo'sh loyiha, ishlatilmaydi).
- Baza parollari almashtirilgan; yangi parol faqat GitHub secret'da va foydalanuvchida.
- **Paketlar** (`versionName 1.0.2`, `versionCode 2`, `com.idrok.app`, `7b0bf82` dan yig'ilgan):
  - sinov: `android\app\build\outputs\apk\debug\app-debug.apk` (~9.7 MB);
  - Play Console: `android\app\build\outputs\bundle\release\app-release.aab` (~7.2 MB, barcha funksiyalar bilan — taklif, poster, to'plamlar, kod orqali olish, 3.15 UI tuzatishlari), release kaliti bilan imzolangan (`jarsigner`: `jar verified`, `CN=Tracker, O=Tracker, C=UZ`). Imzo `android/keystore.properties` (git-ignored) dan o'qiladi.
- Ma'lum ogohlantirish: release build'da `@capgo/capacitor-health` uchun "Kotlin metadata 2.4.0, expected 2.2.0" xabarlari chiqadi — build muvaffaqiyatli, lekin Kotlin/AGP versiyasini keyinroq moslash kerak.
- Play Console'ga hali hech narsa yuklanmagan: birinchi yuklash `versionCode 2` bilan bo'lishi mumkin, keyingilarida oshiring.

## 5. Qilinmagan / keyingi ishlar

0. **`.uz` domen:** domenni sotib olib, `docs/DOMAIN.md` bo'yicha ulash. Closed testing'dan oldin qilinsa, testerlar tarqatadigan havolalar darhol yangi domenda bo'ladi.
1. **Play Market:** `app-release.aab` ni Internal testing trekiga yuklash; Play Console'da Data safety, Health apps, App access (reviewer test hisobi), Target audience formalarini `docs/PLAY_STORE.md` bo'yicha to'ldirish; keyin Closed testing (12 tester, 14 kun).
2. **Keyingi migratsiyalar:** `main` ga push'dan keyin GitHub Actions → CI → `migrate` (kerak bo'lsa "Review deployments"), keyin `npm run db:status` — kutilayotgan 0.
3. **Tanga sotish (B variant, keyinroq):** Google Play Billing (consumable) + serverda Google Play Developer API orqali xaridni tekshirish + `credit_payment` kabi RPC; yoqish — `platformPolicy.ts`.
4. **Tanga iqtisodi:** narxlar 150–600 ga tushirildi (057); foydalanuvchi kuniga qancha tanga ishlashini haqiqiy ma'lumotda o'lchab, kerak bo'lsa yana moslash.
5. **Sinov (telefonda ko'rilmagan):** yangi vaqt tanlagich, AI closeup kadri, ekran vaqti va uyqu hisoblari (Samsung Digital Wellbeing bilan farq bo'lishi mumkin), 20 kunlik bezaklar va yangi narxlar, admin bildirishnomasi, Sozlamalardan akkauntni o'chirish, veb-versiyaga kirish va AI tahlil (Vercel tiklangandan keyin).
6. **Texnik qarz (qolgan):** `social.ts` dagi "sizi kuzatishni boshladi" bildirishnoma matni boshqa foydalanuvchi uchun bazaga o'zbekcha yoziladi (qabul qiluvchi tili noma'lum); Kotlin metadata ogohlantirishi (`@capgo/capacitor-health`); admin `UsersTab` boshqalarning ramkasini `profiles` dan ko'rsatadi (faqat admin uchun).
7. **Taklif tizimi:** soxta akkauntlar bilan tanga yig'ish kuzatilsa — taklif qiluvchi mukofotini do'st birinchi odatini bajargandan keyin berishga o'tkazish. Android App Links `/p/KOD` uchun qo'shilgan (3.17), Play imzo barmoq izi `assetlinks.json` ga qo'shilgach to'liq ishlaydi. `?pack` havolasi ham faqat vebda ochiladi; ilovada esa "Kod orqali olish" bor. Telefonda hali ko'rilmagan: odatlar to'plami oynalari (ulashish, qabul qilish, kod orqali olish), Documents/IDROK ga saqlash, Telegram havolasi.
8. **Personaj tizimi:** 3D VRM avatar dvigateli, kuchlar va soatlik skillar (3.22). Kutilmoqda: VRoid modellar, 3D kiyimlar, janglar. Kiyimlar bo'limi yashirin (`WARDROBE_ENABLED`). Keyin: rassom chizgan PNG/WebP qatlamlar (`docs/CHARACTER_2D.md` bo'yicha), darajaga qarab ochiladigan emotsiyalar, ommaviy profilda personajni ko'rsatish.
9. **Maktablar:** Play'da 13+ (7–11-sinflar); 13 yoshdan kichiklar uchun Families siyosati talablari; shaxsiy ma'lumotlarni O'zbekistonda saqlash talabini huquqshunos bilan aniqlashtirish.
10. **Mahsulot:** funksiyalar ko'p; yangi narsa qo'shishdan oldin yopiq beta va 7/30 kunlik qaytish (retention) ko'rsatkichini o'lchash tavsiya etilgan.
11. **Ota-ona nazorati (rejada, 2026-12-12):** hozir faqat ota-ona *ko'rinishi* bor (077: farzand kodi bilan ulanish, faqat sinf guruhlari natijasi; 085: ota-ona yopiq profilni ko'ra oladi). Keyin o'ylab ko'rish kerak: ota-ona farzandning shaxsiy odatlari / zanjiri / haftalik hisobotini ko'rishi (farzand roziligi bilan), Telegram yoki push orqali haftalik xulosa, kunlik ekran vaqti chegarasi va eslatmalar, do'kon xaridlari va obunalarni cheklash, 16 yoshgacha uchun ota-ona tasdig'i. Avval: Play Families siyosati va O'zbekiston qonunchiligi (bolalar ma'lumotlari) bo'yicha talablarni aniqlash; farzand ko'rinishi va rozilik qoidalarini aniq yozib chiqish.
12. **Vidjetlarni yaxshilash (rejada, 2026-12-12, foydalanuvchi so'rovi):** Android bosh ekran vidjeti (`android/app/src/main/java/com/idrok/app/widget/`, `res/layout/idrok_widget.xml`, `src/services/widgetSync.ts`, `src/utils/widgetData.ts`) tuzatilishi va yaxshilanishi kerak. Alohida bosqich: avval telefonda hozirgi kamchiliklarni foydalanuvchidan aniqlash (ko'rinish, yangilanish kechikishi, o'lchamlar, tun/kun mavzusi, chiqishdan keyin tozalanish), keyin audit va tuzatish.
13. **Personaj ritmi va Danj rejimi (loyiha, 2026-12-12):** `docs/dungeon-rhythm-design-2026-12.md`. Kod yozilmagan. Tabiiy ritm (uyqu / quvvat — bazasiz, faqat ko'rinish) va alohida Danj rejimi (kalit faqat odatlardan, jang serverda, alohida Ovchi darajasi). Ochiq qarorlar hujjatning 5-bo'limida.
14. **Chiqarish tartibi (foydalanuvchi qarori, 2026-12-12):** ommaga bosqichma-bosqich — avval oddiy funksiyalar (odatlar, matritsa, zanjir, tahlil, guruhlar), personaj kuchlari / skillar / Danj keyin, fikrlarga qarab. Personaj ko'rinishi (2026-12-12): manekan o'rniga kichraytirilgan VRoid namunalari ulandi (`male.vrm`, `female.vrm`, har biri 6.9 MB; litsenziya va cheklovlar — `docs/AVATAR_3D.md`, "Hozirgi modellar"). Qolgani: telefonda tezlik sinovi; VRoid Studio'da qayta eksport (litsenziya maydonlari, IDROK ranglari, sport kiyimi) — foydalanuvchi qiladi; Profil va Mini-PIP hali jins + BMI rasmida. Maqsad: Play'da ochiq chiqish va investor taqdimoti uchun haqiqiy ko'rsatkichlar (qaytish, faol foydalanuvchilar). 1.1.9: holatlar tuzatildi — otjimaniyada kaft va oyoq polda, chordona o'tirish, chalqancha dam olish, kitob va stakan qo'lda, Profil sahifasida ham 3D personaj (`docs/AVATAR_3D.md` → «Yerga tegish»).

## 6. Foydali fayllar

| Fayl | Nima |
| --- | --- |
| `supabase/MIGRATIONS.md` | migratsiya yozish/sinash/qo'llash |
| `docs/PLAY_STORE.md` | Play Console javoblari |
| `docs/CHARACTER_2D.md` | 2D personaj: qatlamlar, holatlar, kiyim qo'shish, rassom uchun rasm qoidalari |
| `src/utils/platformPolicy.ts` | ilovada tanga sotish yoqilganmi |
| `src/utils/cosmetics.ts` | bezak narxlari va muddati (056 bilan bir xil bo'lishi shart) |
| `src/components/CustomTimePickerModal.tsx` | yagona vaqt tanlagich |
| `src/hooks/useHardwareBackButton.ts`, `src/utils/navStack.ts` | Android "Orqaga" |
| `src/services/autoMetricsService.ts`, `android/…/screentime/IdrokScreenTimePlugin.java` | uyqu va ekran vaqti |
| `api/ai-analysis.ts`, `src/utils/aiTwin.ts` | AI tahlil |
| `src/features/admin/tabs/FeedbackTab.tsx` | admin "Fikr va takliflar" |
