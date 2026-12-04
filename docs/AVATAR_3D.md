# 3D avatar (VRM) — tuzilma va yo'riqnoma

Bosh sahifadagi personaj — 3D model, `three.js` va `@pixiv/three-vrm` bilan
chiziladi. Format: **VRM 1.0** (anime avatarlar uchun glTF). Ekran qanchalik
katta bo'lmasin, piksellarga bo'linmaydi; skelet, yuz ifodalari va kiyim
qo'shish mumkin. Keyinchalik janglar ham shu modelda bo'ladi.

## Model hali yo'q bo'lsa

`src/assets/avatars/male.vrm` va `female.vrm` qo'yilmaguncha **zaxira
manekan** ko'rinadi (`features/avatar3d/mannequin.ts`). U oddiy shakllardan
yasalgan, lekin skeleti VRM bilan bir xil, shuning uchun hamma animatsiyalar
unda ham ishlaydi. VRM fayl qo'yilishi bilan model o'zi almashadi — kodni
o'zgartirish shart emas.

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

**VRoid namunalari (`AvatarSample_*.vrm`) ilovaga qo'yilmaydi.** Ularning
litsenziyasi: faqat shaxsiy notijorat foydalanish (`personalNonProfit`), qayta
tarqatish va o'zgartirish taqiqlangan. IDROK tanga sotadi va Play'da
tarqatiladi, repo esa ochiq. Shuning uchun:
- `.gitignore` da `src/assets/avatars/AvatarSample_*.vrm`;
- kod faqat `male.vrm` / `female.vrm` nomlarini o'qiydi — boshqa `.vrm`
  build va APK'ga tushmaydi.
Namunalar faqat kompyuterda sinov uchun ishlatilgan (2026-12-04).

### Hajm va GPU xotirasi

VRoid namunalari 17–18 MB, teksturalari 2048×2048. Bitta model GPU'da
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
| `rest` | aylanuvchi | 22:00–04:59 (dam olish) |
| `pushup` | aylanuvchi | navbatdagi odat sport bo'lsa |
| `run` | aylanuvchi | (keyin: yugurish odati, jang) |
| `guard` | aylanuvchi | jang turishi (keyin) |
| `celebrate` | bir martalik | odat belgilanganda |
| `wave`, `punch` | bir martalik | avatarni bosganda |
| `hit` | bir martalik | zarba yeyish (jang) |

Kliplar orasida 0.35 soniyalik silliq o'tish bor. VRM'da barmoqlar ham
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
