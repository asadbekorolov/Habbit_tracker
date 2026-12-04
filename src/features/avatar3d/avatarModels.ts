// VRM modellar: src/assets/avatars/male.vrm va female.vrm (VRoid Studio'dan
// eksport, VRM 1.0). Vite har biriga hash'li URL beradi. Fayl yo'q bo'lsa —
// zaxira manekan (mannequin.ts). Yo'riqnoma: docs/AVATAR_3D.md
// Faqat shu ikki nom: papkadagi boshqa .vrm (masalan litsenziyasi tarqatishga
// ruxsat bermaydigan namunalar) build va APK ga tushmaydi.
const files = import.meta.glob<string>("../../assets/avatars/{male,female}.vrm", {
  eager: true,
  query: "?url",
  import: "default",
});

const MODELS: Partial<Record<"male" | "female", string>> = {};
for (const [path, url] of Object.entries(files)) {
  const m = /\/(male|female)\.vrm$/.exec(path);
  if (m) MODELS[m[1] as "male" | "female"] = url;
}

export function avatarModelUrl(gender: "male" | "female"): string | null {
  return MODELS[gender] ?? null;
}
