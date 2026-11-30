# 2D personaj

Ilovada personaj ikki xil ko'rinishda chiziladi:

1. **Tayyor rasm (asosiy).** Jins va BMI bo'yicha 36 ta WebP fayl: Profil
   shohsupasi, Mini-PIP, AI tahlil sarlavhasi va ulashish posteri shuni
   ko'rsatadi.
2. **SVG Paper-Doll dvigateli.** Hozir faqat Do'kon → Kiyimlar bo'limida
   ishlatiladi (kiyimni sinab ko'rish).

## Tayyor rasm: jins + BMI

- Fayllar: `src/assets/character/<male|female>/bmi_18.webp` … `bmi_35.webp`. Ular Vite `import.meta.glob` orqali ulanadi (`utils/characterSprites.ts`), shuning uchun build'da har biri hash'li URL oladi (`assets/bmi_22-XXXX.webp`).
  O'lchami bir xil (311×699), oyoq tagi bir chiziqda, foni shaffof.
- Formula (`utils/characterAssets.ts`):
  - `bmi = vazn / (bo'y_m)²`, yaxlitlanmaydi;
  - `bmiStep = min(35, max(18, floor(bmi)))`, masalan 22.2 → 22, 22.9 → 22, 23.0 → 23;
  - kalit — `${jins}/bmi_${bmiStep}` (`spriteKey`), URL — `characterSpriteUrl(jins, bmi)`.
- Jins tanlanmagan bo'lsa — `male`. Bo'y yoki vazn kiritilmagan bo'lsa — 175 sm / 70 kg (`bmi_22`).
- `components/character/CharacterSprite.tsx` rasmni chizadi:
  - BMI bosqichi o'zgarsa, yangi rasm eskisining ustidan 300 ms da paydo bo'ladi;
  - rasm yuklanguncha yoki xato bo'lsa, SVG siluet ko'rinadi.
- Profil shohsupasi: zumrad nur, poydevor, `animate-breathe` (3.5 s), ostida `BMI: 22.2 • Normal vazn`.
- Mini-PIP (`MiniPipAvatar`): rasmning yuqori qismi (`object-cover object-top scale-150`).
- Bosh sahifada katta personaj kartasi yo'q, faqat Mini-PIP va navbatdagi odat qatori.

### Rasmlarni qayta kesish

```
node scripts/slice-characters.mjs <erkak.jpg> <ayol.jpg> [--preview <papka>]
```

- **Kirish:** 2 qator × 9 figura (yuqorida BMI 18–26, pastda 27–35), har qator ostida yashil chiziq va raqamlar.
- **Fonni olib tashlash:** skript katak chetidan flood-fill qiladi. Fon ko'kish, soch va kontur esa neytral rangda, shuning uchun to'q soch va konturlar yeyilmaydi.
- **Tozalash:** fon aralashmasi chekka piksellar rangidan olib tashlanadi. Qo'l va gavda orasidagi yopiq fon ham o'chiriladi, shuningdek mayda JPEG shovqini.
- **Tekshirish:** `--preview` berilsa, shaxmat va to'q fondagi yig'ma rasmlar yoziladi.

## SVG Paper-Doll dvigateli (Do'kon)

### Qatlamlar

| Qatlam | Nima | Fayl |
| --- | --- | --- |
| 1. Aura va poydevor | Qora fonda zumrad nur; g'alabada 900 ms halqa | `IdrokCharacter2D.tsx` (`AuraBack`, `CelebrateRing`) |
| 2. Tana | Jins (`male` / `female`) va BMI qomati (`slim` / `athletic` / `robust`) | `utils/characterRig.ts` (`bodyDims`) |
| 3. Kiyim slotlari | `head`, `top`, `bottom`, `shoes`; bo'sh slotda asosiy sport kiyimi | `utils/wearables.ts`, `IdrokCharacter2D.tsx` |
| 4. Holat va emotsiya | `idle`, `shoe_tie`, `morning_stretch`, `resting`, `celebrate` | `utils/characterState.ts`, `utils/characterRig.ts` (`poseSpec`) |

Hamma qism bitta skelet nuqtalariga chiziladi (ikki bo'g'inli IK). Kiyim ham
shu nuqtalarga chizilgani uchun har qanday pozada tanaga yopishib turadi.

### Holatlar

- `shoe_tie` — navbatdagi odat sport yoki yugurish bo'lsa (vaqtdan ustun).
  Kalit so'zlar: `isSportHabit` (o'zbek, rus va ingliz).
- `morning_stretch` — Toshkent vaqti bilan 05:00–08:59.
- `resting` — 22:00–04:59.
- `celebrate` — `celebrateKey` prop'i oshganda 900 ms (hozir ilovada chaqirilmaydi).
- `idle` — qolgan vaqt.

### Qayerda ishlatiladi

- Do'kon → Kiyimlar: `features/store/WardrobeSection.tsx` (jonli personaj va kiyim eskizlari).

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

## SVG dvigatel uchun rasm qatlamlari (rassom uchun)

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
