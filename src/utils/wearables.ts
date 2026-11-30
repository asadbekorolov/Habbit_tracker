// Personaj kiyimlari (060). Narx va slot serverdagi wearable_items bilan bir xil
// bo'lishi shart — tests/wearables.test.ts migratsiya bilan solishtiradi.
// Ranglar va nomlar faqat mijozda (chizish uchun).
import type { TKey } from "./i18n";

export type WearableSlot = "head" | "top" | "bottom" | "shoes";

export const WEARABLE_SLOTS: readonly WearableSlot[] = ["head", "top", "bottom", "shoes"];

export type WearableId =
  | "head_cap" | "head_glasses" | "head_headphones"
  | "top_tshirt" | "top_singlet" | "top_hoodie"
  | "bottom_shorts" | "bottom_joggers"
  | "shoes_basic" | "shoes_neon";

export interface WearableItem {
  id: WearableId;
  slot: WearableSlot;
  price: number;
  /** i18n kaliti: nom */
  nameKey: TKey;
  /** i18n kaliti: qisqa tavsif */
  descKey: TKey;
}

export const WEARABLES: readonly WearableItem[] = [
  { id: "head_cap",        slot: "head",   price: 120, nameKey: "wear_head_cap",        descKey: "wear_head_cap_desc" },
  { id: "head_glasses",    slot: "head",   price: 150, nameKey: "wear_head_glasses",    descKey: "wear_head_glasses_desc" },
  { id: "head_headphones", slot: "head",   price: 250, nameKey: "wear_head_headphones", descKey: "wear_head_headphones_desc" },
  { id: "top_tshirt",      slot: "top",    price: 100, nameKey: "wear_top_tshirt",      descKey: "wear_top_tshirt_desc" },
  { id: "top_singlet",     slot: "top",    price: 200, nameKey: "wear_top_singlet",     descKey: "wear_top_singlet_desc" },
  { id: "top_hoodie",      slot: "top",    price: 300, nameKey: "wear_top_hoodie",      descKey: "wear_top_hoodie_desc" },
  { id: "bottom_shorts",   slot: "bottom", price: 100, nameKey: "wear_bottom_shorts",   descKey: "wear_bottom_shorts_desc" },
  { id: "bottom_joggers",  slot: "bottom", price: 220, nameKey: "wear_bottom_joggers",  descKey: "wear_bottom_joggers_desc" },
  { id: "shoes_basic",     slot: "shoes",  price: 120, nameKey: "wear_shoes_basic",     descKey: "wear_shoes_basic_desc" },
  { id: "shoes_neon",      slot: "shoes",  price: 350, nameKey: "wear_shoes_neon",      descKey: "wear_shoes_neon_desc" },
];

export const SLOT_LABEL_KEY: Record<WearableSlot, TKey> = {
  head: "wear_slot_head",
  top: "wear_slot_top",
  bottom: "wear_slot_bottom",
  shoes: "wear_slot_shoes",
};

const BY_ID = new Map<string, WearableItem>(WEARABLES.map((w) => [w.id, w]));

export function getWearable(id: string | null | undefined): WearableItem | null {
  return (id && BY_ID.get(id)) || null;
}

/** Har slotda kiyilgan kiyim (null — asosiy sport kiyimi) */
export type Loadout = Record<WearableSlot, WearableId | null>;

export const EMPTY_LOADOUT: Loadout = { head: null, top: null, bottom: null, shoes: null };

/**
 * Serverdan (yoki keshdan) kelgan to'plamni tekshiradi: noma'lum yoki boshqa
 * slotga tegishli kiyim — null.
 */
export function normalizeLoadout(raw: unknown): Loadout {
  const out: Loadout = { ...EMPTY_LOADOUT };
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Record<string, unknown>;
  for (const slot of WEARABLE_SLOTS) {
    const item = getWearable(typeof r[slot] === "string" ? (r[slot] as string) : null);
    out[slot] = item && item.slot === slot ? item.id : null;
  }
  return out;
}

export function normalizeOwned(raw: unknown): WearableId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<WearableId>();
  for (const v of raw) {
    const item = getWearable(typeof v === "string" ? v : null);
    if (item) seen.add(item.id);
  }
  return [...seen];
}

/** Kiyish/yechish — mijozda darhol (optimistik) qo'llash uchun */
export function withSlot(loadout: Loadout, slot: WearableSlot, itemId: WearableId | null): Loadout {
  const item = getWearable(itemId);
  if (itemId && (!item || item.slot !== slot)) return loadout;
  return { ...loadout, [slot]: itemId };
}

export interface WearablesState {
  owned: WearableId[];
  loadout: Loadout;
}

export const EMPTY_WEARABLES: WearablesState = { owned: [], loadout: EMPTY_LOADOUT };

export function normalizeWearablesState(raw: unknown): WearablesState {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return { owned: normalizeOwned(r.owned), loadout: normalizeLoadout(r.loadout) };
}
