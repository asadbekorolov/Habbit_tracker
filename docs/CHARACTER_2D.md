# 2D personaj — qatlamli Paper-Doll dvigateli

Personaj video emas, kod bilan chiziladigan SVG. U yengil (rasm yuklanmaydi),
darhol (0 ms) o'zgaradi va har qanday o'lchamda tiniq ko'rinadi.

## Qatlamlar

| Qatlam | Nima | Fayl |
| --- | --- | --- |
| 1. Aura va poydevor | Qora fonda zumrad nur; g'alabada 900 ms halqa | `IdrokCharacter2D.tsx` (`AuraBack`, `CelebrateRing`) |
| 2. Tana | Jins (`male` / `female`) va BMI qomati (`slim` / `athletic` / `robust`) | `utils/characterRig.ts` (`bodyDims`) |
| 3. Kiyim slotlari | `head`, `top`, `bottom`, `shoes`; bo'sh slotda asosiy sport kiyimi | `utils/wearables.ts`, `IdrokCharacter2D.tsx` |
| 4. Holat va emotsiya | `idle`, `shoe_tie`, `morning_stretch`, `resting`, `celebrate` | `utils/characterState.ts`, `utils/characterRig.ts` (`poseSpec`) |

Hamma qism bitta skelet nuqtalariga chiziladi (ikki bo'g'inli IK). Kiyim ham
shu nuqtalarga chizilgani uchun har qanday pozada tanaga yopishib turadi.

## Holatlar

- `shoe_tie` — navbatdagi odat sport yoki yugurish bo'lsa (vaqtdan ustun).
  Kalit so'zlar: `isSportHabit` (o'zbek, rus va ingliz).
- `morning_stretch` — Toshkent vaqti bilan 05:00–08:59.
- `resting` — 22:00–04:59.
- `celebrate` — odat belgilanganda 900 ms. Istalgan joydan
  `celebrateCharacter()` (`utils/characterEvents.ts`) chaqiriladi; Bosh sahifa
  bajarilganlar soni oshganda o'zi chaqiradi.
- `idle` — qolgan vaqt.

## Qayerda ishlatiladi

- Bosh sahifa: `features/dashboard/components/HeroCharacterStage.tsx`.
- Profil: o'sha sahna, ramkasiz (`frameless`).
- Jurnal: `components/MiniPipAvatar.tsx` (`variant="avatar"`).
- AI tahlil: `variant="bust"`.
- Ulashish posteri: `AnalyticsPoster.tsx` (`animate={false}`).
- Do'kon → Kiyimlar: `features/store/WardrobeSection.tsx`.

Kiyimlar React Query keshida (`useWearables`, kalit `['wearables', uid]`).
Sotib olish va kiyish keshni darhol yangilaydi, shuning uchun hamma joydagi
personaj bir vaqtda o'zgaradi. Kiyish optimistik: server xato bersa, avvalgi
holat qaytariladi.

## Server (060)

- `profiles.gender` — `'male' | 'female' | NULL`. Boshqalarga ko'rinmaydi; o'zi
  `get_my_profile()` orqali o'qiydi. "Shaxsiy parametrlar" oynasida tanlanadi.
- `wearable_items` — katalog (narx faqat shu yerda). Frontend nusxasi
  `utils/wearables.ts`; `tests/wearables.test.ts` ikkalasini solishtiradi.
- `user_wearables` — egalik (doimiy), `user_loadout` — kiyilgan to'plam.
- RPC: `get_my_wearables()`, `purchase_wearable(id)` (tangani yechib, darhol
  kiyadi), `equip_wearable(slot, id | NULL)`. Jadvallarga to'g'ridan-to'g'ri
  yozib bo'lmaydi.

Yangi kiyim qo'shish:
1. Yangi migratsiyada `wearable_items` ga qator qo'shing.
2. `utils/wearables.ts` ga id, slot, narx va i18n kalitlarini qo'shing.
3. `IdrokCharacter2D.tsx` da chizilishini qo'shing (masalan `TOP_STYLE`).
4. uz/ru/en tarjimalarini qo'shing.

## Tayyor rasm qatlamlari (rassom uchun)

`public/assets/character/2d/` ga PNG yoki WebP qo'yib, `manifest.json` ga yozsangiz,
o'sha qatlam SVG o'rniga rasm bilan chiziladi. Qolganlari SVG bo'lib qoladi.

```json
{
  "layers": {
    "body/male_athletic": "body/male_athletic.webp",
    "body/male_athletic@celebrate": "body/male_athletic_celebrate.webp",
    "top/top_hoodie": "top/top_hoodie.webp"
  }
}
```

Qoidalar:
- Har bir rasm **400×600 px** (yoki shu nisbatda, 2:3), shaffof fon. Kanvas
  SVG `viewBox="0 0 200 300"` ga to'liq mos keladi: tik turgan personajning
  boshi markazi taxminan (100, 95), son (100, 182), oyoq tagi y = 284.
- Kalitlar: `body/<jins>_<qomat>`, `<slot>/<kiyim_id>`. Pozaga maxsus variant —
  oxiriga `@<poza>` (`@celebrate`, `@shoe_tie`, `@morning_stretch`, `@resting`,
  `@idle`). Variant bo'lmasa umumiy rasm ishlatiladi.
- `body` rasmi tana, bosh va yuzni o'z ichiga oladi. Rasm skeletga bog'lanmagan,
  shuning uchun pozalar uchun `@poza` variantlarini bering.
- Faqat `.png` / `.webp`, papkadan tashqariga yo'l (`..`, `/`, `https://`) qabul
  qilinmaydi (`parseManifest`).

## Animatsiyalar

`src/styles/character.css`: nafas olish, ko'z qisish, kerilish, sakrash,
halqa, "z" harflari. Hammasi faqat `transform` / `opacity`. Telefonda
"Kamroq harakat" yoqilgan bo'lsa to'xtaydi.
