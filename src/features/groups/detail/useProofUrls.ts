// Rasmli isbotlar uchun imzolangan havolalar — bir marta so'raladi va
// 50 daqiqa keshda turadi (havola 1 soat amal qiladi).
import { useEffect, useState } from "react";
import { getProofUrls } from "../../../services/db";

const TTL_MS = 50 * 60 * 1000;
const cache = new Map<string, { url: string; at: number }>();

function fresh(path: string): string | null {
  const c = cache.get(path);
  return c && Date.now() - c.at < TTL_MS ? c.url : null;
}

export function useProofUrls(paths: (string | null | undefined)[]): Record<string, string> {
  const list = [...new Set(paths.filter((p): p is string => !!p))];
  const key = list.join("|");
  const [, force] = useState(0);

  useEffect(() => {
    const missing = list.filter((p) => !fresh(p));
    if (missing.length === 0) return;
    let alive = true;
    getProofUrls(missing)
      .then((urls) => {
        const at = Date.now();
        for (const [p, url] of Object.entries(urls)) cache.set(p, { url, at });
        if (alive) force((n) => n + 1);
      })
      .catch(() => { /* rasm ko'rinmaydi — izoh qoladi */ });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const out: Record<string, string> = {};
  for (const p of list) {
    const u = fresh(p);
    if (u) out[p] = u;
  }
  return out;
}
