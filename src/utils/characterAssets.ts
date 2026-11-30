// Personaj uchun tayyor rasm qatlamlari (PNG/WebP). public/assets/character/2d/
// ichidagi manifest.json qaysi qatlam rasm bilan almashtirilishini aytadi;
// qolganlari SVG bilan chiziladi. Nomlash va o'lchamlar: docs/CHARACTER_2D.md.
//
//   body/<jins>_<qomat>         — tana va bosh (masalan body/male_athletic)
//   <slot>/<kiyim_id>           — kiyim (masalan top/top_hoodie)
//   ...@<poza>                  — shu pozaga maxsus variant (body/male_athletic@celebrate)
import { useEffect, useState } from "react";
import type { BodyTier, CharacterPose, Gender } from "./characterState";
import type { TKey } from "./i18n";
import type { WearableSlot } from "./wearables";

export const CHARACTER_ASSET_DIR = "/assets/character/2d/";
const MANIFEST_URL = `${CHARACTER_ASSET_DIR}manifest.json`;

export interface CharacterManifest {
  /** qatlam kaliti -> papkaga nisbatan fayl nomi */
  layers: Record<string, string>;
}

const SAFE_FILE = /^[A-Za-z0-9_\-/]+\.(png|webp)$/;

/** manifest.json ni tekshiradi: faqat png/webp, papkadan tashqariga chiqmaydi */
export function parseManifest(raw: unknown): CharacterManifest | null {
  if (!raw || typeof raw !== "object") return null;
  const layers = (raw as Record<string, unknown>).layers;
  if (!layers || typeof layers !== "object" || Array.isArray(layers)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(layers as Record<string, unknown>)) {
    if (typeof v === "string" && SAFE_FILE.test(v) && !v.includes("..") && !v.startsWith("/")) out[k] = v;
  }
  return Object.keys(out).length ? { layers: out } : null;
}

export function bodyLayerKey(gender: Gender, tier: BodyTier): string {
  return `body/${gender}_${tier}`;
}

export function wearableLayerKey(slot: WearableSlot, itemId: string): string {
  return `${slot}/${itemId}`;
}

/** Poza varianti bo'lsa o'sha, bo'lmasa umumiy rasm; hech biri yo'q — null (SVG) */
export function resolveLayer(manifest: CharacterManifest | null, key: string, pose: CharacterPose): string | null {
  if (!manifest) return null;
  const file = manifest.layers[`${key}@${pose}`] ?? manifest.layers[key];
  return file ? CHARACTER_ASSET_DIR + file : null;
}

let cached: CharacterManifest | null | undefined;
let pending: Promise<CharacterManifest | null> | null = null;

function loadManifest(): Promise<CharacterManifest | null> {
  if (cached !== undefined) return Promise.resolve(cached);
  if (!pending) {
    pending = fetch(MANIFEST_URL, { cache: "force-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => parseManifest(j))
      // Fayl yo'q bo'lsa sayt index.html qaytaradi — JSON emas, ya'ni rasm yo'q
      .catch(() => null)
      .then((m) => { cached = m; return m; });
  }
  return pending;
}

/** Bir marta yuklanadi; birinchi chizishda SVG, manifest kelsa — rasmlar */
export function useCharacterManifest(): CharacterManifest | null {
  const [m, setM] = useState<CharacterManifest | null>(cached ?? null);
  useEffect(() => {
    if (cached !== undefined) return;
    let alive = true;
    void loadManifest().then((v) => { if (alive) setM(v); });
    return () => { alive = false; };
  }, []);
  return m;
}

// ─── Jins + BMI bo'yicha tayyor personaj rasmi (sprite) ─────────────────
// src/assets/character/<jins>/bmi_18.webp … bmi_35.webp
// (scripts/slice-characters.mjs ikkita sprite sheet'dan kesib chiqaradi).
// URL — utils/characterSprites.ts (Vite import, hash'li manzil).

export const BMI_SPRITE_MIN = 18;
export const BMI_SPRITE_MAX = 35;
const BMI_DEFAULT = 22;

/** BMI butun qismi, 18..35 oralig'ida: 22.2 -> 22, 22.9 -> 22, 23.0 -> 23 */
export function bmiStep(bmi: number): number {
  if (!Number.isFinite(bmi)) return BMI_DEFAULT;
  // 23 ga teng BMI kasr xatosi bilan 22.999999 chiqishi mumkin
  return Math.min(BMI_SPRITE_MAX, Math.max(BMI_SPRITE_MIN, Math.floor(bmi + 1e-9)));
}

/** "male/bmi_22" — rasm kaliti (fayl: src/assets/character/male/bmi_22.webp) */
export function spriteKey(gender: Gender, bmi: number): string {
  return `${gender}/bmi_${bmiStep(bmi)}`;
}

export type BmiCategory = "under" | "normal" | "over" | "obese";

/** JSST toifalari: <18.5 kam vazn, 18.5–24.9 normal, 25–29.9 ortiqcha, 30+ semizlik */
export function bmiCategory(bmi: number): BmiCategory {
  if (bmi < 18.5) return "under";
  if (bmi < 25) return "normal";
  if (bmi < 30) return "over";
  return "obese";
}

export const BMI_CATEGORY_KEY: Record<BmiCategory, TKey> = {
  under: "bmi_cat_under",
  normal: "bmi_cat_normal",
  over: "bmi_cat_over",
  obese: "bmi_cat_obese",
};
