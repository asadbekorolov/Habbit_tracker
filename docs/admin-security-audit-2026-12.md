# Admin va xavfsizlik auditi — 2026-12 (migratsiya 086)

Admin panel, barcha jadvallarning RLS siyosatlari, SECURITY DEFINER funksiyalar,
profil ustunlari huquqlari, realtime va Vercel `api/` endpointlari tekshirildi.
Kritik teshik topilmadi: hech kim o'zini admin qila olmaydi, boshqaning qatorini
yoza olmaydi, to'lov qayta chaqiruvlarini soxtalashtirib bo'lmaydi, repoda sir yo'q.
Har bir topilma kodda tasdiqlangan.

## Tuzatildi

### Server — `supabase/migrations/086_security_hardening.sql`, test `tests/db/086-security-hardening.test.mjs`
| # | Muammo | Tuzatish |
|---|---|---|
| 1 | AI tahlil: har qanday xatoda (rad etish, "noto'g'ri format", token chegarasi) 200 tanga qaytarilardi — ataylab buzuq so'rov bilan Opus'ni cheksiz tekin ishlatish mumkin edi (Anthropic hisobi) | `ai_usage` jadvali; 10 daqiqada 1 ta, kuniga 5 ta chaqiruv; qaytarish faqat oxirgi chaqiruvga va kuniga ko'pi bilan 2 marta |
| 2 | Payme orqali to'langan buyurtmani bekor qilish: tangalar sarflangan bo'lsa ham qaytarib olinardi, balans manfiy | Tangalar yetmasa `coins_spent` → Payme'ga `-31007` (bekor qilib bo'lmaydi) |
| 3 | `search_users` tizimga kirmaganlarga ochiq edi; `%`/`_` joker sifatida ishlardi — barcha username'lar, jumladan yopiq va 16 yoshgacha, ro'yxatlab olinardi | Faqat tizimga kirganlar; maxsus belgilar ekranlangan; kamida 2 belgi; yopiq profil faqat aniq username bilan (yoki ko'ra oladigan odamga); bloklanganlar chiqmaydi |
| 4 | Admin amallari hech qayerga yozilmasdi; bonus cheksiz va o'ziga ham berilardi | `admin_audit_log` (faqat admin o'qiydi): bonus, blok/blokdan chiqarish; bonus ±10 000, o'ziga emas; `is_site_admin()` |
| 5 | `reset_all_data()` — bir bosishda barcha foydalanuvchilar ma'lumotini o'chiradi; admin sessiyasi o'g'irlansa tiklab bo'lmasdi | Mijozdan yopildi (faqat SQL editor / service_role); admin paneldagi tugma olib tashlandi |
| 6 | Eski funksiyalar anonim (`anon`) uchun ham ochiq edi | `REVOKE ... FROM PUBLIC, anon` (17 ta) |
| 7 | Yutuqlar hammaga ko'rinardi (yopiq profillarniki ham) | Faqat o'zi yoki profilni ko'ra oladigan odam |
| 8 | Bloklangan foydalanuvchi fikr yuborib adminni bezovta qilardi; eski `feedback_reports` jadvalida RLS kafolati yo'q | Bloklangan — fikr yo'q; `feedback_reports` RLS yoqildi, anon'dan olindi |

### API — `api/`
| # | Fayl | Tuzatish |
|---|---|---|
| 9 | `ai-analysis.ts` | `rate_limited` → 429; `max_tokens` 16 000 → 8 000 |
| 10 | `payments/_lib/payme.ts` | Login `Paycom` tekshiriladi; kalit vaqtga chidamli taqqoslanadi; `coins_spent` → `-31007` |
| 11 | `payments/_lib/click.ts` | Imzo vaqtga chidamli taqqoslanadi; summa `NaN` bo'lsa rad; Complete'da `click_trans_id` Prepare'dagi bilan bir xil bo'lishi shart |
| 12 | `payments/create-invoice.ts` | Kuniga ko'pi bilan 10 ta ochiq buyurtma |
| 13 | `telegram.ts` | `chat` yo'q xabar/tugmada 500 o'rniga jim 200 (Telegram qayta yubormaydi) |
| 14 | `vercel.json` | Xavfsizlik sarlavhalari: `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` |
| 15 | `android/.gitignore` | `app/google-services.json` endi e'tiborsiz (tasodifan `git add .` bilan tushmaydi) |

## Tekshirildi, to'g'ri
- `is_admin` trigger bilan majburlanadi, mijoz yoza olmaydi; barcha `admin_*` RPC'larda server tekshiruvi bor (`/admin` sahifasidagi tekshiruv faqat ko'rinish uchun).
- Barcha jadvallarda RLS yoqilgan; yozish siyosatlarida `USING (true)` yo'q; profil ustunlari ro'yxat bo'yicha (coins, score, is_banned, ... mijozga yopiq).
- SECURITY DEFINER funksiyalarda `search_path` o'rnatilgan; dinamik SQL parametrlangan.
- Realtime jadvallari o'z/guruh RLS bilan; `group-proofs` va `avatars` omborlari yopiq.
- To'lov: narx serverdan, summa ikkala provayderda tekshiriladi, `credit_payment` idempotent (`FOR UPDATE`), Payme 12 soatlik muddat to'g'ri.
- JWT serverda `auth.getUser` bilan tekshiriladi; CORS — ro'yxat; xatolar umumiy; SSRF / ochiq yo'naltirish yo'q.
- Repoda sir yo'q: Supabase kaliti — ochiq (anon); `VITE_` o'zgaruvchilari sir emas; CI'da `pull_request_target` yo'q.

## Qoldi (keyingi bosqich)
- `/api/push` sirsiz: pg_net so'roviga umumiy sir sarlavhasi qo'shish kerak (Supabase Vault + Vercel env — foydalanuvchi sozlaydi). Hozircha zarar kichik: faqat bir marta, 10 daqiqa ichida, faqat `group_%`.
- Eski admin RPC'lari (`toggle_user_ban`, `send_global_notification`, ...) hali `profiles.is_admin` ni tekshiradi (trigger bilan majburlangan, ochiq teshik yo'q) — keyinchalik `is_site_admin()` ga.
- Bloklangan foydalanuvchi to'g'ridan-to'g'ri jadvallarga (odatlar, obuna, eslatmalar) yozishi — RLS `WITH CHECK` ga `NOT is_banned` qo'shish.
- To'liq CSP (skript manbalari) — Supabase/Google/Telegram domenlarini sinab ko'rib.
- AI so'rov matnini serverda bazadan yig'ish (hozir mijoz yuboradi; endi chegaralar bilan himoyalangan).
- Google API kaliti (`google-services.json`) — GCP'da paket nomi va SHA-1 bilan cheklash (foydalanuvchi qiladi).

## Foydalanuvchi uchun
Push'dan keyin Supabase SQL editorida **084, 085, 086** ni tartib bilan ishga tushiring.
