// Coin do'kon kosmetika ta'riflari — CoinShopModal, EditProfilePage va
// AvatarFrame shu yerdan bir xil ro'yxatni o'qiydi, shunda narx/uslub
// bir joyda o'zgartirilsa hamma joyda mos keladi.

export const FREE_AVATAR_COLORS = [
  "linear-gradient(135deg, #4ADE80 0%, #22C55E 100%)",
  "linear-gradient(135deg, #60A5FA 0%, #3B82F6 100%)",
  "linear-gradient(135deg, #F87171 0%, #EF4444 100%)",
  "linear-gradient(135deg, #FBBF24 0%, #F59E0B 100%)",
  "linear-gradient(135deg, #A78BFA 0%, #7C3AED 100%)",
  "linear-gradient(135deg, #34D399 0%, #059669 100%)",
];

export type ShopColorItem = { id: string; name: string; price: number; gradient: string };
export const PREMIUM_AVATAR_COLORS: ShopColorItem[] = [
  { id: "avatar_color_sunset", name: "Shafaq", price: 20, gradient: "linear-gradient(135deg, #FB923C 0%, #EC4899 50%, #A855F7 100%)" },
  { id: "avatar_color_galaxy", name: "Galaktika", price: 20, gradient: "linear-gradient(135deg, #4C1D95 0%, #7C3AED 50%, #06B6D4 100%)" },
  { id: "avatar_color_ocean", name: "Okean", price: 20, gradient: "linear-gradient(135deg, #0891B2 0%, #0369A1 50%, #1E3A8A 100%)" },
];

export type ShopFrameItem = { id: string; name: string; price: number; icon: string; border: string; shadow: string };
export const FRAMES: ShopFrameItem[] = [
  { id: "frame_bronze", name: "Bronza ramka", price: 150, icon: "Medal", border: "3px solid #CD7F32", shadow: "0 0 10px rgba(205,127,50,0.5)" },
  { id: "frame_silver", name: "Kumush ramka", price: 300, icon: "Medal", border: "3px solid #C0C0C0", shadow: "0 0 12px rgba(192,192,192,0.6)" },
  { id: "frame_gold", name: "Oltin ramka", price: 600, icon: "Crown", border: "3px solid #FBBF24", shadow: "0 0 16px rgba(251,191,36,0.7)" },
];

/** Ramka / premium rang nomi joriy tilda (id o'zgarmaydi; lug'atda bo'lmasa — asl nom). */
export function cosmeticName(t: (key: any, fallback?: string) => string, item: { id: string; name: string }): string {
  return t(`prf_cosmetic_${item.id}`, item.name);
}

// Ramkalar va "Yaltiroq ism" — 20 kunlik xarid. Tugash vaqti serverda
// coin_purchases.expires_at ga yoziladi (056-migratsiya); narxlar
// shop_items katalogi bilan bir xil bo'lishi shart.
export const COSMETIC_DURATION_DAYS = 20;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Bezak holati: hech sotib olinmagan / amal qilyapti / muddati tugagan. */
export type CosmeticState = "none" | "active" | "expired";

export function cosmeticState(expiresAt: string | null | undefined, now = Date.now()): CosmeticState {
  if (!expiresAt) return "none";
  const t = new Date(expiresAt).getTime();
  if (!Number.isFinite(t)) return "none";
  return t > now ? "active" : "expired";
}

/** Necha kun qoldi (yuqoriga yaxlitlanadi; tugagan bo'lsa 0). */
export function cosmeticDaysLeft(expiresAt: string | null | undefined, now = Date.now()): number {
  if (!expiresAt) return 0;
  const ms = new Date(expiresAt).getTime() - now;
  return ms > 0 ? Math.ceil(ms / DAY_MS) : 0;
}

export function getFrameStyle(frameId: string | null | undefined): { border: string; boxShadow: string } | null {
  const f = FRAMES.find((x) => x.id === frameId);
  return f ? { border: f.border, boxShadow: f.shadow } : null;
}

// "Yaltiroq ism" — 20 kunlik kosmetika; profiles.username_glow — yoqilganmi
// (muddat tugaguncha o'chirib/yoqib turish mumkin).
export const USERNAME_GLOW_ID = "username_glow";
export const USERNAME_GLOW_PRICE = 400;

export function getUsernameGlowStyle(): { textShadow: string } {
  return { textShadow: "0 0 6px #4ADE80, 0 0 14px rgba(74,222,128,0.65), 0 0 22px rgba(74,222,128,0.35)" };
}
