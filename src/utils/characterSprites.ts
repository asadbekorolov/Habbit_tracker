// Personaj rasmlari Vite orqali ulanadi: har bir src/assets/character/<jins>/bmi_N.webp
// build'da o'z hash'li URL'ini oladi (dist/assets/bmi_22-XXXX.webp). Bu yo'l JS
// chunk'lar bilan bir xil ishlaydi — Capacitor WebView'da ham, vebda ham.
// Faqat Vite muhitida (import.meta.glob); sof formula — utils/characterAssets.ts.
import type { Gender } from "./characterState";
import { spriteKey } from "./characterAssets";

const files = import.meta.glob<string>("../assets/character/*/bmi_*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});

/** "male/bmi_22" -> hash'li URL */
const SPRITES: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) {
  const m = /character\/(male|female)\/(bmi_\d+)\.webp$/.exec(path);
  if (m) SPRITES[`${m[1]}/${m[2]}`] = url;
}

/** Jins va BMI uchun rasm URL'i; topilmasa — o'sha jinsning bmi_22 (yoki istalgan bittasi) */
export function characterSpriteUrl(gender: Gender, bmi: number): string {
  return SPRITES[spriteKey(gender, bmi)] ?? SPRITES[`${gender}/bmi_22`] ?? Object.values(SPRITES)[0] ?? "";
}

export const SPRITE_COUNT = Object.keys(SPRITES).length;
