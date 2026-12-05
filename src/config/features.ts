// Vaqtincha o'chirilgan funksiyalar. Kod va baza (migratsiyalar, RPC'lar,
// servislar) saqlanadi — bayroqni true qilish kifoya.

/**
 * Do'kon → "Kiyimlar" (060: wearable_items, purchase_wearable, equip_wearable).
 * Profil va Mini-PIP personaji tayyor rasm (jins + BMI), sotib olingan kiyim
 * unda ko'rinmaydi — foydalanuvchi tanga sarflab natijani ko'rmasligi uchun
 * kiyim qatlamlari rasmga moslab chizilguncha yashirin.
 */
export const WARDROBE_ENABLED = false;

/**
 * Personaj kuchlari (Kuch, Tezlik, Chidam, Iroda, "Quvvat") va Do'kon →
 * "Skillar" (062: get_character_stats, purchase_skill). Janglar tayyor
 * bo'lguncha UI'dan yashirin; server hisobi va jadvallar saqlanadi.
 */
export const CHARACTER_STATS_ENABLED = false;
