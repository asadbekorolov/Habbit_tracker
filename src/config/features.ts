// Vaqtincha o'chirilgan funksiyalar. Kod va baza (migratsiyalar, RPC'lar,
// servislar) saqlanadi — bayroqni true qilish kifoya.

/**
 * Do'kon → "Kiyimlar" (060: wearable_items, purchase_wearable, equip_wearable).
 * Profil va Mini-PIP personaji tayyor rasm (jins + BMI), sotib olingan kiyim
 * unda ko'rinmaydi — foydalanuvchi tanga sarflab natijani ko'rmasligi uchun
 * kiyim qatlamlari rasmga moslab chizilguncha yashirin.
 */
export const WARDROBE_ENABLED = false;
