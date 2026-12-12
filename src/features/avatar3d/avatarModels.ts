// VRM modellar: src/assets/avatars/male.vrm va female.vrm (VRM 1.0,
// scripts/vrm-optimize.py bilan kichraytirilgan). Vite har biriga hash'li URL
// beradi. Fayl yo'q bo'lsa — zaxira manekan (mannequin.ts).
// Yo'riqnoma va litsenziya: docs/AVATAR_3D.md
// Faqat shu ikki nom: papkadagi boshqa .vrm (kichraytirilmagan asl fayllar)
// build va APK ga tushmaydi.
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
