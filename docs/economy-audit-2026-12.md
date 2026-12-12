# Iqtisod va do'kon auditi — 2026-12 (migratsiya 083)

Server (SQL/RPC) va ilova (do'kon, profil, reyting, AI) tekshirildi; har bir
topilma kodda tasdiqlangan.

## Tuzatildi

### Server — `supabase/migrations/083_economy_audit.sql`, test `tests/db/083-economy-audit.test.mjs`
| # | Muammo | Tuzatish |
|---|---|---|
| 1 | Taklif: soxta akkaunt ochib kod kiritish → darhol +100; akkauntni o'chirsa kunlik chegara ham bo'shardi | Taklif qilganga +100 do'st **3 xil kunda odat bajargach** (`_pay_pending_referral`, belgilashda); o'chirilgan akkaunt yozuvi qoladi (`ON DELETE SET NULL`). Do'stga +50 darhol |
| 2 | "Zanjir qutqaruvchi" (250) va `xp_booster` (100) tanga olib hech narsa qilmasdi | Sotuvdan olindi, sotib olganlarga tanga qaytarildi (`coin_purchases.refunded_at`) |
| 3 | "Oltin qalqon (3 kun)" hech narsa bermasdi | 3 ta muzlatish beradi (`use_streak_freeze`, mijozda `getExtraFreezeCount`) |
| 4 | 20 ta "salbiy" odat bilan kuniga 200 tanga | Odatlardan kunlik tanga byudjeti 60 (XP/ball o'zgarmaydi) |
| 5 | Reyting: arxivga qo'yilgan odatlar belgilari sanalardi | Faqat faol odatlar |
| 6 | Ko'p guruh ochib haftalik sovrin yig'ish; bloklangan g'olib | Haftasiga ko'pi bilan 2 guruhdan tanga; bloklanganga 0 |
| 7 | Pullik avatar rangini `UPDATE profiles` bilan tekin olish | Trigger: faqat sotib olingan bo'lsa |
| 8 | Eski reyting RPC'lari anonimga ochiq | `REVOKE ... FROM PUBLIC, anon` |

### Ilova
- Do'kon balansi to'lovdan/belgilashdan keyin eskirib qolib, "tanga yetmaydi" derdi — endi profil bilan yangilanadi.
- Muzlatish sotib olingach odat oynasidagi "qolgan" soni darhol yangilanadi.
- AI tahlil: so'rov 100 s da to'xtatiladi — Vercel 120 s chegarasidan oldin, tanga albatta qaytadi.
- Xarid/nishon xatolarida texnik matn ("Failed to fetch", `not_authenticated`) ko'rsatilmaydi.
- Profil sahifasi yangi balansni sarlavhaga ham yozadi.
- Taklif oynasida "kutilmoqda: +N"; qoida matni yangilandi.
- "LVL", "BMI", "XP" tarjimada; nishon "Olish" tugmasi kattalashtirildi.
- Ishlatilmaydigan `CoinShopModal`, `DailyQuestsCard`, `buyStarBadge` o'chirildi.

## Qoldi
- Nishon mukofoti shart keyin buzilsa ham qoladi (bir martalik — zarar cheklangan).
- `_character_stats` arxiv odatlarni ham sanaydi (janglar hali yo'q).
- `admin_grant_balance` audit yozuvisiz.
- Nishonni ikki ekrandan bir vaqtda olish — server ikki marta to'lamaydi, faqat ortiqcha xato xabari.
- Do'kon/reyting/profil: hex ranglar, ba'zi tugmalar 40px dan kichik (WardrobeSection, SkillsSection).
