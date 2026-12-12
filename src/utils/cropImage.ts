import type { Area } from "react-easy-crop";

export const createImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", (error) => reject(error));
    image.setAttribute("crossOrigin", "anonymous");
    image.src = url;
  });

export async function getCroppedImg(
  imageSrc: string,
  pixelCrop: Area,
  outputFormat: "image/jpeg" | "image/webp" = "image/jpeg",
  quality = 0.85
): Promise<{ file: File; url: string }> {
  const image = await createImage(imageSrc);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Canvas context is not available");
  }

  // Avatar ~512 px dan katta bo'lishi shart emas: 12 MP rasmning to'liq
  // o'lchamli kesimi 2 MB chegarasidan oshib, saqlab bo'lmasdi
  const MAX_SIDE = 512;
  const scale = Math.min(1, MAX_SIDE / Math.max(pixelCrop.width, pixelCrop.height));
  const outW = Math.max(1, Math.round(pixelCrop.width * scale));
  const outH = Math.max(1, Math.round(pixelCrop.height * scale));
  canvas.width = outW;
  canvas.height = outH;
  ctx.imageSmoothingQuality = "high";

  ctx.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    outW,
    outH
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Canvas is empty"));
          return;
        }
        const file = new File(
          [blob],
          `avatar_${Date.now()}.${outputFormat === "image/webp" ? "webp" : "jpg"}`,
          { type: outputFormat }
        );
        const url = URL.createObjectURL(blob);
        resolve({ file, url });
      },
      outputFormat,
      quality
    );
  });
}
