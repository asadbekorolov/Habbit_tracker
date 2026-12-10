# Android push (FCM) — sozlash

G13 (075). Kod tayyor. Firebase sozlanmaguncha push o'chiq turadi va ilova
avvalgidek ishlaydi. Quyidagi 4 qadamni bir marta bajaring.

## 1. Firebase loyihasi

1. <https://console.firebase.google.com> → **Add project** (masalan `idrok`).
   Google Analytics shart emas.
2. Loyiha ichida **Add app → Android**:
   - Android package name: `com.idrok.app` (aynan shunday)
   - App nickname: `IDROK`
   - SHA-1 shart emas.
3. **Download google-services.json** → faylni `android/app/google-services.json`
   ga qo'ying. Qolgan qadamlarni (SDK qo'shish) o'tkazib yuboring — loyihada
   allaqachon bor.

`google-services.json` maxfiy kalit emas (ilova ichiga kiradi), lekin uni
repoga qo'shish-qo'shmaslik — sizning qaroringiz.

## 2. Server kaliti (Vercel)

1. Firebase → ⚙ **Project settings → Service accounts → Generate new private key**.
   JSON fayl yuklanadi. **Bu maxfiy** — hech kimga bermang, repoga qo'shmang.
2. Vercel → loyiha → **Settings → Environment Variables**:
   - Name: `FCM_SERVICE_ACCOUNT`
   - Value: JSON faylning **butun matni** (ochib, nusxa olib qo'ying)
   - Environment: Production
3. `SUPABASE_SERVICE_ROLE_KEY` allaqachon bor (Telegram xabarlari uchun).
4. **Redeploy** qiling.

## 3. Supabase

1. SQL editor'da `supabase/migrations/075_push_devices.sql` ni ishga tushiring.
   U `pg_net` kengaytmasini yoqadi (Supabase'da bor). Agar xato chiqsa:
   **Database → Extensions → pg_net → Enable**, so'ng migratsiyani qayta
   ishga tushiring.
2. Push manzili migratsiyada: `https://habit-tracker-asadbek.vercel.app/api/push`.
   Domen boshqa bo'lsa, `_push_endpoint()` funksiyasidagi manzilni o'zgartiring.

## 4. APK

`google-services.json` joyida bo'lsa:

```
npm run build && npx cap sync android
cd android && ./gradlew assembleDebug
```

Build paytida fayl topilsa, push yoqiladi (`__FCM_ENABLED__`). Ilova birinchi
ochilganda bildirishnomaga ruxsat so'raydi.

## Qanday ishlaydi

- Ilova kirgandan keyin FCM tokenini `register_push_device` bilan saqlaydi
  (til bilan — matn shu tilda keladi). Chiqishda token o'chiriladi.
- Guruh bildirishnomasi (turtki, e'lon, rad etish, musobaqa, qo'shilish
  so'rovi, nishon, izoh, shikoyat) yozilganda trigger `pg_net` orqali
  `/api/push` ni chaqiradi. U FCM'ga yuboradi; eskirgan tokenlarni o'chiradi.
- Faqat server funksiyalari yozgan bildirishnomalar push bo'ladi (spam himoyasi).
  Ovozsiz qilingan guruhdan push kelmaydi.
- Bosilganda ilova o'sha guruhni ochadi.

## Tekshirish

- Supabase → `push_devices` jadvalida qurilmangiz paydo bo'lishi kerak.
- Ikkinchi akkauntdan o'zingizga turtki bering → telefon ekranida xabar.
- Kelmasa: Supabase → `net._http_response` jadvalida javob kodi,
  Vercel → Logs → `/api/push` (`not_configured` = env yo'q, `oauth` = kalit noto'g'ri).
