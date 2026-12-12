# 3D avatar (VRM) — tuzilma va yo'riqnoma

Bosh sahifadagi personaj — 3D model, `three.js` va `@pixiv/three-vrm` bilan
chiziladi. Format: **VRM 1.0** (anime avatarlar uchun glTF). Ekran qanchalik
katta bo'lmasin, piksellarga bo'linmaydi; skelet, yuz ifodalari va kiyim
qo'shish mumkin. Keyinchalik janglar ham shu modelda bo'ladi.

## Model yo'q bo'lsa

`src/assets/avatars/male.vrm` yoki `female.vrm` bo'lmasa — **zaxira manekan**
ko'rinadi (`features/avatar3d/mannequin.ts`). U oddiy shakllardan yasalgan,
lekin skeleti VRM bilan bir xil, shuning uchun hamma animatsiyalar unda ham
ishlaydi. VRM fayl qo'yilishi bilan model o'zi almashadi — kodni o'zgartirish
shart emas. Hozir ikkala fayl ham bor (pastda, "Hozirgi modellar").

## VRoid Studio'da model yaratish (siz qilasiz)

1. **O'rnatish.** VRoid Studio — bepul: https://vroid.com/en/studio (yoki Steam).
2. **Yangi model.** Erkak uchun bitta, ayol uchun bitta.
   - Uslub: anime, sport kayfiyatida, IDROK ranglari (qora, zumrad yashil).
   - Tana slayderlari: o'rtacha (normal vazn). To'lalik va ozg'inlikni kod
     BMI bo'yicha o'zi beradi — har BMI uchun alohida model kerak emas.
   - Kiyim: oddiy sport kiyimi (futbolka, shortik yoki sport shim,
     krossovka). Boshqa kiyimlar keyinroq alohida qo'shiladi.
3. **Eksport.** `Kamera/Eksport` → `VRM eksport`:
   - Versiya: **VRM 1.0**.
   - Kamaytirish: poligonlar ~30 000–40 000; teksturalar atlasi **1024**
     (telefon uchun) yoki 2048; materiallarni birlashtirish yoqilgan.
   - Maqsad: har fayl **10 MB dan kichik**.
   - Ma'lumotlar: nom, muallif. Litsenziyada tijoratda foydalanishga ruxsat
     bering (bu sizning modelingiz).
4. **Nomlash.** `male.vrm` va `female.vrm` — menga yuboring yoki
   `src/assets/avatars/` papkasiga qo'ying.

Boshqa odamlar yaratgan tayyor modellarni ishlatishdan oldin ularning
litsenziyasini tekshiring (VRM fayl ichida ham yozilgan).

### Hozirgi modellar (2026-12-12): VRoid namunalari, kichraytirilgan

`male.vrm` (AvatarSample_Z) va `female.vrm` (AvatarSample_K) — VRoid Studio
namunalari (VRoidPreset_A–Z), `scripts/vrm-optimize.py` bilan kichraytirilgan:
18 MB → 6.9 MB. Asl fayllar (`AvatarSample_*.vrm`) `.gitignore` da qoladi —
ular katta va faqat qayta yig'ish uchun manba.

```
python -I scripts/vrm-optimize.py src/assets/avatars/AvatarSample_Z.vrm src/assets/avatars/male.vrm
python -I scripts/vrm-optimize.py src/assets/avatars/AvatarSample_K.vrm src/assets/avatars/female.vrm --cover-torso
```

- Skript ifodalarga bog'lanmagan yuz morflarini (57 → 14) olib tashlaydi va
  teksturalarni 1024 gacha kichraytiradi. Skelet, materiallar, prujina
  suyaklari o'zgarmaydi.
- `--cover-torso` — ayol namunasida qorin ochiq edi (maktab va ota-ona
  auditoriyasiga mos emas): tana terisi teksturasining gavda qismi to'q mato
  rangiga bo'yaladi ("ichki futbolka").

**Litsenziya.** Rasmiy shartlar (VRoid FAQ, "VRoidPreset_A - Z", 2024-12-26
tahriri, 2026-12-12 da o'qildi):
<https://vroid.pixiv.help/hc/en-us/articles/4402394424089-VRoidPreset-A-Z>
- `.vroid` va VRM fayllardan har qanday faoliyatda, tijoriy ham, foydalanish
  mumkin; muallifni ko'rsatish shart emas; tekstura va parametrlarni tahrirlash
  mumkin; litsenziya CC0 **emas**.
- Taqiqlangan: CC0 deb tarqatish; namuna ma'lumotlari asosida **personaj
  yaratish xizmati** qurish; VRM faylni yoki ichidagi ma'lumotni (rasmlarni)
  **pulga** tarqatish; pixiv qo'llab-quvvatlayotgandek ko'rsatish.

Bundan kelib chiqadigan cheklovlar:
- Bu modellardan olingan kiyim / teksturani tangaga (pulga olinadigan valyuta)
  sotib bo'lmaydi; Kiyimlar bo'limi (`WARDROBE_ENABLED`) o'z resurslarimiz bilan
  quriladi.
- Fayl ichidagi meta-ma'lumot hali eksportdagi standart qiymatda
  (`personalNonProfit`, o'zgartirish taqiqlangan) — rasmiy shartlarga zid.
  Oldingi qaror (2026-12-04: "namunalar ilovaga qo'yilmaydi") shu yozuvga
  asoslangan edi. Chiqarishdan oldin modelni VRoid Studio'da qayta eksport
  qilib, litsenziya maydonlarini to'g'rilash kerak (foydalanuvchi qiladi);
  shu paytda soch va kiyim ranglarini IDROK uslubiga o'tkazish ham ma'qul.
- Shartlar o'zgarishi mumkin (sahifada shunday yozilgan) — o'z modelimiz
  tayyor bo'lgach namunalar almashtiriladi.

### Hajm va GPU xotirasi

Asl VRoid namunalari 17–18 MB, teksturalari 2048×2048. Bitta model GPU'da
~170–250 MB joy oladi — arzon telefonlarda WebGL uzilishi mumkin. Shuning
uchun:
- yuklashda teksturalar **1024** gacha kichraytiriladi (`downscaleTextures`,
  faqat xotirada);
- WebGL konteksti uzilsa, sahna o'zi jins + BMI rasmiga qaytadi.
O'z modellaringizni eksport qilganda atlasni 1024 qiling — fayl ham kichik
bo'ladi (APK hajmi).

## Animatsiyalar

`features/avatar3d/clips.ts` — kalit kadrlar, VRM gumanoid suyaklari uchun.

| Nom | Turi | Qachon |
| --- | --- | --- |
| `idle` | aylanuvchi | odatiy holat |
| `stretch` | aylanuvchi | 05:00–08:59 (tonggi kerilish) |
| `rest` | aylanuvchi | 22:00–04:59 — chalqancha yotadi (bir qo'l bosh ostida, bir tizza bukilgan) |
| `pushup` | aylanuvchi | navbatdagi odat sport bo'lsa — kaft va oyoq uchi polda |
| `meditate` | aylanuvchi | xotirjamlik odati — chordona qurib o'tiradi, kaftlar son ustida |
| `read`, `write` | aylanuvchi | kitob chap kaft ustida (har kadr qo'lga ergashadi), o'ng qo'l sahifa varaqlaydi / yozadi |
| `drink`, `sip`, `eat` | aylanuvchi | buyum o'ng kaftda tik turadi (kaft ichkariga, bosh barmoq tepada) |
| `type`, `groove` | aylanuvchi | ekran va klaviatura kaftlar ostida; quloqchin |
| `run` | aylanuvchi | (keyin: yugurish odati, jang) |
| `guard` | aylanuvchi | jang turishi (keyin) |
| `celebrate` | bir martalik | odat belgilanganda |
| `wave`, `punch` | bir martalik | avatarni bosganda |
| `hit` | bir martalik | zarba yeyish (jang) |

Kliplar orasida 0.35 soniyalik silliq o'tish bor (yerdagi holatga yoki undan —
0.7 soniya).

**Yerga tegish (1.1.9).** Model o'lchamlari har xil (qo'l, oyoq uzunligi), shuning
uchun yerdagi holatlar burchaklar bilan emas, sahnada hisoblanadi
(`AvatarScene.applyContact`). Klipdagi bayroqlar:

| Bayroq | Ma'nosi |
| --- | --- |
| `ground` | eng pastki tayanch nuqta (oyoq uchi, tovon, tizza, kaft, son, ko'krak, bosh) polga tushiriladi, gavda shohsupa markaziga suriladi |
| `plank` | gavda qiyaligi shunday topiladiki, kaft va oyoq uchi bir tekislikda tursin (otjimaniya) |
| `view` | kamera: `y` — qaraladigan balandlik (bo'y ulushi), `zoom` — masofa ko'paytuvchisi. O'tirgan / yotgan holatda personaj mayda ko'rinmasligi uchun yaqinlashadi |

Yangi yerdagi klip qo'shsangiz, `hips` balandligini taxminan bering — aniq
balandlikni `ground` o'zi topadi.

**Profil sahifasi** ham shu modelni ko'rsatadi (`Avatar3DCanvas`, holat `idle`,
bosilsa — `wave`); WebGL ishlamasa — avvalgi jins + BMI rasmi. VRM'da barmoqlar ham
harakatlanadi: `grip` 0 — bo'sh qo'l, 1 — musht (jang turishi, zarba). Keyinroq Mixamo yoki VRMA
animatsiyalari shu nomlar bilan qo'shilishi mumkin.

## Kuchlar va skillar (062)

- **Kuchlar:** Kuch, Tezlik, Chidam, Iroda.
- **Asosiy kuch faqat odatlardan:** oxirgi 30 kunda bajarilgan odatlar.
  Odat to'xtasa, kuch kamayadi. Formula: `10 + daraja/2 + 4·√(bajarilganlar)`.
- **Odat turi nomidan aniqlanadi:**
  - yugurish va erta turish → Tezlik;
  - sport → Kuch;
  - uyqu, suv, ovqat → Chidam;
  - qolganlari va cheklov odatlari → Iroda.
- **Kiyim:** kiyilgan kiyim kichik bonus beradi (`wearable_items.stat_bonus`).
- **Skillar:** tangaga, soatlik (+5 1 soat, +5 3 soat, +10 1 soat). Har kuchga
  faol bonus ko'pi bilan +15 — janglarni pul hal qilmasin.
- **Hisob faqat serverda:** `_character_stats(uid)`. Janglar shu funksiyadan
  foydalanadi, telefon kuchlarni o'zgartira olmaydi.

## Ishlash tezligi

- `three.js` (~700 KB) alohida chunk'da, faqat avatar ko'rinadigan sahifada
  yuklanadi; yuklanguncha jins + BMI rasmi ko'rinadi.
- Ekrandan chiqsa yoki ilova fonga o'tsa, kadr chizilmaydi.
- WebGL ishlamasa — rasm (`CharacterSprite`).

## Keyingi qadamlar

1. VRoid modellar (siz) → ulash va telefonda sinash.
2. Kiyim va aksessuarlar: VRoid'da alohida kiyim variantlari yoki suyakka
   ulanadigan GLB buyumlar (kepka — bosh, qo'lqop — qo'l).
3. Janglar: server natijani `_character_stats` bo'yicha hisoblaydi, telefon
   `guard` / `punch` / `hit` animatsiyalarini o'ynaydi.
