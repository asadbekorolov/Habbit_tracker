// Personaj uchun tayyor rasm qatlamlari (PNG/WebP). public/assets/character/2d/
// ichidagi manifest.json qaysi qatlam rasm bilan almashtirilishini aytadi;
// qolganlari SVG bilan chiziladi. Nomlash va o'lchamlar: o'sha papkadagi README.md.
//
//   body/<jins>_<qomat>         — tana va bosh (masalan body/male_athletic)
//   <slot>/<kiyim_id>           — kiyim (masalan top/top_hoodie)
//   ...@<poza>                  — shu pozaga maxsus variant (body/male_athletic@celebrate)
import { useEffect, useState } from "react";
import type { BodyTier, CharacterPose, Gender } from "./characterState";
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
