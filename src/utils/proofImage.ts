// Rasmli isbot: kameradan olingan rasmni kichraytirib, pastiga sana-vaqt
// muhrini bosadi va JPEG qiladi (odatda 100–300 KB). Faqat brauzerda.
import { fitSize } from "./groupSchedule.ts";

const MAX_SIDE = 1280;
const MAX_BYTES = 1_800_000;

async function loadBitmap(file: Blob): Promise<{ img: CanvasImageSource; w: number; h: number; close?: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
      return { img: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
    } catch { /* eski WebView — <img> orqali */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const el = new Image();
    await new Promise<void>((res, rej) => { el.onload = () => res(); el.onerror = () => rej(new Error("image_load_failed")); el.src = url; });
    return { img: el, w: el.naturalWidth, h: el.naturalHeight };
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode_failed"))), "image/jpeg", quality));
}

/** `stamp` — masalan "06.12.2026 09:41 · Kitobxonlar" */
export async function prepareProofImage(file: Blob, stamp: string): Promise<Blob> {
  const src = await loadBitmap(file);
  const { w, h } = fitSize(src.w, src.h, MAX_SIDE);
  if (!w || !h) throw new Error("image_load_failed");
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("encode_failed");
  ctx.drawImage(src.img, 0, 0, w, h);
  src.close?.();

  // Muhr: pastki qorong'i chiziq + oq matn
  const fs = Math.max(14, Math.round(Math.min(w, h) * 0.035));
  const bar = Math.round(fs * 2);
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(0, h - bar, w, bar);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `600 ${fs}px ui-monospace, "JetBrains Mono", monospace`;
  ctx.textBaseline = "middle";
  ctx.fillText(stamp, Math.round(fs * 0.7), h - bar / 2, w - fs * 1.4);

  let blob = await toBlob(canvas, 0.72);
  if (blob.size > MAX_BYTES) blob = await toBlob(canvas, 0.5);
  return blob;
}
